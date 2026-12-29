import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { PublicationListData } from '../../../entities/publication'
import PublicationList from './PublicationList'

const mocks = vi.hoisted(() => ({
  usePublicationsData: vi.fn(),
  deletePublicationRequest: vi.fn(),
  invalidateDeleted: vi.fn(),
}))

vi.mock('../../../hooks/usePublicationsData', () => ({ default: mocks.usePublicationsData }))
vi.mock('../../../services/publications.service', () => ({ deletePublicationRequest: mocks.deletePublicationRequest }))
vi.mock('../../../state/resource-invalidation', () => ({ invalidateDeleted: mocks.invalidateDeleted }))

function makeData(count: number): PublicationListData {
  const publications = Array.from({ length: count }, (_, index) => {
    const id = index + 1
    return {
      id,
      type: { id: id <= 13 ? 1 : 2, name: id <= 13 ? 'Article' : 'Video' },
      meta: {
        id,
        title: `Publication ${id}`,
        slug: `publication-${id}`,
        date: '2025-01-01',
        status: 'draft',
        client: null,
      },
    }
  })
  return {
    publications,
    metas: publications.map(({ meta }) => meta),
    contexts: [],
    types: [{ id: 1, name: 'Article' }, { id: 2, name: 'Video' }],
    clients: [],
    tags: [],
    publicationContexts: [],
    publicationTags: [],
    publicationSkillGroups: [],
    skillGroupSkills: [],
    publicationAssets: [],
    collections: [],
    collectionAssets: [],
  }
}

function setData(count: number) {
  mocks.usePublicationsData.mockReturnValue({
    data: makeData(count),
    isLoading: false,
    error: '',
    retry: vi.fn(),
  })
}

function renderList() {
  return render(<MemoryRouter><PublicationList /></MemoryRouter>)
}

function nextPage() {
  fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
}

describe('PublicationList columns', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setData(1)
  })

  it('hides and restores a column using the column picker', () => {
    renderList()
    const table = screen.getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Tags' })).toBeDefined()

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Columns' }))
    fireEvent.click(screen.getByRole('option', { name: 'Tags' }))
    expect(within(table).queryByRole('columnheader', { name: 'Tags' })).toBeNull()

    fireEvent.click(screen.getByRole('option', { name: 'Tags' }))
    expect(within(table).getByRole('columnheader', { name: 'Tags' })).toBeDefined()
  })

  it('navigates to the selected publication when editing', () => {
    render(
      <MemoryRouter initialEntries={['/publications']}>
        <Routes>
          <Route path="/publications" element={<PublicationList />} />
          <Route path="/publications/:id/edit" element={<div>Edit page</div>} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Edit Publication 1' }))
    expect(screen.getByText('Edit page')).toBeDefined()
  })
})

