import type { Asset } from '../../../entities/asset'
import type {
  PublicationContextRecord,
  PublicationListData,
  PublicationRecord,
  PublicationTagRecord,
  SkillGroupSkillRecord,
} from '../../../entities/publication'

type PublicationListAsset = { asset: Asset; role: string; position: number }
export type PublicationListRow = PublicationRecord & {
  publicationContexts: PublicationContextRecord[]
  tags: PublicationTagRecord['tag'][]
  skills: SkillGroupSkillRecord['skill'][]
  assets: PublicationListAsset[]
  collectionCount: number
  directAssetCount: number
  collectionAssetCount: number
}

export type PublicationListFilters = {
  visibility: string[]
  contexts: string[]
  types: string[]
  clients: string[]
  tags: string[]
}

function groupBy<T>(items: T[], keyOf: (item: T) => number) {
  const groups = new Map<number, T[]>()
  items.forEach((item) => {
    const key = keyOf(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  })
  return groups
}

export function buildPublicationRows(data: PublicationListData): PublicationListRow[] {
  const contextsByPublication = groupBy(data.publicationContexts, (item) => item.publication.id)
  const tagsByPublication = groupBy(data.publicationTags, (item) => item.publication.id)
  const groupsByPublication = groupBy(data.publicationSkillGroups, (item) => item.publication.id)
  const skillsByGroup = groupBy(data.skillGroupSkills, (item) => item.skillGroup.id)
  const assetsByPublication = groupBy(data.publicationAssets, (item) => item.publication.id)
  const collectionsByPublication = groupBy(data.collections, (item) => item.publication.id)
  const assetsByCollection = groupBy(data.collectionAssets, (item) => item.collection.id)

  return data.publications.map((publication) => {
    const collectionRows = collectionsByPublication.get(publication.id) ?? []
    const assetCandidates: PublicationListAsset[] = [
      ...(assetsByPublication.get(publication.id) ?? []).map((item) => ({
        asset: item.asset,
        role: item.role,
        position: 0,
      })),
      ...collectionRows.flatMap((collection) => (
        assetsByCollection.get(collection.id) ?? []
      ).map((item) => ({
        asset: item.asset,
        role: item.role,
        position: item.position,
      }))),
    ]
    const uniqueAssets = new Map<number, PublicationListAsset>()
    assetCandidates
      .sort((left, right) => {
        const leftThumbnail = left.role.toLowerCase().includes('thumbnail')
        const rightThumbnail = right.role.toLowerCase().includes('thumbnail')
        return Number(rightThumbnail) - Number(leftThumbnail) || left.position - right.position
      })
      .forEach((item) => {
        if (!uniqueAssets.has(item.asset.id)) {
          uniqueAssets.set(item.asset.id, item)
        }
      })

    const skillGroupIds = new Set(
      (groupsByPublication.get(publication.id) ?? []).map((item) => item.skillGroup.id),
    )
    const uniqueSkills = new Map<number, SkillGroupSkillRecord['skill']>()
    skillGroupIds.forEach((skillGroupId) => {
      ;(skillsByGroup.get(skillGroupId) ?? []).forEach(({ skill }) => {
        uniqueSkills.set(skill.id, skill)
      })
    })

    return {
      ...publication,
      publicationContexts: contextsByPublication.get(publication.id) ?? [],
      tags: (tagsByPublication.get(publication.id) ?? []).map((item) => item.tag),
      skills: [...uniqueSkills.values()],
      assets: [...uniqueAssets.values()],
      collectionCount: collectionRows.length,
      directAssetCount: new Set(
        (assetsByPublication.get(publication.id) ?? []).map((item) => item.asset.id),
      ).size,
      collectionAssetCount: new Set(
        collectionRows.flatMap((collection) => (
          assetsByCollection.get(collection.id) ?? []
        ).map((item) => item.asset.id)),
      ).size,
    }
  })
}

export function filterPublicationRows(
  rows: PublicationListRow[],
  search: string,
  filters: PublicationListFilters,
): PublicationListRow[] {
  const normalizedSearch = search.trim().toLocaleLowerCase()

  return rows.filter((row) => {
    const matchesSearch = !normalizedSearch || [row.meta.title, row.meta.slug]
      .some((value) => value.toLocaleLowerCase().includes(normalizedSearch))
    const matchesType = filters.types.length === 0
      || filters.types.includes(String(row.type.id))
    const matchesClient = filters.clients.length === 0
      || (row.meta.client !== null && filters.clients.includes(String(row.meta.client.id)))
    const matchesTags = filters.tags.length === 0
      || row.tags.some((tag) => filters.tags.includes(String(tag.id)))
    const scopedContexts = filters.contexts.length === 0
      ? row.publicationContexts
      : row.publicationContexts.filter((item) => filters.contexts.includes(String(item.context.id)))
    const matchesContext = filters.contexts.length === 0 || scopedContexts.length > 0
    const matchesVisibility = filters.visibility.length === 0 || filters.visibility.some((value) => {
      if (value === 'visible') return scopedContexts.some((item) => item.visible)
      return scopedContexts.some((item) => !item.visible)
        || (filters.contexts.length === 0 && scopedContexts.length === 0)
    })

    return matchesSearch && matchesType && matchesClient && matchesTags
      && matchesContext && matchesVisibility
  })
}
