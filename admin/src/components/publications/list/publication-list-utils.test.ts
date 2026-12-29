import { describe, expect, it } from 'vitest'
import type { Asset } from '../../../entities/asset'
import type { Collection } from '../../../entities/collection'
import type { PublicationListData, PublicationRecord } from '../../../entities/publication'
import {
  buildPublicationRows,
  filterPublicationRows,
  type PublicationListFilters,
  type PublicationListRow,
} from './publication-list-utils'

const publication = (id: number): PublicationRecord => ({
  id,
  type: { id: 1, name: 'Article' },
  meta: { id, title: `Title ${id}`, slug: `title-${id}`, date: '2025-01-01', status: 'draft', client: null },
})

const asset = (id: number): Asset => ({
  id, type: 'Image', url: `/image-${id}.png`, dimensions: null,
})

const collection = (id: number, publicationId: number): Collection => ({
  id,
  name: `Collection ${id}`,
  type: 'Gallery',
  position: id,
  publication: {
    id: publicationId,
    meta: { title: `Title ${publicationId}`, slug: `title-${publicationId}`, date: '2025-01-01', client: null },
  },
})

function emptyData(publications: PublicationRecord[] = []): PublicationListData {
  return {
    publications,
    metas: [],
    contexts: [],
    types: [],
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

function makeRow(
  id: number,
  options: {
    title?: string
    slug?: string
    typeId?: number
    client?: { id: number; name: string; logo: null } | null
  } = {},
): PublicationListRow {
  const record = publication(id)
  const data = emptyData([{
    ...record,
    type: { id: options.typeId ?? 1, name: options.typeId === 2 ? 'Video' : 'Article' },
    meta: {
      ...record.meta,
      title: options.title ?? record.meta.title,
      slug: options.slug ?? record.meta.slug,
      client: options.client ?? null,
    },
  }])
  return buildPublicationRows(data)[0]
}

function noFilters(): PublicationListFilters {
  return { visibility: [], contexts: [], types: [], clients: [], tags: [] }
}

function addContext(row: PublicationListRow, id: number, visible: boolean) {
  row.publicationContexts.push({
    id,
    publication: { id: row.id },
    context: { id, name: `Context ${id}` },
    visible,
    featured: false,
    position: id,
  })
}

describe('buildPublicationRows', () => {
  it('returns no rows without publications, and preserves order with empty relations', () => {
    expect(buildPublicationRows(emptyData())).toEqual([])
    const publications = [publication(2), publication(1)]
    expect(buildPublicationRows(emptyData(publications))).toEqual(publications.map((item) => ({
      ...item,
      publicationContexts: [],
      tags: [],
      skills: [],
      assets: [],
      collectionCount: 0,
      directAssetCount: 0,
      collectionAssetCount: 0,
    })))
  })

  it('groups contexts and tags by publication without changing their order or deduplicating tags', () => {
    const data = emptyData([publication(1), publication(2)])
    data.publicationContexts = [
      { id: 1, publication: { id: 2 }, context: { id: 8, name: 'Second' }, visible: false, featured: false, position: 2 },
      { id: 2, publication: { id: 1 }, context: { id: 9, name: 'First' }, visible: true, featured: true, position: 1 },
      { id: 3, publication: { id: 2 }, context: { id: 7, name: 'Third' }, visible: true, featured: false, position: 3 },
    ]
    const tag = { id: 3, name: 'React' }
    data.publicationTags = [
      { id: 1, publication: { id: 2 }, tag },
      { id: 2, publication: { id: 1 }, tag: { id: 4, name: 'TypeScript' } },
      { id: 3, publication: { id: 2 }, tag },
    ]

    const rows = buildPublicationRows(data)
    expect(rows[0].publicationContexts).toEqual([data.publicationContexts[1]])
    expect(rows[0].tags).toEqual([{ id: 4, name: 'TypeScript' }])
    expect(rows[1].publicationContexts).toEqual([data.publicationContexts[0], data.publicationContexts[2]])
    expect(rows[1].tags).toEqual([tag, tag])
  })

  it('deduplicates skills across repeated groups, keeping insertion order and the latest value', () => {
    const data = emptyData([publication(1), publication(2)])
    data.publicationSkillGroups = [
      { id: 1, publication: { id: 1 }, skillGroup: { id: 10, name: 'First' } },
      { id: 2, publication: { id: 1 }, skillGroup: { id: 11, name: 'Second' } },
      { id: 3, publication: { id: 1 }, skillGroup: { id: 10, name: 'First' } },
      { id: 4, publication: { id: 2 }, skillGroup: { id: 12, name: 'Other' } },
    ]
    data.skillGroupSkills = [
      { id: 1, skillGroup: { id: 10 }, skill: { id: 1, name: 'Original', icon: null } },
      { id: 2, skillGroup: { id: 10 }, skill: { id: 2, name: 'Second', icon: null } },
      { id: 3, skillGroup: { id: 11 }, skill: { id: 1, name: 'Updated', icon: '/icon.svg' } },
      { id: 4, skillGroup: { id: 12 }, skill: { id: 3, name: 'Other', icon: null } },
    ]
    const rows = buildPublicationRows(data)
    expect(rows[0].skills).toEqual([
      { id: 1, name: 'Updated', icon: '/icon.svg' },
      { id: 2, name: 'Second', icon: null },
    ])
    expect(rows[1].skills).toEqual([{ id: 3, name: 'Other', icon: null }])
  })

  it('prioritizes thumbnails, sorts by position, deduplicates assets and counts each source separately', () => {
    const data = emptyData([publication(1), publication(2)])
    const [a, b, c, d, e] = [1, 2, 3, 4, 5].map(asset)
    data.publicationAssets = [
      { id: 1, publication: { id: 1 }, asset: a, role: 'cover' },
      { id: 2, publication: { id: 1 }, asset: a, role: 'cover' },
      { id: 3, publication: { id: 1 }, asset: b, role: 'main' },
      { id: 4, publication: { id: 2 }, asset: e, role: 'cover' },
    ]
    data.collections = [collection(10, 1), collection(11, 1), collection(12, 2)]
    data.collectionAssets = [
      { id: 1, collection: { id: 10 }, asset: c, role: 'item', position: 2 },
      { id: 2, collection: { id: 10 }, asset: a, role: 'MAIN THUMBNAIL', position: 8 },
      { id: 3, collection: { id: 11 }, asset: d, role: 'Thumbnail small', position: 1 },
      { id: 4, collection: { id: 11 }, asset: c, role: 'item', position: 3 },
      { id: 5, collection: { id: 12 }, asset: e, role: 'item', position: 1 },
    ]
    const before = structuredClone(data)
    const [row, other] = buildPublicationRows(data)
    expect(row.assets).toEqual([
      { asset: d, role: 'Thumbnail small', position: 1 },
      { asset: a, role: 'MAIN THUMBNAIL', position: 8 },
      { asset: b, role: 'main', position: 0 },
      { asset: c, role: 'item', position: 2 },
    ])
    expect([row.collectionCount, row.directAssetCount, row.collectionAssetCount]).toEqual([2, 2, 3])
    expect([other.collectionCount, other.directAssetCount, other.collectionAssetCount]).toEqual([1, 1, 1])
    expect(other.assets).toEqual([{ asset: e, role: 'cover', position: 0 }])
    expect(data).toEqual(before)
  })
})

describe('filterPublicationRows', () => {
  it('searches trimmed, case-insensitive titles and slugs', () => {
    const rows = [
      makeRow(1, { title: 'First Publication', slug: 'first-item' }),
      makeRow(2, { title: 'Second Publication', slug: 'special-slug' }),
      makeRow(3),
    ]

    expect(filterPublicationRows(rows, '  FIRST ', noFilters()).map(({ id }) => id)).toEqual([1])
    expect(filterPublicationRows(rows, ' SPECIAL-SLUG ', noFilters()).map(({ id }) => id)).toEqual([2])
    expect(filterPublicationRows(rows, '   ', noFilters())).toEqual(rows)
  })

  const individualFilterCases: [string, Partial<PublicationListFilters>, number[]][] = [
    ['type', { types: ['2'] }, [2]],
    ['client', { clients: ['20'] }, [2]],
    ['tag', { tags: ['30'] }, [2]],
    ['context', { contexts: ['40'] }, [2]],
    ['visibility', { visibility: ['hidden'] }, [2, 3]],
  ]

  it.each(individualFilterCases)('filters by %s', (_label, selectedFilters, expectedIds) => {
    const first = makeRow(1, { client: { id: 10, name: 'First Client', logo: null } })
    first.tags.push({ id: 31, name: 'TypeScript' })
    addContext(first, 41, true)

    const second = makeRow(2, {
      typeId: 2,
      client: { id: 20, name: 'Second Client', logo: null },
    })
    second.tags.push({ id: 30, name: 'React' })
    addContext(second, 40, false)

    const third = makeRow(3)
    const filters = { ...noFilters(), ...selectedFilters }

    expect(filterPublicationRows([first, second, third], '', filters).map(({ id }) => id))
      .toEqual(expectedIds)
  })

  it('matches visibility only among the selected contexts', () => {
    const first = makeRow(1)
    addContext(first, 10, true)
    addContext(first, 11, false)
    const second = makeRow(2)
    addContext(second, 10, false)
    const third = makeRow(3)
    addContext(third, 11, true)

    expect(filterPublicationRows([first, second, third], '', {
      ...noFilters(),
      contexts: ['10'],
      visibility: ['hidden'],
    }).map(({ id }) => id)).toEqual([2])

    expect(filterPublicationRows([first, second, third], '', {
      ...noFilters(),
      contexts: ['10', '11'],
      visibility: ['visible'],
    }).map(({ id }) => id)).toEqual([1, 3])
  })

  it('includes contextless rows for hidden visibility only when no context is selected', () => {
    const contextless = makeRow(1)
    const visible = makeRow(2)
    addContext(visible, 10, true)

    expect(filterPublicationRows([contextless, visible], '', {
      ...noFilters(),
      visibility: ['hidden'],
    }).map(({ id }) => id)).toEqual([1])

    expect(filterPublicationRows([contextless, visible], '', {
      ...noFilters(),
      contexts: ['10'],
      visibility: ['hidden'],
    })).toEqual([])
  })
})
