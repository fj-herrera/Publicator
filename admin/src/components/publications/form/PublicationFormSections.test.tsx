import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicationFormSectionId } from '../../../entities/publication-form'
import { createEmptyFormValues } from './publication-form-utils'
import PublicationFormSections from './PublicationFormSections'

const catalogs = {
  types: [{ id: 1, name: 'Article' }],
  contexts: [{ id: 2, name: 'Website' }, { id: 3, name: 'Portfolio' }],
  clients: [{ id: 4, name: 'Client name', logo: null }],
}

function renderSections({
  values = createEmptyFormValues(),
  openSection = 'mainInfo' as PublicationFormSectionId,
  sectionComplete = { mainInfo: false, assets: false, texts: false },
} = {}) {
  const onSectionChange = vi.fn()
  render(
    <PublicationFormSections
      catalogs={catalogs}
      onSectionChange={onSectionChange}
      openSection={openSection}
      sectionComplete={sectionComplete}
      sectionContent={{ mainInfo: 'Main content', assets: 'Assets content', texts: 'Texts content' }}
      values={values}
    />,
  )
  return onSectionChange
}

function header(section: PublicationFormSectionId) {
  return document.getElementById(`publication-section-${section}-header`)!
}

describe('PublicationFormSections', () => {
  it('shows the sections in order with their progress and accessibility links', () => {
    renderSections({
      openSection: 'assets',
      sectionComplete: { mainInfo: true, assets: false, texts: true },
    })

    expect(screen.getByLabelText('2 of 3 sections complete').textContent).toBe('2/3')
    expect(Number(screen.getByRole('progressbar', { name: 'Form completion' }).getAttribute('aria-valuenow')))
      .toBeCloseTo(200 / 3)
    expect(Array.from(document.querySelectorAll('.publication-form-section-title'), (node) => node.textContent))
      .toEqual(['Main Info', 'Assets', 'Texts'])
    expect(screen.getByLabelText('Main Info complete')).toBeDefined()
    expect(screen.queryByLabelText('Assets complete')).toBeNull()
    expect(screen.getByLabelText('Texts complete')).toBeDefined()
    for (const section of ['mainInfo', 'assets', 'texts'] as const) {
      expect(header(section).getAttribute('aria-expanded')).toBe(String(section === 'assets'))
      expect(header(section).getAttribute('aria-controls')).toBe(`publication-section-${section}`)
    }
    expect(document.getElementById('publication-section-texts')?.textContent).toBe('Texts content')
  })

  it('summarizes the current values using the catalog names', () => {
    const values = createEmptyFormValues()
    values.mainInfo = {
      ...values.mainInfo,
      title: '  My title  ',
      typeId: 1,
      clientId: 4,
      contexts: [3, 99, 2].map((contextId) => (
        { id: null, contextId, position: 1, visible: false, featured: false }
      )),
      tagIds: [5, 6],
    }
    values.assets.collectionIds = [1, 2, 3]
    renderSections({ values })

    expect(header('mainInfo').querySelector('.publication-main-info-title')?.textContent).toBe('My title')
    expect(header('mainInfo').querySelector('.publication-main-info-metadata')?.textContent)
      .toBe('ArticlePortfolio, WebsiteClient name2')
    expect(header('assets').textContent).toContain('Collections3Assets0')
    expect(header('texts').textContent).toContain('Plain Texts0MD Texts0')
  })

  it('reports opening a closed section and closing the open one without changing it itself', () => {
    const onSectionChange = renderSections()
    fireEvent.click(header('texts'))
    fireEvent.click(header('mainInfo'))

    expect(onSectionChange.mock.calls).toEqual([['texts', true], ['mainInfo', false]])
    expect(header('mainInfo').getAttribute('aria-expanded')).toBe('true')
    expect(header('texts').getAttribute('aria-expanded')).toBe('false')
  })
})
