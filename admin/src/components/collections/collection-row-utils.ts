import type { CollectionAsset, CollectionRow } from '../../entities/collection'
import type { CollectionsData } from '../../hooks/useCollectionsData'

export function buildCollectionRows(
  data: Pick<CollectionsData, 'collections' | 'collectionAssets' | 'contexts'>,
): CollectionRow[] {
  const contextsByPublication = new Map<number, { id: number; name: string }[]>()
  data.contexts.forEach((link) => {
    const current = contextsByPublication.get(link.publication.id) ?? []
    contextsByPublication.set(link.publication.id, [...current, link.context])
  })

  const assetsByCollection = new Map<number, CollectionAsset[]>()
  data.collectionAssets.forEach((item) => {
    const current = assetsByCollection.get(item.collection.id) ?? []
    assetsByCollection.set(item.collection.id, [...current, item])
  })

  const sorted = [...data.collections].sort((a, b) => (
    a.publication.id - b.publication.id || a.position - b.position
  ))
  const positionsByPublication = new Map<number, number[]>()
  sorted.forEach((collection) => {
    const current = positionsByPublication.get(collection.publication.id) ?? []
    positionsByPublication.set(collection.publication.id, [...current, collection.position])
  })

  return sorted.map((collection) => {
    const positions = positionsByPublication.get(collection.publication.id) ?? []

    return {
      ...collection,
      contexts: contextsByPublication.get(collection.publication.id) ?? [],
      assets: [...(assetsByCollection.get(collection.id) ?? [])]
        .sort((a, b) => a.position - b.position),
      isFirst: collection.position === positions[0],
      isLast: collection.position === positions[positions.length - 1],
    }
  })
}
