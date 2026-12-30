import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PublicationFormData } from '../../../entities/publication-form'
import { createEmptyFormValues } from './publication-form-utils'
import PublicationForm from './PublicationForm'

const mocks = vi.hoisted(() => ({
  createMetaRequest: vi.fn(),
  updateMetaRequest: vi.fn(),
  createPublicationRequest: vi.fn(),
  updatePublicationRequest: vi.fn(),
  getMainInfoRelations: vi.fn(),
  createPublicationContextRequest: vi.fn(),
  updatePublicationContextVisibilityRequest: vi.fn(),
  createPublicationTagRequest: vi.fn(),
  createPublicationSkillGroupRequest: vi.fn(),
  invalidate: vi.fn(),
}))

const validateTo = vi.hoisted(() => vi.fn())

vi.mock('../../../hooks/usePublicationForm', async (importOriginal) => {
  const { default: usePublicationForm } = await importOriginal<typeof import('../../../hooks/usePublicationForm')>()
  return {
    default: function useObservedPublicationForm(...args: Parameters<typeof usePublicationForm>) {
      const form = usePublicationForm(...args)
      return {
        ...form,
        validateTo: (target: Parameters<typeof form.validateTo>[0]) => {
          validateTo(target)
          return form.validateTo(target)
        },
      }
    },
  }
})
vi.mock('../../../services/publication-form.service', () => ({
  ...mocks,
  deletePublicationContextRequest: vi.fn(),
  deletePublicationTagRequest: vi.fn(),
  deletePublicationSkillGroupRequest: vi.fn(),
}))
vi.mock('../../../state/resource-invalidation', () => ({ invalidate: mocks.invalidate }))
vi.mock('./PublicationMainInfo', () => ({
  default: ({ saveError, onContinue, onTitleChange, onChange, values }: {
    saveError: string
    onContinue: () => void
    onTitleChange: (title: string) => void
    onChange: (changes: Partial<PublicationFormData['initialValues']['mainInfo']>) => void
    values: PublicationFormData['initialValues']['mainInfo']
  }) => (
    <div>
      {saveError && <p role="alert">{saveError}</p>}
      <button onClick={() => onTitleChange('New title')} type="button">Edit title</button>
      <button onClick={() => onChange({
        contexts: values.contexts.map((context) => ({ ...context, visible: !context.visible })),
      })} type="button">Toggle visibility</button>
      <button onClick={onContinue} type="button">Continue Main Info</button>
    </div>
  ),
}))
vi.mock('../assets/PublicationAssets', () => ({ default: () => <div>Assets editor</div> }))
vi.mock('./PublicationTexts', () => ({ default: () => <div>Texts editor</div> }))

function makeData(): PublicationFormData {
  const initialValues = createEmptyFormValues()
  initialValues.mainInfo = {
    ...initialValues.mainInfo,
    title: 'Title',
    slug: 'title',
    typeId: 1,
    contexts: [{ id: null, contextId: 2, position: 1, visible: false, featured: false }],
    tagIds: [4],
  }
  return {
    publicationId: null,
    metaId: null,
    publicationTexts: [],
    catalogs: {
      types: [], clients: [], contexts: [], tags: [], skillGroups: [],
      collections: [], publicationRoles: [], lastContextPosition: {},
    },
    initialValues,
  }
}

