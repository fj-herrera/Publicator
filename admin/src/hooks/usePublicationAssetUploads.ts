import { useRef } from 'react'
import type { Asset } from '../entities/asset'
import type { DirectAssetUploadDraft, DirectPublicationAssetDraft } from '../entities/publication-form'
import { getErrorMessage } from '../services/api-error'
import { createPublicationAsset, getPublicationAssets, uploadAssets } from '../services/assets.service'
import { invalidate, type ResourceName } from '../state/resource-invalidation'

type PublicationAssetUploadsOptions = {
  publicationId: number
  pendingUploads: DirectAssetUploadDraft[]
  uploadRole: string
  onFilesSelected: (files: File[]) => void
  onPendingUploadChange: (key: number, changes: Partial<DirectAssetUploadDraft>) => void
  onPendingUploadRemove: (key: number) => void
  onDirectAssetAdded: (relation: DirectPublicationAssetDraft) => void
}

function usePublicationAssetUploads({
  publicationId,
  pendingUploads,
  uploadRole,
  onFilesSelected,
  onPendingUploadChange,
  onPendingUploadRemove,
  onDirectAssetAdded,
}: PublicationAssetUploadsOptions) {
  const uploadsInProgress = useRef(new Set<number>())

  const addFiles = (files: File[]) => {
    const currentKeys = new Set(pendingUploads.map(
      ({ file }) => `${file.name}:${file.size}:${file.lastModified}`,
    ))
    onFilesSelected(files.filter((file) => (
      !currentKeys.has(`${file.name}:${file.size}:${file.lastModified}`)
    )))
  }

  const submitUpload = async (draft: DirectAssetUploadDraft, role: string) => {
    if (uploadsInProgress.current.has(draft.key)) return
    // Keep the original role when checking an association whose response may have been lost.
    if (draft.asset) role = draft.role
    const trimmedRole = role.trim()
    if (!trimmedRole || trimmedRole.length > 50) {
      onPendingUploadChange(draft.key, {
        role: trimmedRole,
        error: 'Asset Role is required and must be 50 characters or fewer.',
      })
      return
    }

    uploadsInProgress.current.add(draft.key)
    onPendingUploadChange(draft.key, { role: trimmedRole, error: '', isUploading: true })
    let asset: Asset | null = draft.asset
    const written = new Set<ResourceName>()
    let stage = asset ? 'Checking the existing association' : 'Uploading the file'
    try {
      let existingRelation = null
      if (asset) {
        const relations = await getPublicationAssets()
        existingRelation = relations.find((relation) => (
          relation.asset.id === asset?.id
          && relation.publication.id === publicationId
          && relation.role === trimmedRole
        )) ?? null
      }
      if (!asset) {
        const uploaded = await uploadAssets([draft.file])
        if (uploaded.length > 0) written.add('assets')
        asset = uploaded[0] ?? null
        if (!asset) throw new Error('The upload returned no asset.')
        onPendingUploadChange(draft.key, { asset })
      }

      stage = 'Associating the uploaded file'
      const created = existingRelation ?? await createPublicationAsset(asset.id, publicationId, trimmedRole) as {
        id: number
        role: string
        publication: { id: number }
        asset: { id: number }
      }
      written.add('publicationAssets')
      onDirectAssetAdded({ ...created, asset })
      onPendingUploadRemove(draft.key)
    } catch (uploadError) {
      onPendingUploadChange(draft.key, {
        role: trimmedRole,
        asset,
        error: `${stage} failed: ${getErrorMessage(uploadError, 'Could not complete this operation.')}`,
        isUploading: false,
      })
    } finally {
      uploadsInProgress.current.delete(draft.key)
      if (written.size > 0) invalidate(...written)
    }
  }

  const uploadQueuedFiles = async () => {
    const queued = pendingUploads.filter((draft) => !draft.error && !draft.isUploading)
    if (!uploadRole.trim()) {
      queued.forEach((draft) => onPendingUploadChange(draft.key, {
        error: 'Choose an Asset Role before uploading.',
      }))
      return
    }
    await Promise.all(queued.map((draft) => submitUpload(draft, uploadRole)))
  }

  return { addFiles, submitUpload, uploadQueuedFiles }
}

export default usePublicationAssetUploads
