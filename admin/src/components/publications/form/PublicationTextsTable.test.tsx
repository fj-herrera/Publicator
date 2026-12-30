import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicationTextRecord } from '../../../entities/publication-text'
import PublicationTextsTable from './PublicationTextsTable'

const plain: PublicationTextRecord = {
  id: 1,
  type: 'caption',
  content: { id: 11, publication: { id: 3 } },
  text: { id: 21, text: 'Plain content', format: 'PLAIN' },
}
const markdown: PublicationTextRecord = {
  id: 2,
  type: 'description',
  content: { id: 12, publication: { id: 3 } },
  text: { id: 22, text: '# Heading', format: 'MD' },
}
const unavailable: PublicationTextRecord = {
  id: 3,
  type: 'missing',
  content: { id: 13, publication: { id: 3 } },
  text: null,
}

function renderTable(visibleTexts: PublicationTextRecord[], count = visibleTexts.length) {
  const onEdit = vi.fn()
  const onRemove = vi.fn()
  const onPageChange = vi.fn()
  const onRowsPerPageChange = vi.fn()
  render(
    <PublicationTextsTable
      visibleTexts={visibleTexts}
      count={count}
      page={0}
      rowsPerPage={10}
      onPageChange={onPageChange}
      onRowsPerPageChange={onRowsPerPageChange}
      onEdit={onEdit}
      onRemove={onRemove}
    />,
  )
  return { onEdit, onRemove, onPageChange, onRowsPerPageChange }
}

describe('PublicationTextsTable', () => {
  it('renders formats and delegates actions, disabling edits for unavailable texts', () => {
    const { onEdit, onRemove } = renderTable([plain, markdown, unavailable])
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('Plain Text')).toBeDefined()
    expect(within(rows[1]).getByTitle('Plain content').textContent).toBe('Plain content')
    expect(within(rows[2]).getByText('MD')).toBeDefined()
    expect(within(rows[2]).getByTitle('# Heading').textContent).toBe('# Heading')
    expect(within(rows[3]).getByText('Unavailable')).toBeDefined()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Edit missing text' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Edit caption text' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove missing text' }))
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(plain)
    expect(onRemove).toHaveBeenCalledExactlyOnceWith(unavailable)
  })

  it('shows an empty message only when there are no associations', () => {
    const { rerender } = render(
      <PublicationTextsTable
        visibleTexts={[]}
        count={0}
        page={0}
        rowsPerPage={10}
        onPageChange={vi.fn()}
        onRowsPerPageChange={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />,
    )
    expect(screen.getByText('No texts associated.')).toBeDefined()
    rerender(
      <PublicationTextsTable
        visibleTexts={[]}
        count={1}
        page={0}
        rowsPerPage={10}
        onPageChange={vi.fn()}
        onRowsPerPageChange={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />,
    )
    expect(screen.queryByText('No texts associated.')).toBeNull()
  })

  it('delegates pagination and page-size changes', () => {
    const { onPageChange, onRowsPerPageChange } = renderTable([plain], 21)
    fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(1)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page:' }))
    fireEvent.click(screen.getByRole('option', { name: '20' }))
    expect(onRowsPerPageChange).toHaveBeenCalledExactlyOnceWith(20)
  })
})
