import { describe, expect, it } from 'vitest'
import type { Collection, CollectionAsset, PublicationContextLink } from '../../entities/collection'
import { buildCollectionRows } from './collection-row-utils'

function collection(id: number, publicationId: number, position: number): Collection {
  return {
    id,
    name: `Collection ${id}`,
    type: 'Gallery',
    position,
    publication: {
      id: publicationId,
      meta: { title: `Publication ${publicationId}`, slug: 'slug', date: '2025-01-01', client: null },
    },
  }
}

function asset(id: number, collectionId: number, position: number): CollectionAsset {
  return {
    id,
    role: 'cover',
    position,
    collection: { id: collectionId },
    asset: { id, type: 'Image', url: `/asset-${id}.png`, dimensions: null },
  }
}

describe('buildCollectionRows', () => {
  it('groups contexts and sorted assets, ordering collections and marking publication boundaries', () => {
    const collections = [
      collection(3, 2, 1),
      collection(2, 1, 3),
      collection(1, 1, 1),
      collection(4, 3, 2),
    ]
    const collectionAssets = [asset(20, 2, 3), asset(10, 2, 1), asset(30, 3, 1)]
    const contexts: PublicationContextLink[] = [
      { id: 1, publication: { id: 1 }, context: { id: 8, name: 'First' } },
      { id: 2, publication: { id: 2 }, context: { id: 9, name: 'Other' } },
      { id: 3, publication: { id: 1 }, context: { id: 7, name: 'Second' } },
    ]

    const rows = buildCollectionRows({ collections, collectionAssets, contexts })

    expect(rows.map(({ id, isFirst, isLast }) => ({ id, isFirst, isLast }))).toEqual([
      { id: 1, isFirst: true, isLast: false },
      { id: 2, isFirst: false, isLast: true },
      { id: 3, isFirst: true, isLast: true },
      { id: 4, isFirst: true, isLast: true },
    ])
    expect(rows[0].contexts).toEqual([contexts[0].context, contexts[2].context])
    expect(rows[1].contexts).toEqual(rows[0].contexts)
    expect(rows[2].contexts).toEqual([contexts[1].context])
    expect(rows[3].contexts).toEqual([])
    expect(rows[1].assets).toEqual([collectionAssets[1], collectionAssets[0]])
    expect(rows[2].assets).toEqual([collectionAssets[2]])
    expect(rows[0].assets).toEqual([])
    expect(collections.map(({ id }) => id)).toEqual([3, 2, 1, 4])
    expect(collectionAssets.map(({ id }) => id)).toEqual([20, 10, 30])
  })

  it('preserves boundary flags for equal positions and handles an empty collection list', () => {
    const rows = buildCollectionRows({
      collections: [collection(1, 1, 2), collection(2, 1, 2)],
      contexts: [],
      collectionAssets: [],
    })
    expect(rows.map(({ id, isFirst, isLast }) => ({ id, isFirst, isLast }))).toEqual([
      { id: 1, isFirst: true, isLast: true },
      { id: 2, isFirst: true, isLast: true },
    ])
    expect(buildCollectionRows({ collections: [], contexts: [], collectionAssets: [] })).toEqual([])
  })
})
