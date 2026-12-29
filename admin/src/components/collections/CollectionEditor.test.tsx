import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CollectionRow } from '../../entities/collection'
import CollectionEditor from './CollectionEditor'

const mocks = vi.hoisted(() => ({
  saveCollectionAssetDrafts: vi.fn(),
  updateCollectionRequest: vi.fn(),
}))

vi.mock('../../services/collections.service', () => mocks)

const publication = {
  id: 1,
  meta: { title: 'Publication', slug: 'publication', date: '2025-01-01', client: null },
}

const collection: CollectionRow = {
  id: 3,
  name: 'Collection',
  type: 'Gallery',
  position: 0,
  publication,
  contexts: [],
  assets: ['first', 'second', 'third'].map((name, index) => ({
    id: index + 10,
    role: `${name} role`,
    position: index,
    collection: { id: 3 },
    asset: { id: index + 20, type: 'Image', url: `${name}.png`, dimensions: null },
  })),
  isFirst: true,
  isLast: true,
}

function renderEditor() {
  render(
    <CollectionEditor
      collection={collection}
      inventory={collection.assets.map(({ asset }) => asset)}
      isRefreshing={false}
      isStale={false}
      onClose={vi.fn()}
      onSaved={vi.fn()}
      publications={[publication]}
      roles={[]}
      typeOptions={['Gallery']}
    />,
  )
}

describe('CollectionEditor asset drafts', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.saveCollectionAssetDrafts.mockResolvedValue({
      hasChanges: false,
      failures: new Map(),
      createdIds: new Map(),
      orderError: '',
    })
  })

  it('saves the edited roles, order and removals of the drafts', async () => {
    renderEditor()
    fireEvent.change(screen.getByRole('combobox', { name: 'Role of first.png' }), {
      target: { value: 'cover' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Remove second.png' }))
    // Moving skips the removed row between the two active ones.
    fireEvent.click(screen.getByRole('button', { name: 'Move third.png up' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mocks.saveCollectionAssetDrafts).toHaveBeenCalled())
    const [, drafts] = mocks.saveCollectionAssetDrafts.mock.calls[0]
    expect(drafts).toMatchObject([
      { key: 2, role: 'third role', isRemoved: false },
      { key: 1, role: 'second role', isRemoved: true },
      { key: 0, role: 'cover', isRemoved: false },
    ])
  })

  it('keeps a removed asset again', () => {
    renderEditor()
    const role = screen.getByRole<HTMLInputElement>('combobox', { name: 'Role of second.png' })
    fireEvent.click(screen.getByRole('button', { name: 'Remove second.png' }))
    expect(role.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Keep second.png' }))
    expect(role.disabled).toBe(false)
    expect(screen.getByRole('button', { name: 'Remove second.png' })).toBeDefined()
  })
})
