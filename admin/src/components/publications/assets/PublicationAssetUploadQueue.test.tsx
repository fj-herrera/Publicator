import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DirectAssetUploadDraft } from '../../../entities/publication-form'
import PublicationAssetUploadQueue from './PublicationAssetUploadQueue'

const file = new File(['image'], 'image.png', { type: 'image/png' })
const draft: DirectAssetUploadDraft = {
  key: 7,
  file,
  role: 'cover',
  asset: null,
  error: '',
  isUploading: false,
}

function makeProps() {
  return {
    isDragging: false,
    pendingUploads: [draft],
    roleOptions: ['cover', 'hero'],
    uploadDisabled: false,
    uploadRole: 'cover',
    onDraggingChange: vi.fn(),
    onFilesSelected: vi.fn(),
    onRemove: vi.fn(),
    onRetry: vi.fn(),
    onRoleChange: vi.fn(),
    onUpload: vi.fn(),
  }
}

describe('PublicationAssetUploadQueue', () => {
  it('displays the queue and delegates file selection, role, upload and removal', () => {
    const props = makeProps()
    const { container } = render(<PublicationAssetUploadQueue {...props} />)
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')
    if (!input) throw new Error('File input not found')
    expect(input.multiple).toBe(true)
    expect(input.accept).toBe('.svg,.png,.jpg,.jpeg,.webp,.gif,.mp3,.wav,.ogg,.mp4,.webm,.pdf')
    fireEvent.change(input, { target: { files: [file] } })
    expect(props.onFilesSelected).toHaveBeenCalledWith([file])
    expect(input.value).toBe('')
    fireEvent.change(screen.getByRole('combobox', { name: 'Asset Role' }), { target: { value: 'hero' } })
    expect(props.onRoleChange).toHaveBeenCalledWith('hero')
    fireEvent.click(screen.getByRole('button', { name: 'Upload selected' }))
    expect(props.onUpload).toHaveBeenCalledOnce()

    const row = screen.getByRole('listitem')
    expect(within(row).getByText('image.png')).toBeDefined()
    expect(row.querySelector('.publication-assets-upload-size')?.textContent).toBe('1 KB')
    fireEvent.click(within(row).getByRole('button', { name: 'Remove image.png' }))
    expect(props.onRemove).toHaveBeenCalledWith(7)
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('delegates drag state and dropped files', () => {
    const props = { ...makeProps(), isDragging: true }
    const { container } = render(<PublicationAssetUploadQueue {...props} />)
    const dropzone = container.querySelector('.publication-assets-dropzone')
    if (!dropzone) throw new Error('Dropzone not found')
    expect(dropzone.classList.contains('publication-assets-dropzone-active')).toBe(true)
    fireEvent.dragEnter(dropzone)
    fireEvent.dragLeave(dropzone)
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } })
    expect(props.onDraggingChange.mock.calls).toEqual([[true], [false], [false]])
    expect(props.onFilesSelected).toHaveBeenCalledWith([file])
  })

  it('keeps the association error layout and delegates retry and removal for the same draft', () => {
    const failed: DirectAssetUploadDraft = {
      ...draft,
      asset: { id: 8, type: 'Image', url: '/image.png', dimensions: null },
      error: 'Associating the uploaded file failed: Association unavailable',
    }
    const props = { ...makeProps(), pendingUploads: [failed], uploadDisabled: true }
    render(<PublicationAssetUploadQueue {...props} />)
    const row = screen.getByRole('listitem')
    expect(row.querySelector('.publication-assets-upload-name')?.textContent).toBe('image.png')
    expect(row.querySelector('.publication-assets-upload-status')?.textContent?.replace(/\s+/g, ' ').trim())
      .toBe('Uploaded to the gallery (asset #8); association not confirmed. Retry checks for an existing association without uploading again.')
    expect(row.querySelector('.publication-assets-upload-error')).toBe(screen.getByRole('alert'))
    expect(screen.getByRole('alert').textContent).toBe(failed.error)
    const actions = row.querySelector<HTMLElement>('.publication-assets-upload-actions')
    if (!actions) throw new Error('Upload actions not found')
    fireEvent.click(within(actions).getByRole('button', { name: 'Retry' }))
    fireEvent.click(within(actions).getByRole('button', { name: 'Remove image.png' }))
    expect(props.onRetry).toHaveBeenCalledWith(failed)
    expect(props.onRemove).toHaveBeenCalledWith(7)
    expect((screen.getByRole('button', { name: 'Upload selected' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('disables retry and removal while an upload is in progress', () => {
    const uploading = { ...draft, error: 'Association unavailable', isUploading: true }
    const props = { ...makeProps(), pendingUploads: [uploading], uploadDisabled: true }
    render(<PublicationAssetUploadQueue {...props} />)
    const retry = screen.getByRole('button', { name: 'Retry' }) as HTMLButtonElement
    const remove = screen.getByRole('button', { name: 'Remove image.png' }) as HTMLButtonElement
    expect(retry.disabled).toBe(true)
    expect(remove.disabled).toBe(true)
    fireEvent.click(retry)
    fireEvent.click(remove)
    expect(props.onRetry).not.toHaveBeenCalled()
    expect(props.onRemove).not.toHaveBeenCalled()
  })

  it('hides the list when there are no pending files', () => {
    render(<PublicationAssetUploadQueue {...makeProps()} pendingUploads={[]} uploadDisabled />)
    expect(screen.queryByRole('list', { name: 'Files queued for direct upload' })).toBeNull()
    expect((screen.getByRole('button', { name: 'Upload selected' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
