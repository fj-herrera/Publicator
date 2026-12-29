import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PublicationMultiFilter from './PublicationMultiFilter'

const options = [
  { id: 'a', label: 'Article' },
  { id: 'v', label: 'Video' },
  { id: 'p', label: 'Podcast' },
]

describe('PublicationMultiFilter', () => {
  it('displays the label, initial selections and matching options by id', () => {
    const onChange = vi.fn()
    const { container } = render(
      <PublicationMultiFilter label="Type" options={options} value={['v', 'a', 'unknown']} onChange={onChange} />,
    )
    const input = screen.getByRole('combobox', { name: 'Type' })
    expect(container.querySelector('.publication-filter')).not.toBeNull()
    expect(input.getAttribute('placeholder')).toBe('')
    expect(screen.getByText('Article')).toBeDefined()
    expect(screen.getByText('Video')).toBeDefined()
    fireEvent.mouseDown(input)
    expect(screen.getAllByRole('option').map((option) => option.textContent))
      .toEqual(['Article', 'Video', 'Podcast'])
    expect(screen.getByRole('option', { name: 'Article' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('option', { name: 'Podcast' }).getAttribute('aria-selected')).toBe('false')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('delegates multiple selections and deselection as ids without closing the list', () => {
    const onChange = vi.fn()
    function Harness() {
      const [value, setValue] = useState<string[]>([])
      return <PublicationMultiFilter label="Type" options={options} value={value} onChange={(next) => {
        onChange(next)
        setValue(next)
      }} />
    }
    render(<Harness />)
    const input = screen.getByRole('combobox', { name: 'Type' })
    expect(input.getAttribute('placeholder')).toBe('Select')
    fireEvent.mouseDown(input)
    fireEvent.click(screen.getByRole('option', { name: 'Article' }))
    expect(onChange).toHaveBeenLastCalledWith(['a'])
    expect(screen.getByRole('listbox')).toBeDefined()
    fireEvent.click(screen.getByRole('option', { name: 'Video' }))
    expect(onChange).toHaveBeenLastCalledWith(['a', 'v'])
    fireEvent.click(screen.getByRole('option', { name: 'Article' }))
    expect(onChange).toHaveBeenLastCalledWith(['v'])
    expect(screen.getByRole('option', { name: 'Video' }).getAttribute('aria-selected')).toBe('true')
  })

  it('filters options by label as the user types', async () => {
    render(<PublicationMultiFilter label="Tags" options={options} value={[]} onChange={vi.fn()} />)
    const input = screen.getByRole('combobox', { name: 'Tags' })
    fireEvent.focus(input)
    fireEvent.mouseDown(input)
    fireEvent.change(input, { target: { value: 'vid' } })
    await waitFor(() => expect(
      within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['Video']))
  })
})
