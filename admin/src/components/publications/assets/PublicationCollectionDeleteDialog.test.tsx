import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PublicationCollectionDeleteDialog from './PublicationCollectionDeleteDialog'

function makeProps() {
  return {
    open: true,
    collectionName: 'Featured',
    error: '',
    isDeleting: false,
    onClose: vi.fn(),
    onConfirm: vi.fn(),
  }
}

describe('PublicationCollectionDeleteDialog', () => {
  it('shows the collection and explains that its assets remain in the gallery', () => {
    render(<PublicationCollectionDeleteDialog {...makeProps()} />)
    expect(screen.getByRole('dialog', { name: 'Delete collection?' })).toBeDefined()
    expect(screen.getByText('Delete "Featured"? Its assets will stay in the gallery.')).toBeDefined()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the supplied error and delegates the two actions', () => {
    const props = { ...makeProps(), error: 'Could not delete collection.' }
    render(<PublicationCollectionDeleteDialog {...props} />)
    expect(screen.getByRole('alert').textContent).toBe('Could not delete collection.')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(props.onConfirm).toHaveBeenCalledOnce()
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it('disables both buttons and displays progress while deleting', () => {
    const props = { ...makeProps(), isDeleting: true }
    render(<PublicationCollectionDeleteDialog {...props} />)
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    const deleting = screen.getByRole('button', { name: 'Deleting...' })
    expect((cancel as HTMLButtonElement).disabled).toBe(true)
    expect((deleting as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(cancel)
    fireEvent.click(deleting)
    expect(props.onClose).not.toHaveBeenCalled()
    expect(props.onConfirm).not.toHaveBeenCalled()
  })

  it('delegates an Escape close request to the parent', () => {
    const props = makeProps()
    render(<PublicationCollectionDeleteDialog {...props} />)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it('does not display the dialog when closed', () => {
    render(<PublicationCollectionDeleteDialog {...makeProps()} open={false} collectionName={null} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
