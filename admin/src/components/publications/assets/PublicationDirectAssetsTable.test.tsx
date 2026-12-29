import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DirectPublicationAssetDraft } from '../../../entities/publication-form'
import PublicationDirectAssetsTable from './PublicationDirectAssetsTable'

vi.mock('./PublicationAssetRoleCell', () => ({
  default: ({
    relation,
    roles,
    onSaved,
    onWorkingChange,
  }: {
    relation: DirectPublicationAssetDraft
    roles: string[]
    onSaved: (role: string) => void
    onWorkingChange: (working: boolean) => void
  }) => (
    <div>
      <span>{relation.role}: {roles.join(', ')}</span>
      <button onClick={() => onSaved('hero')}>Save role {relation.id}</button>
      <button onClick={() => onWorkingChange(true)}>Start {relation.id}</button>
      <button onClick={() => onWorkingChange(false)}>Finish {relation.id}</button>
    </div>
  ),
}))

const image: DirectPublicationAssetDraft = {
  id: 42,
  role: 'cover',
  publication: { id: 3 },
  asset: {
    id: 8,
    name: 'image.png',
    type: 'Image',
    url: '/image.png',
    mimeType: 'image/png',
    sizeBytes: 1024,
    dimensions: { id: 1, width: 800, height: 600 },
  },
}
const document: DirectPublicationAssetDraft = {
  id: 43,
  role: 'document',
  publication: { id: 3 },
  asset: { id: 9, name: 'file.pdf', type: 'Document', url: '/file.pdf', dimensions: null },
}

function makeProps() {
  return {
    relations: [image, document],
    roles: ['cover', 'hero'],
    errors: { 43: 'Removal failed' },
    failedPreviews: new Set<number>(),
    onPreviewError: vi.fn(),
    onEdit: vi.fn(),
    onRemove: vi.fn(),
    onRoleSaved: vi.fn(),
    onWorkingChange: vi.fn(),
  }
}

describe('PublicationDirectAssetsTable', () => {
  it('renders the columns, relations in order, information and row errors', () => {
    render(<PublicationDirectAssetsTable {...makeProps()} />)
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent))
      .toEqual(['Preview', 'Main Info', 'Asset Role', 'Actions'])
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[1]).getByText(/8 \| Image/).textContent).toContain('image.png')
    expect(within(rows[1]).getByText(/image\/png/).textContent).toContain('800 × 600')
    expect(within(rows[1]).getByText('cover: cover, hero')).toBeDefined()
    expect(within(rows[2]).getByText(/9 \| Document/).textContent).toContain('file.pdf')
    expect(within(rows[2]).getByText(/MIME type unavailable/).textContent).toContain('Size unavailable')
    expect(within(rows[2]).getByRole('alert').textContent).toBe('Removal failed')
    expect(within(rows[2]).getByRole('link', { name: 'Open file.pdf' })
      .querySelector('[data-testid="PictureAsPdfOutlinedIcon"]')).not.toBeNull()
  })

  it('delegates edits, removals, role saves and work notifications', () => {
    const props = makeProps()
    render(<PublicationDirectAssetsTable {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit image.png' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove file.pdf from publication' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save role 42' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start 42' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish 42' }))
    expect(props.onEdit).toHaveBeenCalledWith(image)
    expect(props.onRemove).toHaveBeenCalledWith(document)
    expect(props.onRoleSaved).toHaveBeenCalledWith(42, 'hero')
    expect(props.onWorkingChange.mock.calls).toEqual([[true], [false]])
  })

  it('delegates failed previews and displays a fallback when instructed by the parent', () => {
    const props = makeProps()
    const { rerender } = render(<PublicationDirectAssetsTable {...props} />)
    const link = screen.getByRole('link', { name: 'Open image.png' })
    const preview = link.querySelector('img')
    if (!preview) throw new Error('Image preview not found')
    fireEvent.error(preview)
    expect(props.onPreviewError).toHaveBeenCalledWith(8)
    rerender(<PublicationDirectAssetsTable {...props} failedPreviews={new Set([8])} />)
    expect(link.querySelector('img')).toBeNull()
    expect(link.querySelector('[data-testid="InsertDriveFileOutlinedIcon"]')).not.toBeNull()
  })

  it('renders the existing empty row across all columns', () => {
    render(<PublicationDirectAssetsTable {...makeProps()} relations={[]} />)
    const empty = screen.getByText('No direct assets.')
    expect(empty.classList.contains('publication-assets-empty')).toBe(true)
    expect(empty.getAttribute('colspan')).toBe('4')
  })
})
