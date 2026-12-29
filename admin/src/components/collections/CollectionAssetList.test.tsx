import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CollectionAssetDraft } from '../../entities/collection'
import CollectionAssetList from './CollectionAssetList'

function makeDraft(
  key: number,
  name: string,
  changes: Partial<CollectionAssetDraft> = {},
): CollectionAssetDraft {
  return {
    key,
    id: key + 10,
    asset: { id: key + 20, type: 'Image', url: `${name}.png`, dimensions: null },
    role: `${name} role`,
    isRemoved: false,
    ...changes,
  }
}

function renderList(drafts: CollectionAssetDraft[]) {
  const callbacks = {
    onChangeDraft: vi.fn(),
    onMoveDraft: vi.fn(),
    onRemoveDraft: vi.fn(),
  }
  render(<CollectionAssetList drafts={drafts} roles={[]} {...callbacks} />)
  return callbacks
}

function button(name: string) {
  return screen.getByRole<HTMLButtonElement>('button', { name })
}

describe('CollectionAssetList', () => {
  it('shows the empty message without a table', () => {
    renderList([])
    expect(screen.getByText('This collection has no assets yet.')).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('numbers the kept rows in order and disables the controls that do not apply', () => {
    renderList([
      makeDraft(0, 'removed-first', { isRemoved: true }),
      makeDraft(1, 'second', { error: 'Role rejected' }),
      makeDraft(2, 'third'),
      makeDraft(3, 'removed-last', { isRemoved: true }),
    ])

    const rows = screen.getAllByRole('row').slice(1)
    expect(rows.map((row) => row.querySelector('.collection-position')?.textContent))
      .toEqual(['–', '1', '2', '–'])
    expect(within(rows[1]).getByRole('alert').textContent).toBe('Role rejected')

    expect(button('Move second.png up').disabled).toBe(true)
    expect(button('Move second.png down').disabled).toBe(false)
    expect(button('Move third.png up').disabled).toBe(false)
    expect(button('Move third.png down').disabled).toBe(true)
    expect(button('Move removed-first.png down').disabled).toBe(true)
    expect(button('Move removed-last.png up').disabled).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Role of removed-first.png' }).disabled)
      .toBe(true)
  })

  it('delegates every action with the key of its row', () => {
    const { onChangeDraft, onMoveDraft, onRemoveDraft } = renderList([
      makeDraft(4, 'first'),
      makeDraft(7, 'second'),
      makeDraft(9, 'removed', { isRemoved: true }),
    ])

    fireEvent.change(screen.getByRole('combobox', { name: 'Role of first.png' }), {
      target: { value: 'cover' },
    })
    fireEvent.click(button('Move second.png up'))
    fireEvent.click(button('Move first.png down'))
    fireEvent.click(button('Remove second.png'))
    fireEvent.click(button('Keep removed.png'))

    expect(onChangeDraft.mock.calls).toEqual([[4, { role: 'cover' }], [9, { isRemoved: false }]])
    expect(onMoveDraft.mock.calls).toEqual([[7, -1], [4, 1]])
    expect(onRemoveDraft.mock.calls).toEqual([[7]])
  })
})