describe('PublicationForm main info saving', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.createMetaRequest.mockResolvedValue({ id: 11 })
    mocks.updateMetaRequest.mockResolvedValue({ id: 11 })
    mocks.createPublicationRequest.mockResolvedValue({ id: 12 })
    mocks.updatePublicationRequest.mockResolvedValue({ id: 12 })
    mocks.getMainInfoRelations.mockResolvedValue({ contexts: [], tags: [], skillGroups: [] })
    mocks.createPublicationContextRequest.mockResolvedValue({ position: 1 })
    mocks.updatePublicationContextVisibilityRequest.mockResolvedValue({})
    mocks.createPublicationTagRequest.mockResolvedValue({})
  })

  it('saves main info and proceeds to assets', async () => {
    render(<PublicationForm data={makeData()} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')
    expect(mocks.createPublicationContextRequest).toHaveBeenCalledOnce()
    expect(mocks.createPublicationTagRequest).toHaveBeenCalledOnce()
    expect(mocks.invalidate).toHaveBeenCalledWith('publications', 'publicationContexts', 'publicationTags')
  })

  it('sends no save requests when an existing publication is unchanged', async () => {
    const data = { ...makeData(), publicationId: 12, metaId: 11 }
    render(<PublicationForm data={data} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')

    for (const request of Object.values(mocks)) expect(request).not.toHaveBeenCalled()
  })

  it('updates the records of an existing publication without creating new ones', async () => {
    mocks.getMainInfoRelations.mockResolvedValue({
      contexts: [{ id: 9, publication: { id: 12 }, context: { id: 2 }, position: 1, visible: false }],
      tags: [{ id: 8, publication: { id: 12 }, tag: { id: 4 } }],
      skillGroups: [],
    })
    const data = { ...makeData(), publicationId: 12, metaId: 11 }
    render(<PublicationForm data={data} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit title' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')

    expect(mocks.updateMetaRequest).toHaveBeenCalledExactlyOnceWith(11, {
      title: 'New title', slug: 'new-title', clientId: null,
    })
    expect(mocks.updatePublicationRequest).toHaveBeenCalledExactlyOnceWith(12, 1)
    expect(mocks.createMetaRequest).not.toHaveBeenCalled()
    expect(mocks.createPublicationRequest).not.toHaveBeenCalled()
    expect(mocks.createPublicationContextRequest).not.toHaveBeenCalled()
    expect(mocks.updatePublicationContextVisibilityRequest).not.toHaveBeenCalled()
    expect(mocks.createPublicationTagRequest).not.toHaveBeenCalled()
    expect(mocks.createPublicationSkillGroupRequest).not.toHaveBeenCalled()
    expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith('publications')
  })

  it('ignores further save actions while a save is pending without validating again', async () => {
    let resolveMeta: (meta: { id: number }) => void = () => {}
    mocks.createMetaRequest.mockReturnValueOnce(new Promise((resolve) => { resolveMeta = resolve }))
    const onCancel = vi.fn()
    render(<PublicationForm data={makeData()} onCancel={onCancel} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    const save = screen.getByRole('button', { name: 'Save' })
    const assetsHeader = document.getElementById('publication-section-assets-header')!

    // A single act runs both clicks before React can disable the button.
    act(() => {
      save.click()
      save.click()
    })
    fireEvent.click(save)
    fireEvent.click(assetsHeader)

    expect(validateTo).toHaveBeenCalledOnce()
    expect(mocks.createMetaRequest).toHaveBeenCalledOnce()

    await act(async () => resolveMeta({ id: 11 }))
    await waitFor(() => expect(onCancel).toHaveBeenCalledOnce())
    expect(mocks.createPublicationRequest).toHaveBeenCalledOnce()
  })

  it('saves through the section headers, ignoring them while saving', async () => {
    let resolveMeta: (meta: { id: number }) => void = () => {}
    mocks.createMetaRequest.mockReturnValueOnce(new Promise((resolve) => { resolveMeta = resolve }))
    render(<PublicationForm data={makeData()} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    const header = (section: string) => document.getElementById(`publication-section-${section}-header`)!
    fireEvent.click(header('assets'))
    fireEvent.click(header('texts'))
    expect(mocks.createMetaRequest).toHaveBeenCalledOnce()
    expect(header('mainInfo').getAttribute('aria-expanded')).toBe('true')

    resolveMeta({ id: 11 })
    await waitFor(() => expect(header('assets').getAttribute('aria-expanded')).toBe('true'))
    expect(header('texts').getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(header('mainInfo'))
    expect(header('mainInfo').getAttribute('aria-expanded')).toBe('true')
    expect(header('assets').getAttribute('aria-expanded')).toBe('false')
  })

  it('creates a context with its selected visibility', async () => {
    render(<PublicationForm data={makeData()} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Toggle visibility' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')
    expect(mocks.createPublicationContextRequest).toHaveBeenCalledWith({
      publicationId: 12, contextId: 2, position: 1, visible: true, featured: false,
    })
  })

  it.each([false, true])('updates existing visibility from %s without changing status', async (visible) => {
    const data = { ...makeData(), publicationId: 12, metaId: 11 }
    data.initialValues.mainInfo.status = 'another-state'
    data.initialValues.mainInfo.contexts[0].visible = visible
    mocks.getMainInfoRelations.mockResolvedValue({
      contexts: [{ id: 9, publication: { id: 12 }, context: { id: 2 }, position: 1, visible, featured: true }],
      tags: [{ id: 8, publication: { id: 12 }, tag: { id: 4 } }],
      skillGroups: [],
    })
    render(<PublicationForm data={data} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Toggle visibility' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')
    expect(mocks.updatePublicationContextVisibilityRequest).toHaveBeenCalledExactlyOnceWith(9, !visible)
    expect(mocks.updateMetaRequest).toHaveBeenCalledWith(11, {
      title: 'Title', slug: 'title', clientId: null,
    })
    expect(mocks.invalidate).toHaveBeenCalledWith('publications', 'publicationContexts')
  })

  it('reports a visibility update failure and retries it', async () => {
    const data = { ...makeData(), publicationId: 12, metaId: 11 }
    mocks.getMainInfoRelations.mockResolvedValue({
      contexts: [{ id: 9, publication: { id: 12 }, context: { id: 2 }, position: 1, visible: false }],
      tags: [{ id: 8, publication: { id: 12 }, tag: { id: 4 } }],
      skillGroups: [],
    })
    mocks.updatePublicationContextVisibilityRequest.mockRejectedValueOnce(new Error('Unavailable'))
    render(<PublicationForm data={data} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Toggle visibility' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    expect((await screen.findByRole('alert')).textContent)
      .toContain('Updating visibility for context #2 failed: Unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')
    expect(mocks.updatePublicationContextVisibilityRequest).toHaveBeenCalledTimes(2)
  })

  it('reports completed writes and retries a failed association without duplicating earlier ones', async () => {
    mocks.createPublicationTagRequest.mockRejectedValueOnce(new Error('Tag failed'))
    mocks.getMainInfoRelations.mockResolvedValueOnce({ contexts: [], tags: [], skillGroups: [] })
      .mockResolvedValueOnce({
        contexts: [{ id: 9, publication: { id: 12 }, context: { id: 2 }, position: 1, visible: false }],
        tags: [], skillGroups: [],
      })
    render(<PublicationForm data={makeData()} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Metadata #11 saved')
    expect(alert.textContent).toContain('Publication #12 saved')
    expect(alert.textContent).toContain('Context #2 added')
    expect(alert.textContent).toContain('Adding tag #4 failed: Tag failed')
    expect(mocks.invalidate).toHaveBeenCalledWith('publications', 'publicationContexts')
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')
    expect(mocks.createMetaRequest).toHaveBeenCalledOnce()
    expect(mocks.createPublicationRequest).toHaveBeenCalledOnce()
    expect(mocks.createPublicationContextRequest).toHaveBeenCalledOnce()
    expect(mocks.createPublicationTagRequest).toHaveBeenCalledTimes(2)
    expect(mocks.updateMetaRequest).toHaveBeenCalledOnce()
  })

  it('reports an initial metadata failure without claiming successful writes', async () => {
    mocks.createMetaRequest.mockRejectedValueOnce(new Error('Metadata unavailable'))
    render(<PublicationForm data={makeData()} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent)
      .toContain('No writes confirmed. Metadata failed: Metadata unavailable'))
    expect(mocks.invalidate).not.toHaveBeenCalled()
    expect(mocks.createPublicationRequest).not.toHaveBeenCalled()
  })

  it('reuses confirmed metadata if publication creation fails', async () => {
    mocks.createPublicationRequest.mockRejectedValueOnce(new Error('Publication unavailable'))
      .mockResolvedValueOnce({ id: 12 })
    render(<PublicationForm data={makeData()} onCancel={vi.fn()} onCreateCollection={vi.fn()} onEditCollection={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    expect((await screen.findByRole('alert')).textContent)
      .toContain('Completed: Metadata #11 saved. Publication failed: Publication unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Continue Main Info' }))
    await screen.findByText('Assets editor')
    expect(mocks.createMetaRequest).toHaveBeenCalledOnce()
    expect(mocks.updateMetaRequest).toHaveBeenCalledOnce()
    expect(mocks.createPublicationRequest).toHaveBeenCalledTimes(2)
  })
})
