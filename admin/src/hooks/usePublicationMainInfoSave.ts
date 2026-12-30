import { useRef, useState } from 'react'
import type { MainInfoValues } from '../entities/publication-form'
import { getErrorMessage } from '../services/api-error'
import {
  createMetaRequest,
  createPublicationContextRequest,
  createPublicationRequest,
  createPublicationSkillGroupRequest,
  createPublicationTagRequest,
  deletePublicationContextRequest,
  deletePublicationSkillGroupRequest,
  deletePublicationTagRequest,
  getMainInfoRelations,
  updateMetaRequest,
  updatePublicationContextVisibilityRequest,
  updatePublicationRequest,
} from '../services/publication-form.service'
import { invalidate, type ResourceName } from '../state/resource-invalidation'

type PublicationMainInfoSaveOptions = {
  initialPublicationId: number | null
  initialMetaId: number | null
  savedMainInfo: MainInfoValues
}

function usePublicationMainInfoSave({
  initialPublicationId,
  initialMetaId,
  savedMainInfo,
}: PublicationMainInfoSaveOptions) {
  const [publicationId, setPublicationId] = useState(initialPublicationId)
  const publicationIdRef = useRef(initialPublicationId)
  const [metaId, setMetaId] = useState(initialMetaId)
  const metaIdRef = useRef(initialMetaId)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const savingLock = useRef(false)
  const savedSnapshot = useRef<string | null>(
    initialPublicationId === null ? null : JSON.stringify(savedMainInfo),
  )

  const save = async (mainInfo: MainInfoValues) => {
    if (savingLock.current || mainInfo.typeId === null) return false
    const snapshot = JSON.stringify(mainInfo)
    if (
      publicationIdRef.current !== null
      && metaIdRef.current !== null
      && savedSnapshot.current === snapshot
    ) {
      return true
    }

    savingLock.current = true
    setIsSaving(true)
    setSaveError('')
    // Collected as writes are confirmed so a partial save still refreshes what changed.
    const written = new Set<ResourceName>()
    const completed: string[] = []
    let step = 'Metadata'
    try {
      let nextMetaId = metaIdRef.current
      const metaInput = {
        title: mainInfo.title.trim(),
        slug: mainInfo.slug.trim(),
        clientId: mainInfo.clientId,
      }

      if (nextMetaId === null) {
        const createdMeta = await createMetaRequest({
          ...metaInput,
          date: new Date().toISOString().slice(0, 10),
          status: 'draft',
        })
        nextMetaId = createdMeta.id
        written.add('publications')
        metaIdRef.current = nextMetaId
        setMetaId(nextMetaId)
      } else {
        await updateMetaRequest(nextMetaId, metaInput)
        written.add('publications')
      }
      completed.push(`Metadata #${nextMetaId} saved`)

      step = 'Publication'
      let nextPublicationId = publicationIdRef.current
      if (nextPublicationId === null) {
        const createdPublication = await createPublicationRequest(mainInfo.typeId, nextMetaId)
        nextPublicationId = createdPublication.id
        written.add('publications')
        publicationIdRef.current = nextPublicationId
        setPublicationId(nextPublicationId)
      } else {
        await updatePublicationRequest(nextPublicationId, mainInfo.typeId)
        written.add('publications')
      }
      completed.push(`Publication #${nextPublicationId} saved`)

      step = 'Loading current associations'
      const currentRelations = await getMainInfoRelations()
      const currentContexts = currentRelations.contexts.filter(
        (item) => item.publication.id === nextPublicationId,
      )
      const selectedContextIds = new Set(mainInfo.contexts.map((item) => item.contextId))
      for (const relation of currentContexts) {
        if (!selectedContextIds.has(relation.context.id)) {
          step = `Removing context #${relation.context.id}`
          await deletePublicationContextRequest(relation.id)
          written.add('publicationContexts')
          completed.push(`Context #${relation.context.id} removed`)
        }
      }

      const lastPositions = new Map<number, number>()
      currentRelations.contexts.forEach((item) => {
        lastPositions.set(item.context.id, Math.max(
          lastPositions.get(item.context.id) ?? 0,
          item.position,
        ))
      })
      for (const draft of mainInfo.contexts) {
        const { contextId, visible } = draft
        const existing = currentContexts.find((item) => item.context.id === contextId)
        if (existing) {
          if (existing.visible !== visible) {
            step = `Updating visibility for context #${contextId}`
            await updatePublicationContextVisibilityRequest(existing.id, visible)
            written.add('publicationContexts')
            completed.push(`Visibility for context #${contextId} updated`)
          }
          continue
        }
        const position = (lastPositions.get(contextId) ?? 0) + 1
        step = `Adding context #${contextId}`
        const created = await createPublicationContextRequest({
          publicationId: nextPublicationId,
          contextId,
          position,
          visible,
          featured: false,
        })
        written.add('publicationContexts')
        completed.push(`Context #${contextId} added`)
        lastPositions.set(contextId, created.position)
      }

      const currentTags = currentRelations.tags.filter(
        (item) => item.publication.id === nextPublicationId,
      )
      const selectedTagIds = new Set(mainInfo.tagIds)
      for (const relation of currentTags) {
        if (!selectedTagIds.has(relation.tag.id)) {
          step = `Removing tag #${relation.tag.id}`
          await deletePublicationTagRequest(relation.id)
          written.add('publicationTags')
          completed.push(`Tag #${relation.tag.id} removed`)
        }
      }
      for (const tagId of selectedTagIds) {
        if (!currentTags.some((item) => item.tag.id === tagId)) {
          step = `Adding tag #${tagId}`
          await createPublicationTagRequest(nextPublicationId, tagId)
          written.add('publicationTags')
          completed.push(`Tag #${tagId} added`)
        }
      }

      const currentSkillGroups = currentRelations.skillGroups.filter(
        (item) => item.publication.id === nextPublicationId,
      )
      const selectedSkillGroupIds = new Set(mainInfo.skillGroupIds)
      for (const relation of currentSkillGroups) {
        if (!selectedSkillGroupIds.has(relation.skillGroup.id)) {
          step = `Removing skill group #${relation.skillGroup.id}`
          await deletePublicationSkillGroupRequest(relation.id)
          written.add('publicationSkillGroups')
          completed.push(`Skill group #${relation.skillGroup.id} removed`)
        }
      }
      for (const skillGroupId of selectedSkillGroupIds) {
        if (!currentSkillGroups.some((item) => item.skillGroup.id === skillGroupId)) {
          step = `Adding skill group #${skillGroupId}`
          await createPublicationSkillGroupRequest(nextPublicationId, skillGroupId)
          written.add('publicationSkillGroups')
          completed.push(`Skill group #${skillGroupId} added`)
        }
      }

      savedSnapshot.current = snapshot
      return true
    } catch (error) {
      setSaveError(
        `${completed.length ? `Completed: ${completed.join('; ')}. ` : 'No writes confirmed. '}`
        + `${step} failed: ${getErrorMessage(error, 'Could not save Main Info.')} `
        + 'Retry to continue; existing associations will be checked.',
      )
      return false
    } finally {
      if (written.size > 0) invalidate(...written)
      savingLock.current = false
      setIsSaving(false)
    }
  }

  // Reads the ref so callers see an ID confirmed earlier in the same event.
  const getPublicationId = () => publicationIdRef.current

  // Reads the lock, which is set before React renders isSaving.
  const isSaveLocked = () => savingLock.current

  return { publicationId, metaId, isSaving, saveError, setSaveError, getPublicationId, isSaveLocked, save }
}

export default usePublicationMainInfoSave
