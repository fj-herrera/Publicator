import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AssetUploadForm from './AssetUploadForm'

const mocks = vi.hoisted(() => ({
  uploadAssets: vi.fn(),
  createPublicationAsset: vi.fn(),
  createAssetCollection: vi.fn(),
  getPublications: vi.fn(),
  getCollections: vi.fn(),
  invalidate: vi.fn(),
}))

vi.mock('../../services/assets.service', () => mocks)
vi.mock('../../state/resource-invalidation', () => ({ invalidate: mocks.invalidate }))
vi.mock('../../hooks/useResource', () => ({
  default: (resource: string) => ({
    data: resource === 'publications'
      ? [{ id: 7, meta: { title: 'Publication one' } }]
      : [{ id: 9, name: 'Collection one', type: 'Gallery' }],
    isLoading: false,
    error: '',
  }),
}))

const uploaded = [
  { id: 1, type: 'Image', url: '/one.png', dimensions: null },
  { id: 2, type: 'Image', url: '/two.png', dimensions: null },
]

function selectFiles(container: HTMLElement, files: File[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')
  if (!input) throw new Error('File input not found')
  fireEvent.change(input, { target: { files } })
}

function selectOption(label: string, option: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }))
  fireEvent.click(screen.getByRole('option', { name: option }))
}

function chooseAssociation(kind: 'Publication' | 'Collection') {
  selectOption('Association', kind)
  selectOption(kind, kind === 'Publication' ? 'Publication one' : 'Collection one (Gallery)')
  fireEvent.change(screen.getByRole('combobox', { name: 'Type' }), {
    target: { value: ' cover ' },
  })
}

describe('AssetUploadForm submission', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.uploadAssets.mockResolvedValue(uploaded)
    mocks.createPublicationAsset.mockResolvedValue({})
    mocks.createAssetCollection.mockResolvedValue({})
  })

  it('uploads files without associations, invalidates assets and closes', async () => {
    const onCancel = vi.fn()
    const { container } = render(<AssetUploadForm collectionRoles={[]} publicationRoles={[]} onCancel={onCancel} />)
    const file = new File(['one'], 'one.png')
    selectFiles(container, [file])
    fireEvent.click(screen.getByRole('button', { name: 'Upload 1 asset' }))

    await waitFor(() => expect(onCancel).toHaveBeenCalledOnce())
    expect(mocks.uploadAssets).toHaveBeenCalledExactlyOnceWith([file])
    expect(mocks.createPublicationAsset).not.toHaveBeenCalled()
    expect(mocks.createAssetCollection).not.toHaveBeenCalled()
    expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith('assets')
  })

  it.each([
    ['Publication', 'publicationAssets'],
    ['Collection', 'collectionAssets'],
  ] as const)('associates uploaded files with a %s and invalidates confirmed writes', async (kind, resource) => {
    const onCancel = vi.fn()
    const { container } = render(<AssetUploadForm collectionRoles={[]} publicationRoles={[]} onCancel={onCancel} />)
    const files = [new File(['one'], 'one.png'), new File(['two'], 'two.png')]
    selectFiles(container, files)
    chooseAssociation(kind)
    fireEvent.click(screen.getByRole('button', { name: 'Upload 2 assets' }))

    await waitFor(() => expect(onCancel).toHaveBeenCalledOnce())
    const associate = kind === 'Publication' ? mocks.createPublicationAsset : mocks.createAssetCollection
    const other = kind === 'Publication' ? mocks.createAssetCollection : mocks.createPublicationAsset
    expect(mocks.uploadAssets).toHaveBeenCalledExactlyOnceWith(files)
    expect(associate.mock.calls).toEqual([[1, kind === 'Publication' ? 7 : 9, 'cover'], [2, kind === 'Publication' ? 7 : 9, 'cover']])
    expect(other).not.toHaveBeenCalled()
    expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith('assets', resource)
  })

  it('clears uploaded files but stays open and reports a partial association failure', async () => {
    mocks.createAssetCollection.mockRejectedValueOnce(new Error('Association failed'))
    const onCancel = vi.fn()
    const { container } = render(<AssetUploadForm collectionRoles={[]} publicationRoles={[]} onCancel={onCancel} />)
    selectFiles(container, [new File(['one'], 'one.png'), new File(['two'], 'two.png')])
    chooseAssociation('Collection')
    fireEvent.click(screen.getByRole('button', { name: 'Upload 2 assets' }))

    expect((await screen.findByRole('alert')).textContent)
      .toBe('Assets were uploaded, but one or more associations failed. The assets remain in the global gallery.')
    expect(mocks.createAssetCollection.mock.calls).toEqual([[1, 9, 'cover'], [2, 9, 'cover']])
    expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith('assets', 'collectionAssets')
    expect(screen.queryByRole('list', { name: 'Selected files' })).toBeNull()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('invalidates only assets when every association fails', async () => {
    mocks.createPublicationAsset.mockRejectedValue(new Error('Association failed'))
    const onCancel = vi.fn()
    const { container } = render(<AssetUploadForm collectionRoles={[]} publicationRoles={[]} onCancel={onCancel} />)
    selectFiles(container, [new File(['one'], 'one.png')])
    chooseAssociation('Publication')
    fireEvent.click(screen.getByRole('button', { name: 'Upload 1 asset' }))

    await screen.findByText('Assets were uploaded, but one or more associations failed. The assets remain in the global gallery.')
    expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith('assets')
    expect(screen.queryByRole('list', { name: 'Selected files' })).toBeNull()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('keeps selected files and reports an upload failure', async () => {
    mocks.uploadAssets.mockRejectedValue(new Error('Upload unavailable'))
    const onCancel = vi.fn()
    const { container } = render(<AssetUploadForm collectionRoles={[]} publicationRoles={[]} onCancel={onCancel} />)
    selectFiles(container, [new File(['one'], 'one.png')])
    fireEvent.click(screen.getByRole('button', { name: 'Upload 1 asset' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Upload unavailable')
    expect(screen.getByRole('list', { name: 'Selected files' })).toBeDefined()
    expect(mocks.invalidate).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()
  })
})