describe('PublicationList pagination', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.deletePublicationRequest.mockResolvedValue(undefined)
    setData(25)
  })

  it('moves to the last valid page after data shrinks, and keeps that page when it grows again', () => {
    const { rerender } = renderList()
    nextPage()
    nextPage()
    expect(screen.getByText('25–25 of 25')).toBeDefined()

    setData(24)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.getByText('13–24 of 24')).toBeDefined()
    expect(screen.getByText('Publication 13')).toBeDefined()
    expect(screen.getByText('Publication 24')).toBeDefined()

    setData(25)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.getByText('13–24 of 25')).toBeDefined()
    nextPage()
    expect(screen.getByText('25–25 of 25')).toBeDefined()
  })

  it('clamps the page to zero when data becomes empty', () => {
    const { rerender } = renderList()
    nextPage()
    nextPage()
    setData(0)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.getByText('No publications yet')).toBeDefined()

    setData(25)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.getByText('1–12 of 25')).toBeDefined()
  })

  it('shows a valid page after a confirmed deletion and refreshed data', async () => {
    const { rerender } = renderList()
    nextPage()
    nextPage()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Publication 25' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(mocks.invalidateDeleted).toHaveBeenCalledWith('publications'))
    expect(mocks.deletePublicationRequest).toHaveBeenCalledWith(25)

    setData(24)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.getByText('13–24 of 24')).toBeDefined()
    expect(screen.getByText('Publication "Publication 25" deleted.')).toBeDefined()
  })

  it('keeps the page and reports the error when deletion fails', async () => {
    mocks.deletePublicationRequest.mockRejectedValueOnce(new Error('Delete failed'))
    renderList()
    nextPage()
    nextPage()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Publication 25' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Delete failed')).toBeDefined()
    expect(screen.getByText('25–25 of 25')).toBeDefined()
    expect(mocks.invalidateDeleted).not.toHaveBeenCalled()
  })

  it('resets to the first page when searching and filtering', () => {
    renderList()
    nextPage()
    nextPage()
    fireEvent.change(screen.getByRole('textbox', { name: 'Search title or slug' }), {
      target: { value: 'PUBLICATION-1' },
    })
    expect(screen.getByText('1–11 of 11')).toBeDefined()
    expect(screen.getByText('Publication 1')).toBeDefined()
    fireEvent.change(screen.getByRole('textbox', { name: 'Search title or slug' }), {
      target: { value: '' },
    })
    nextPage()
    nextPage()
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Article' }))
    expect(screen.getByText('1–12 of 13')).toBeDefined()
    nextPage()
    expect(screen.getByText('13–13 of 13')).toBeDefined()
  })

  it('offers the available page sizes and resets the page when changing size', () => {
    setData(49)
    renderList()
    nextPage()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page:' }))
    for (const size of ['12', '24', '48']) {
      expect(screen.getByRole('option', { name: size })).toBeDefined()
    }
    fireEvent.click(screen.getByRole('option', { name: '24' }))
    expect(screen.getByText('1–24 of 49')).toBeDefined()
    nextPage()
    expect(screen.getByText('25–48 of 49')).toBeDefined()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page:' }))
    fireEvent.click(screen.getByRole('option', { name: '48' }))
    expect(screen.getByText('1–48 of 49')).toBeDefined()
  })

  it.each([1, 11, 12, 13, 23])('hides the page-size selector for %i results', (count) => {
    setData(count)
    renderList()
    expect(screen.queryByRole('combobox', { name: 'Rows per page:' })).toBeNull()
    expect(screen.queryByText('Rows per page:')).toBeNull()
    expect(screen.getByText(`1–${Math.min(12, count)} of ${count}`)).toBeDefined()
    if (count === 13) {
      nextPage()
      expect(screen.getByText('13–13 of 13')).toBeDefined()
      expect(screen.getByText('Publication 13')).toBeDefined()
    }
  })

  it.each([
    { count: 24, sizes: ['12', '24'] },
    { count: 47, sizes: ['12', '24'] },
    { count: 48, sizes: ['12', '24', '48'] },
  ])('offers only sizes up to the $count available results', ({ count, sizes }) => {
    setData(count)
    renderList()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page:' }))
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(sizes)
  })

  it('reduces the selected size after deletion and keeps navigation working', async () => {
    setData(24)
    const { rerender } = renderList()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page:' }))
    fireEvent.click(screen.getByRole('option', { name: '24' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete Publication 24' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(mocks.invalidateDeleted).toHaveBeenCalledWith('publications'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    setData(23)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.queryByRole('combobox', { name: 'Rows per page:' })).toBeNull()
    expect(screen.getByText('1–12 of 23')).toBeDefined()
    nextPage()
    expect(screen.getByText('13–23 of 23')).toBeDefined()
    expect(screen.getByText('Publication 23')).toBeDefined()

    setData(24)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.getByText('13–24 of 24')).toBeDefined()
    expect(screen.getByRole('combobox', { name: 'Rows per page:' }).textContent).toBe('12')
  })

  it('falls back from 48 to 24 and keeps a valid page after results shrink', () => {
    setData(49)
    const { rerender } = renderList()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page:' }))
    fireEvent.click(screen.getByRole('option', { name: '48' }))
    nextPage()
    expect(screen.getByText('49–49 of 49')).toBeDefined()

    setData(30)
    rerender(<MemoryRouter><PublicationList /></MemoryRouter>)
    expect(screen.getByText('25–30 of 30')).toBeDefined()
    expect(screen.getByRole('combobox', { name: 'Rows per page:' }).textContent).toBe('24')
    fireEvent.click(screen.getByRole('button', { name: 'Go to previous page' }))
    expect(screen.getByText('1–24 of 30')).toBeDefined()
    nextPage()
    expect(screen.getByText('25–30 of 30')).toBeDefined()
  })

  it('reduces the page size after filtering and retains it when the filter is cleared', () => {
    setData(49)
    renderList()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page:' }))
    fireEvent.click(screen.getByRole('option', { name: '48' }))
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Type' }))
    fireEvent.click(screen.getByRole('option', { name: 'Article' }))
    expect(screen.queryByRole('combobox', { name: 'Rows per page:' })).toBeNull()
    expect(screen.getByText('1–12 of 13')).toBeDefined()
    nextPage()
    expect(screen.getByText('13–13 of 13')).toBeDefined()

    fireEvent.click(screen.getByRole('option', { name: 'Article' }))
    expect(screen.getByText('1–12 of 49')).toBeDefined()
    expect(screen.getByRole('combobox', { name: 'Rows per page:' }).textContent).toBe('12')
  })
})
