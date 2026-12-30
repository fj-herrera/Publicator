import { useState } from 'react'
import {
  createAssetCollection,
  createPublicationAsset,
  uploadAssets,
} from '../../services/assets.service'
import { getErrorMessage } from '../../services/api-error'
import { invalidate, type ResourceName } from '../../state/resource-invalidation'

export type AssociationKind = 'none' | 'publication' | 'collection'

type AssetUploadSubmitOptions = {
  files: File[]
  associationKind: AssociationKind
  associationId: string
  role: string
  onFilesClear: () => void
  onError: (message: string) => void
  onCancel: () => void
}

function useAssetUploadSubmit({
  files,
  associationKind,
  associationId,
  role,
  onFilesClear,
  onError,
  onCancel,
}: AssetUploadSubmitOptions) {
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submit = async () => {
    onError('')

    if (files.length === 0) {
      onError('Select at least one file to upload.')
      return
    }

    if (associationKind !== 'none' && (!associationId || !role.trim())) {
      onError('Choose an association and a role, or select no association.')
      return
    }

    setIsSubmitting(true)

    try {
      const uploadedAssets = await uploadAssets(files)
      const written = new Set<ResourceName>(['assets'])

      if (associationKind !== 'none' && associationId) {
        const associationResults = await Promise.allSettled(uploadedAssets.map((asset) => (
          associationKind === 'publication'
            ? createPublicationAsset(asset.id, Number(associationId), role.trim())
            : createAssetCollection(asset.id, Number(associationId), role.trim())
        )))
        const hasAssociationErrors = associationResults.some((result) => result.status === 'rejected')
        if (associationResults.some((result) => result.status === 'fulfilled')) {
          written.add(associationKind === 'publication' ? 'publicationAssets' : 'collectionAssets')
        }

        invalidate(...written)
        onFilesClear()

        if (hasAssociationErrors) {
          onError('Assets were uploaded, but one or more associations failed. The assets remain in the global gallery.')
          return
        }
      } else {
        invalidate(...written)
      }

      onCancel()
    } catch (submitError) {
      onError(getErrorMessage(submitError, 'Could not upload assets.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return { isSubmitting, submit }
}

export default useAssetUploadSubmit
