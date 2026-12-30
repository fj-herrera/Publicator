import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicationListRow } from './publication-list-utils'
import { createPublicationListColumns } from './publication-list-columns'

function makeRow(): PublicationListRow {
  return {
    id: 5,
    type: { id: 2, name: 'Article' },
    meta: {
      id: 5,
      title: 'Publication title',
      slug: 'publication-title',
      date: '2025-01-03',
      status: 'draft',
      client: { id: 7, name: 'Client name', logo: null },
    },
    publicationContexts: [
      {
        id: 1,
        publication: { id: 5 },
        context: { id: 8, name: 'Website' },
        visible: true,
        featured: true,
        position: 0,
      },
    ],
    tags: [
      { id: 1, name: 'React' },
      { id: 2, name: 'Testing' },
      { id: 3, name: 'TypeScript' },
      { id: 4, name: 'More tags' },
    ],
    skills: [
      { id: 1, name: 'React', icon: null },
      { id: 2, name: 'TypeScript', icon: null },
      { id: 3, name: 'Testing', icon: null },
      { id: 4, name: 'More skills', icon: null },
    ],
    assets: [{
      asset: { id: 9, type: 'Image', url: '/image.jpg', dimensions: null },
      role: 'thumbnail',
      position: 0,
    }],
    collectionCount: 2,
    directAssetCount: 1,
    collectionAssetCount: 3,
  }
}

describe('createPublicationListColumns', () => {
  it('preserves the column order and renders their existing cell content', () => {
    const row = makeRow()
    const columns = createPublicationListColumns({
      navigate: vi.fn(),
      onDelete: vi.fn(),
      onTogglePublicationStatus: vi.fn(),
      isStatusUpdateDisabled: () => false,
    })

    expect(columns.map(({ id, label, className }) => [id, label, className])).toEqual([
      ['image', 'Image', 'publication-image-column'],
      ['mainInfo', 'Main info', 'publication-info-column'],
      ['tags', 'Tags', 'publication-tags-column'],
      ['skills', 'Skills', 'publication-skills-column'],
      ['assets', 'Assets', 'publication-assets-column'],
      ['actions', 'Actions', 'publication-actions-column'],
    ])

    const { container } = render(
      <div>
        {columns.map((column) => (
          <div key={column.id} data-testid={column.id}>{column.render(row)}</div>
        ))}
      </div>,
    )

    expect(container.querySelector('.publication-thumbnail')).not.toBeNull()
    expect(screen.getByText('Publication title')).toBeDefined()
    expect(screen.getByText('Client name')).toBeDefined()
    expect(screen.getByText('Website')).toBeDefined()
    expect(container.querySelector('.publication-visibility-visible')).not.toBeNull()
    for (const [columnId, hiddenName] of [['tags', 'More tags'], ['skills', 'More skills']]) {
      const cell = within(screen.getByTestId(columnId))
      expect(cell.getByText('+1')).toBeDefined()
      expect(cell.queryByText(hiddenName)).toBeNull()
    }
    expect(screen.getByText('1 publication')).toBeDefined()
    expect(screen.getByText('2 collections')).toBeDefined()
    expect(screen.getByText('3 item')).toBeDefined()
  })

  it('delegates edit navigation and delete selection to the provided callbacks', () => {
    const row = makeRow()
    const navigate = vi.fn()
    const onDelete = vi.fn()
    const columns = createPublicationListColumns({
      navigate, onDelete, onTogglePublicationStatus: vi.fn(), isStatusUpdateDisabled: () => false,
    })
    const actions = columns.find(({ id }) => id === 'actions')
    if (!actions) throw new Error('Actions column is missing')

    render(actions.render(row))
    fireEvent.click(screen.getByRole('button', { name: 'Edit Publication title' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete Publication title' }))

    expect(navigate).toHaveBeenCalledWith('/publications/5/edit')
    expect(onDelete).toHaveBeenCalledWith(row)
  })

  it.each([
    { status: 'draft', action: 'Publish', icon: 'PublicOffIcon' },
    { status: 'published', action: 'Unpublish', icon: 'PublicIcon' },
  ])('shows the $status globe and invokes $action', ({ status, action, icon }) => {
    const row = makeRow()
    row.meta.status = status
    const onTogglePublicationStatus = vi.fn()
    const actions = createPublicationListColumns({
      navigate: vi.fn(), onDelete: vi.fn(), onTogglePublicationStatus, isStatusUpdateDisabled: () => false,
    }).find(({ id }) => id === 'actions')
    if (!actions) throw new Error('Actions column is missing')

    render(actions.render(row))
    const button = screen.getByRole('button', { name: `${action} Publication title` })
    expect(within(button).getByTestId(icon)).toBeDefined()
    fireEvent.click(button)
    expect(onTogglePublicationStatus).toHaveBeenCalledExactlyOnceWith(row)
  })
})
