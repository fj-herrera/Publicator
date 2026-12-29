import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Collection } from '../../../entities/collection'
import usePublicationForm from '../../../hooks/usePublicationForm'
import { createEmptyFormValues } from '../form/publication-form-utils'
import PublicationAssets from './PublicationAssets'

const mocks = vi.hoisted(() => ({
  uploadAssets: vi.fn(),
  createPublicationAsset: vi.fn(),
  getPublicationAssets: vi.fn(),
  updateAssetName: vi.fn(),
  updatePublicationAssetRole: vi.fn(),
  deleteCollectionRequest: vi.fn(),
  deletePublicationAssetRequest: vi.fn(),
  invalidate: vi.fn(),
}))

vi.mock('../../../services/assets.service', () => ({
  uploadAssets: mocks.uploadAssets,
  createPublicationAsset: mocks.createPublicationAsset,
  getPublicationAssets: mocks.getPublicationAssets,
  updateAssetName: mocks.updateAssetName,
  updatePublicationAssetRole: mocks.updatePublicationAssetRole,
}))
vi.mock('../../../state/resource-invalidation', () => ({ invalidate: mocks.invalidate }))
vi.mock('../../../services/collections.service', () => ({
  deleteCollectionRequest: mocks.deleteCollectionRequest,
}))
vi.mock('../../../services/publication-form.service', () => ({
  deletePublicationAssetRequest: mocks.deletePublicationAssetRequest,
}))

const asset = { id: 8, name: 'image.png', type: 'image', url: '/image.png', dimensions: null }
const relation = { id: 42, role: 'cover', publication: { id: 3 }, asset: { id: 8 } }

function Harness({
  existing = false,
  onOperationChange,
  onCreateCollection,
  collection,
}: {
  existing?: boolean
  onOperationChange?: (change: number) => void
  onCreateCollection?: () => void
  collection?: Collection
}) {
  const initial = createEmptyFormValues()
  initial.assets.uploadRole = 'cover'
  if (existing) initial.assets.directAssets = [{ ...relation, asset }]
  if (collection) initial.assets.collectionIds = [collection.id]
  const form = usePublicationForm(initial, {})
  return (
    <PublicationAssets
      publicationId={3}
      values={form.values.assets}
      collections={collection ? [collection] : []}
      publicationRoles={[]}
      onCreateCollection={onCreateCollection ?? (() => {})}
      onEditCollection={() => {}}
      onContinue={() => {}}
      onValuesChange={form.updateAssets}
      onFilesSelected={form.addUploadFiles}
      onPendingUploadChange={form.updatePendingUpload}
      onPendingUploadRemove={form.removePendingUpload}
      onDirectAssetAdded={form.addDirectAsset}
      onDirectAssetChange={form.updateDirectAsset}
      onDirectAssetRemove={form.removeDirectAsset}
      onAssetOperationChange={(change) => {
        form.changePendingAssetOperations(change)
        onOperationChange?.(change)
      }}
    />
  )
}

