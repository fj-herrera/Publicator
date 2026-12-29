import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Collection } from '../../../entities/collection'
import PublicationCollectionsList from './PublicationCollectionsList'

function collection(id: number, name: string): Collection {
  return {
    id,
    name,
    type: 'Gallery',
    position: id,
    publication: { id: 3, meta: { title: 'Title', slug: 'title', date: '2025-01-01', client: null } },
  }
}

const first = collection(1, 'First')
const second = collection(2, 'Second')
const available = collection(3, 'Available')
const createOption = { id: 'create-collection', name: 'Create Collection' } as const

function makeProps() {
  return {
    selectedCollections: [second, first],
    options: [first, second, available, createOption],
    createDisabled: false,
    successMessage: '',
    deleteDialog: <span>Dialog supplied by parent</span>,
    onDismissSuccess: vi.fn(),
    onSelectionChange: vi.fn(),
    onDelete: vi.fn(),
    onEdit: vi.fn(),
  }
}

describe('PublicationCollectionsList', () => {
  it('renders selected collections in order and the parent dialog', () => {
    render(<PublicationCollectionsList {...makeProps()} />)
    expect(screen.getByRole('heading', { name: 'Collections' })).toBeDefined()
    expect(screen.getAllByLabelText(/^Delete collection /).map((chip) => chip.textContent))
      .toEqual(['Second', 'First'])
    expect(screen.getByText('Dialog supplied by parent')).toBeDefined()
  })

  it('delegates edits, delete requests and dismissing the success message', () => {
    const props = { ...makeProps(), successMessage: 'Collection deleted successfully.' }
    render(<PublicationCollectionsList {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit collection First' }))
    const icon = screen.getByLabelText('Delete collection Second').querySelector('[data-testid="DeleteIcon"]')
    if (!icon) throw new Error('Collection delete icon not found')
    fireEvent.click(icon)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(props.onEdit).toHaveBeenCalledWith(1)
    expect(props.onDelete).toHaveBeenCalledWith(second)
    expect(props.onDismissSuccess).toHaveBeenCalledOnce()
    expect(props.onSelectionChange).not.toHaveBeenCalled()
  })

  it('delegates selection and creation without modifying the selected collection order', () => {
    const props = makeProps()
    render(<PublicationCollectionsList {...props} />)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Collections' }))
    fireEvent.click(screen.getByRole('option', { name: 'Available' }))
    expect(props.onSelectionChange).toHaveBeenLastCalledWith([second, first, available])
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Collections' }))
    fireEvent.click(screen.getByRole('option', { name: 'Create Collection' }))
    expect(props.onSelectionChange).toHaveBeenLastCalledWith([second, first, createOption])
  })

  it('keeps the create option disabled during other work', () => {
    const props = { ...makeProps(), createDisabled: true }
    render(<PublicationCollectionsList {...props} />)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Collections' }))
    const option = screen.getByRole('option', { name: 'Create Collection' })
    expect(option.getAttribute('aria-disabled')).toBe('true')
  })

  it('renders an empty selection and still offers creation', () => {
    const props = { ...makeProps(), selectedCollections: [], options: [createOption] }
    render(<PublicationCollectionsList {...props} />)
    expect(screen.queryByLabelText(/^Delete collection /)).toBeNull()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Collections' }))
    fireEvent.click(screen.getByRole('option', { name: 'Create Collection' }))
    expect(props.onSelectionChange).toHaveBeenCalledWith([createOption])
  })
})
