import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import Contexts from './Contexts'

vi.mock('../hooks/useContexts', () => ({
  default: () => ({
    contexts: [{ id: 1, name: 'Works', inPublications: 1 }],
    isLoading: false,
    error: '',
    createContext: vi.fn(),
    updateContext: vi.fn(),
    deleteContext: vi.fn(),
    clearError: vi.fn(),
  }),
}))

vi.mock('../components/contexts/ContextPublications', () => ({
  default: () => <div>Context publications</div>,
}))

function ContextsHarness() {
  const [isCreateFormOpen, setCreateFormOpen] = useState(false)
  return (
    <>
      <button onClick={() => setCreateFormOpen(true)} type="button">Create context</button>
      <Contexts isCreateFormOpen={isCreateFormOpen} onCreateFormClose={() => setCreateFormOpen(false)} />
    </>
  )
}

describe('Contexts form', () => {
  it('closes the edit form on cancel', () => {
    render(<ContextsHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit Works' }))
    expect(screen.getByRole('button', { name: 'Update' })).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit Works' })).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Works' }))
    expect(screen.getAllByRole('button', { name: 'Update' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
  })

  it('closes the create form on cancel', () => {
    render(<ContextsHarness />)
    fireEvent.click(screen.getByRole('button', { name: 'Create context' }))
    expect(screen.getByRole('button', { name: 'Save' })).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit Works' })).toBeDefined()
  })
})
