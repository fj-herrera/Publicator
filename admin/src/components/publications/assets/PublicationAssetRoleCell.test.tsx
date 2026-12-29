import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DirectPublicationAssetDraft } from '../../../entities/publication-form'
import PublicationAssetRoleCell from './PublicationAssetRoleCell'

const mocks = vi.hoisted(() => ({
  updatePublicationAssetRole: vi.fn(),
  invalidate: vi.fn(),
}))

vi.mock('../../../services/assets.service', () => ({
  updatePublicationAssetRole: mocks.updatePublicationAssetRole,
}))
vi.mock('../../../state/resource-invalidation', () => ({ invalidate: mocks.invalidate }))

const relation: DirectPublicationAssetDraft = {
  id: 42,
  role: 'cover',
  publication: { id: 3 },
  asset: { id: 8, name: 'image.png', type: 'Image', url: '/image.png', dimensions: null },
}

function renderCell() {
  const onSaved = vi.fn()
  const onWorkingChange = vi.fn()
  render(
    <PublicationAssetRoleCell
      relation={relation}
      roles={['cover', 'hero']}
      onSaved={onSaved}
      onWorkingChange={onWorkingChange}
    />,
  )
  return { onSaved, onWorkingChange }
}

function changeRole(value: string) {
  fireEvent.change(screen.getByRole('combobox', { name: 'Asset Role for image.png' }), {
    target: { value },
  })
}

describe('PublicationAssetRoleCell', () => {
  beforeEach(() => vi.resetAllMocks())

  it('displays the current role and exposes the configured options', () => {
    renderCell()
    const input = screen.getByRole('combobox', { name: 'Asset Role for image.png' })
    expect((input as HTMLInputElement).value).toBe('cover')
    expect(screen.queryByRole('button', { name: 'Save Asset Role' })).toBeNull()
    fireEvent.focus(input)
    expect(screen.getByRole('option', { name: 'hero' })).toBeDefined()
    fireEvent.click(screen.getByRole('option', { name: 'hero' }))
    expect((input as HTMLInputElement).value).toBe('hero')
    expect(screen.getByRole('button', { name: 'Save Asset Role' })).toBeDefined()
  })

  it('rejects an empty role without starting an operation', () => {
    const { onSaved, onWorkingChange } = renderCell()
    changeRole('   ')
    fireEvent.click(screen.getByRole('button', { name: 'Save Asset Role' }))
    expect(screen.getByRole('alert').textContent)
      .toBe('Asset Role is required and must be 50 characters or fewer.')
    expect(mocks.updatePublicationAssetRole).not.toHaveBeenCalled()
    expect(onWorkingChange).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('notifies the parent while saving and reports the trimmed role on success', async () => {
    let resolveSave: () => void = () => {}
    mocks.updatePublicationAssetRole.mockReturnValue(new Promise<void>((resolve) => { resolveSave = resolve }))
    const { onSaved, onWorkingChange } = renderCell()
    changeRole('  hero  ')
    fireEvent.click(screen.getByRole('button', { name: 'Save Asset Role' }))
    expect(mocks.updatePublicationAssetRole).toHaveBeenCalledWith(42, 'hero')
    expect(onWorkingChange.mock.calls).toEqual([[true]])
    expect((screen.getByRole('button', { name: 'Save Asset Role' }) as HTMLButtonElement).disabled).toBe(true)
    expect(onSaved).not.toHaveBeenCalled()
    expect(mocks.invalidate).not.toHaveBeenCalled()

    await act(async () => resolveSave())
    expect(mocks.invalidate).toHaveBeenCalledWith('publicationAssets')
    expect(onSaved).toHaveBeenCalledWith('hero')
    expect(onWorkingChange.mock.calls).toEqual([[true], [false]])
    expect((screen.getByRole('combobox', { name: 'Asset Role for image.png' }) as HTMLInputElement).value).toBe('hero')
  })

  it('shows the error, ends the operation and allows retrying', async () => {
    mocks.updatePublicationAssetRole
      .mockRejectedValueOnce(new Error('Role unavailable'))
      .mockResolvedValueOnce({})
    const { onSaved, onWorkingChange } = renderCell()
    changeRole('hero')
    fireEvent.click(screen.getByRole('button', { name: 'Save Asset Role' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Role unavailable')
    expect(onWorkingChange.mock.calls).toEqual([[true], [false]])
    expect(onSaved).not.toHaveBeenCalled()
    expect(mocks.invalidate).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Save Asset Role' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('hero'))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(mocks.updatePublicationAssetRole).toHaveBeenCalledTimes(2)
    expect(onWorkingChange.mock.calls).toEqual([[true], [false], [true], [false]])
    expect(mocks.invalidate).toHaveBeenCalledOnce()
  })

  it('uses the existing fallback for non-Error failures', async () => {
    mocks.updatePublicationAssetRole.mockRejectedValueOnce('failure')
    const { onWorkingChange } = renderCell()
    changeRole('hero')
    fireEvent.click(screen.getByRole('button', { name: 'Save Asset Role' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Could not update Asset Role.')
    expect(onWorkingChange.mock.calls).toEqual([[true], [false]])
  })
})
