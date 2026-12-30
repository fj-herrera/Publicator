import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { MainInfoValues } from '../../../entities/publication-form'
import PublicationMainInfo from './PublicationMainInfo'
import { createEmptyFormValues, syncContextDrafts } from './publication-form-utils'

function MainInfoHarness() {
  const [values, setValues] = useState<MainInfoValues>(() => ({
    ...createEmptyFormValues().mainInfo,
    contexts: [{ id: 9, contextId: 2, position: 1, visible: true, featured: true }],
  }))

  return (
    <PublicationMainInfo
      catalogs={{
        contexts: [{ id: 2, name: 'Works' }, { id: 3, name: 'Blog' }],
        types: [], clients: [], tags: [], skillGroups: [], collections: [],
        publicationRoles: [], lastContextPosition: {},
      }}
      errors={{}}
      isSaving={false}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      onContextsChange={(ids) => setValues((current) => ({
        ...current,
        contexts: syncContextDrafts(current.contexts, ids, {}),
      }))}
      onContinue={vi.fn()}
      onSlugChange={vi.fn()}
      onTitleChange={vi.fn()}
      saveError=""
      values={values}
    />
  )
}

describe('PublicationMainInfo context visibility', () => {
  it('toggles visibility independently and keeps the chip removal action', () => {
    render(<MainInfoHarness />)
    expect(screen.getByRole('button', { name: 'Visibility in Works' }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /context/i }))
    fireEvent.click(screen.getByRole('option', { name: 'Blog' }))
    expect(screen.getByRole('button', { name: 'Visibility in Blog' }).getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(screen.getByRole('button', { name: 'Visibility in Works' }))
    expect(screen.getByRole('button', { name: 'Visibility in Works' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'Visibility in Blog' }).getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(screen.getByRole('button', { name: 'Visibility in Blog' }))
    expect(screen.getByRole('button', { name: 'Visibility in Blog' }).getAttribute('aria-pressed')).toBe('true')

    const worksChip = screen.getByRole('button', { name: 'Visibility in Works' })
      .closest<HTMLElement>('.publication-context-chip')!
    fireEvent.click(within(worksChip).getByTestId('CancelIcon'))
    expect(screen.queryByRole('button', { name: 'Visibility in Works' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Visibility in Blog' })).toBeDefined()
  })
})