function queueFiles(container: HTMLElement, files: File[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')
  if (!input) throw new Error('File input not found')
  fireEvent.change(input, { target: { files } })
}

function queueFile(container: HTMLElement) {
  queueFiles(container, [new File(['test'], 'image.png', { type: 'image/png' })])
}

describe('PublicationAssets upload', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.uploadAssets.mockResolvedValue([asset])
    mocks.createPublicationAsset.mockResolvedValue(relation)
    mocks.getPublicationAssets.mockResolvedValue([])
  })

  it('requires a role before uploading or retrying', () => {
    const { container } = render(<Harness />)
    queueFile(container)
    fireEvent.change(screen.getByRole('combobox', { name: 'Asset Role' }), { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    expect(screen.getByRole('alert').textContent).toBe('Choose an Asset Role before uploading.')

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(screen.getByRole('alert').textContent)
      .toBe('Asset Role is required and must be 50 characters or fewer.')
    expect(mocks.uploadAssets).not.toHaveBeenCalled()
    expect(mocks.createPublicationAsset).not.toHaveBeenCalled()
  })

  it('rejects a role longer than 50 characters without uploading', () => {
    const { container } = render(<Harness />)
    queueFile(container)
    fireEvent.change(screen.getByRole('combobox', { name: 'Asset Role' }), {
      target: { value: 'x'.repeat(51) },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    expect(screen.getByRole('alert').textContent)
      .toBe('Asset Role is required and must be 50 characters or fewer.')
    expect(mocks.uploadAssets).not.toHaveBeenCalled()
    expect(mocks.createPublicationAsset).not.toHaveBeenCalled()
  })

  it('filters files already queued by name, size and last modified, but not duplicates within one selection', () => {
    const { container } = render(<Harness />)
    const file = new File(['test'], 'image.png', { lastModified: 1 })
    const same = new File(['test'], 'image.png', { lastModified: 1 })
    const different = new File(['test'], 'image.png', { lastModified: 2 })
    queueFiles(container, [file, same])
    expect(screen.getAllByRole('button', { name: 'Remove image.png' })).toHaveLength(2)
    queueFiles(container, [same, different])
    expect(screen.getAllByRole('button', { name: 'Remove image.png' })).toHaveLength(3)
  })

  it('does not start two uploads for the same queued file before rendering', async () => {
    let resolveUpload: (assets: typeof asset[]) => void = () => {}
    mocks.uploadAssets.mockReturnValueOnce(new Promise((resolve) => { resolveUpload = resolve }))
    const { container } = render(<Harness />)
    queueFile(container)
    const upload = screen.getByRole('button', { name: 'Upload selected' })
    act(() => {
      upload.click()
      upload.click()
    })
    expect(mocks.uploadAssets).toHaveBeenCalledOnce()
    await act(async () => resolveUpload([asset]))
    await screen.findByRole('button', { name: 'Remove image.png from publication' })
    expect(mocks.createPublicationAsset).toHaveBeenCalledOnce()
  })

  it('processes multiple uploads independently and retries only the failed association', async () => {
    const otherAsset = { ...asset, id: 9, name: 'other.png' }
    let resolveFirst: (assets: typeof asset[]) => void = () => {}
    mocks.uploadAssets
      .mockReturnValueOnce(new Promise((resolve) => { resolveFirst = resolve }))
      .mockResolvedValueOnce([otherAsset])
    mocks.createPublicationAsset.mockImplementation((id: number) => (
      id === 9 ? Promise.reject(new Error('Association unavailable')) : Promise.resolve(relation)
    ))
    const { container } = render(<Harness />)
    queueFiles(container, [
      new File(['first'], 'image.png'),
      new File(['second'], 'other.png'),
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    expect(mocks.uploadAssets).toHaveBeenCalledTimes(2)
    expect((await screen.findByRole('alert')).textContent)
      .toContain('Associating the uploaded file failed: Association unavailable')
    await act(async () => resolveFirst([asset]))
    await screen.findByRole('button', { name: 'Remove image.png from publication' })
    expect(screen.getByText(/Uploaded to the gallery \(asset #9\)/)).toBeDefined()

    mocks.createPublicationAsset.mockResolvedValueOnce({
      ...relation, id: 43, asset: { id: 9 },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('button', { name: 'Remove other.png from publication' })
    expect(mocks.uploadAssets).toHaveBeenCalledTimes(2)
    expect(mocks.getPublicationAssets).toHaveBeenCalledOnce()
    expect(mocks.createPublicationAsset).toHaveBeenCalledTimes(3)
    expect(mocks.createPublicationAsset).toHaveBeenLastCalledWith(9, 3, 'cover')
    expect(mocks.invalidate).toHaveBeenCalledWith('assets')
    expect(mocks.invalidate).toHaveBeenCalledWith('assets', 'publicationAssets')
    expect(mocks.invalidate).toHaveBeenCalledWith('publicationAssets')
  })

  it('uploads and associates a file, displaying the confirmed relation', async () => {
    const { container } = render(<Harness />)
    queueFile(container)
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    await screen.findByRole('button', { name: 'Remove image.png from publication' })
    expect(screen.queryByRole('list', { name: 'Files queued for direct upload' })).toBeNull()
    expect(mocks.uploadAssets).toHaveBeenCalledOnce()
    expect(mocks.createPublicationAsset).toHaveBeenCalledWith(8, 3, 'cover')
    expect(mocks.invalidate).toHaveBeenCalledWith('assets', 'publicationAssets')
  })

  it('keeps the uploaded file and retries only the missing association', async () => {
    mocks.createPublicationAsset.mockRejectedValueOnce(new Error('Association unavailable'))
    const { container } = render(<Harness />)
    queueFile(container)
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    expect((await screen.findByRole('alert')).textContent)
      .toContain('Associating the uploaded file failed: Association unavailable')
    const status = screen.getByText(/Uploaded to the gallery \(asset #8\)/)
    const row = status.closest('li')
    expect(row?.querySelector('.publication-assets-upload-name')?.textContent).toBe('image.png')
    expect(row?.querySelector('.publication-assets-upload-status')).toBe(status)
    expect(row?.querySelector('.publication-assets-upload-error')).toBe(screen.getByRole('alert'))
    expect(row?.querySelector('.publication-assets-upload-actions')?.contains(screen.getByRole('button', { name: 'Retry' }))).toBe(true)
    expect(row?.querySelector('.publication-assets-upload-actions')?.contains(screen.getByRole('button', { name: 'Remove image.png' }))).toBe(true)
    expect(mocks.invalidate).toHaveBeenCalledWith('assets')
    fireEvent.change(screen.getByRole('combobox', { name: 'Asset Role' }), { target: { value: 'different' } })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('button', { name: 'Remove image.png from publication' })
    expect(mocks.uploadAssets).toHaveBeenCalledOnce()
    expect(mocks.getPublicationAssets).toHaveBeenCalledOnce()
    expect(mocks.createPublicationAsset).toHaveBeenCalledTimes(2)
    expect(mocks.createPublicationAsset).toHaveBeenLastCalledWith(8, 3, 'cover')
  })

  it('reports an upload failure and retries the upload before associating', async () => {
    mocks.uploadAssets.mockRejectedValueOnce(new Error('Upload unavailable'))
    const { container } = render(<Harness />)
    queueFile(container)
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Uploading the file failed: Upload unavailable')
    expect(screen.queryByText(/Uploaded to the gallery/)).toBeNull()
    expect(mocks.createPublicationAsset).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('button', { name: 'Remove image.png from publication' })
    expect(mocks.uploadAssets).toHaveBeenCalledTimes(2)
    expect(mocks.createPublicationAsset).toHaveBeenCalledOnce()
  })

  it('does not duplicate an association when its original response was lost', async () => {
    mocks.createPublicationAsset.mockRejectedValueOnce(new Error('Connection lost'))
    mocks.getPublicationAssets.mockRejectedValueOnce(new Error('Read failed')).mockResolvedValueOnce([relation])
    const { container } = render(<Harness />)
    queueFile(container)
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    await screen.findByText(/Connection lost/)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByText(/Checking the existing association failed: Read failed/)
    expect(mocks.createPublicationAsset).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('button', { name: 'Remove image.png from publication' })
    expect(mocks.uploadAssets).toHaveBeenCalledOnce()
    expect(mocks.createPublicationAsset).toHaveBeenCalledOnce()
    await waitFor(() => expect(mocks.getPublicationAssets).toHaveBeenCalledTimes(2))
  })

  it('keeps a confirmed asset name on partial edit and retries only the failed role', async () => {
    mocks.updateAssetName.mockResolvedValue({ ...asset, name: 'renamed.png' })
    mocks.updatePublicationAssetRole.mockRejectedValueOnce(new Error('Role unavailable')).mockResolvedValueOnce({})
    render(<Harness existing />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit image.png' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'File name' }), { target: { value: 'renamed.png' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Asset Role' }), { target: { value: 'hero' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent)
      .toContain('Completed: Asset name saved. Updating the asset role failed: Role unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mocks.updateAssetName).toHaveBeenCalledOnce()
    expect(mocks.updatePublicationAssetRole).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: 'Edit renamed.png' })).toBeDefined()
  })

  it('coordinates the role cell save with the parent and updates the row', async () => {
    let resolveSave: () => void = () => {}
    mocks.updatePublicationAssetRole.mockReturnValue(new Promise<void>((resolve) => { resolveSave = resolve }))
    const onOperationChange = vi.fn()
    const onCreateCollection = vi.fn()
    render(<Harness existing onOperationChange={onOperationChange} onCreateCollection={onCreateCollection} />)

    fireEvent.change(screen.getByRole('combobox', { name: 'Asset Role for image.png' }), {
      target: { value: 'hero' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Asset Role' }))
    expect(onOperationChange.mock.calls).toEqual([[1]])
    expect(mocks.updatePublicationAssetRole).toHaveBeenCalledWith(42, 'hero')
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Collections' }))
    expect(screen.getByRole('option', { name: 'Create Collection' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('option', { name: 'Create Collection' }))
    expect(onCreateCollection).not.toHaveBeenCalled()

    await act(async () => resolveSave())
    expect(onOperationChange.mock.calls).toEqual([[1], [-1]])
    expect(screen.queryByRole('button', { name: 'Save Asset Role' })).toBeNull()
    expect((screen.getByRole('combobox', { name: 'Asset Role for image.png' }) as HTMLInputElement).value).toBe('hero')
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Collections' }))
    expect(screen.getByRole('option', { name: 'Create Collection' }).getAttribute('aria-disabled')).toBe('false')
    fireEvent.click(screen.getByRole('option', { name: 'Create Collection' }))
    expect(onCreateCollection).toHaveBeenCalledOnce()
  })

  it('keeps a failed removal visible and removes the association on retry', async () => {
    mocks.deletePublicationAssetRequest
      .mockRejectedValueOnce(new Error('Removal unavailable'))
      .mockResolvedValueOnce(undefined)
    const onOperationChange = vi.fn()
    render(<Harness existing onOperationChange={onOperationChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove image.png from publication' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Removal unavailable')
    expect(screen.getByRole('button', { name: 'Edit image.png' })).toBeDefined()
    expect(mocks.invalidate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remove image.png from publication' }))
    await screen.findByText('No direct assets.')
    expect(mocks.deletePublicationAssetRequest).toHaveBeenCalledTimes(2)
    expect(mocks.deletePublicationAssetRequest).toHaveBeenLastCalledWith(42)
    expect(mocks.invalidate).toHaveBeenCalledWith('publicationAssets')
    expect(onOperationChange.mock.calls).toEqual([[1], [-1], [1], [-1]])
  })

  it('keeps the collection on failure and coordinates a successful retry', async () => {
    const collection: Collection = {
      id: 9,
      name: 'Featured',
      type: 'Gallery',
      position: 1,
      publication: { id: 3, meta: { title: 'Title', slug: 'title', date: '2025-01-01', client: null } },
    }
    let resolveDelete: () => void = () => {}
    mocks.deleteCollectionRequest
      .mockRejectedValueOnce(new Error('Delete unavailable'))
      .mockReturnValueOnce(new Promise<void>((resolve) => { resolveDelete = resolve }))
    render(<Harness collection={collection} />)

    const deleteIcon = screen.getByLabelText('Delete collection Featured').querySelector('[data-testid="DeleteIcon"]')
    if (!deleteIcon) throw new Error('Collection delete icon not found')
    fireEvent.click(deleteIcon)
    expect(screen.getByText('Delete "Featured"? Its assets will stay in the gallery.')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Delete unavailable')
    expect(mocks.invalidate).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeDefined()
    await act(async () => resolveDelete())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mocks.deleteCollectionRequest).toHaveBeenCalledTimes(2)
    expect(mocks.deleteCollectionRequest).toHaveBeenLastCalledWith(9)
    expect(mocks.invalidate).toHaveBeenCalledWith('collections')
    expect(screen.queryByLabelText('Delete collection Featured')).toBeNull()
    expect(screen.getByText('Collection "Featured" deleted successfully.')).toBeDefined()
  })
})
