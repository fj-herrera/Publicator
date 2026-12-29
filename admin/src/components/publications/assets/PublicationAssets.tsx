import { useRef, useState } from 'react'
import { Alert, Button } from '@mui/material'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import type { Asset } from '../../../entities/asset'
import type {
  AssetsValues,
  DirectAssetUploadDraft,
  DirectPublicationAssetDraft,
} from '../../../entities/publication-form'
import type { Collection } from '../../../entities/collection'
import { deleteCollectionRequest } from '../../../services/collections.service'
import { deletePublicationAssetRequest } from '../../../services/publication-form.service'
import {
  createPublicationAsset,
  getPublicationAssets,
  uploadAssets,
} from '../../../services/assets.service'
import { getErrorMessage } from '../../../services/api-error'
import { invalidate, type ResourceName } from '../../../state/resource-invalidation'
import PublicationAssetUploadQueue from './PublicationAssetUploadQueue'
import PublicationCollectionDeleteDialog from './PublicationCollectionDeleteDialog'
import PublicationCollectionsList from './PublicationCollectionsList'
import PublicationDirectAssetsTable from './PublicationDirectAssetsTable'
import PublicationDirectAssetEditDialog from './PublicationDirectAssetEditDialog'
import '../publication-form.css'

type PublicationAssetsProps = {
  publicationId: number
  values: AssetsValues
  collections: Collection[]
  publicationRoles: string[]
  onCreateCollection: () => void
  onEditCollection: (collectionId: number) => void
  onContinue: () => void
  onValuesChange: (changes: Partial<AssetsValues>) => void
  onFilesSelected: (files: File[]) => void
  onPendingUploadChange: (key: number, changes: Partial<DirectAssetUploadDraft>) => void
  onPendingUploadRemove: (key: number) => void
  onDirectAssetAdded: (relation: DirectPublicationAssetDraft) => void
  onDirectAssetChange: (id: number, changes: Partial<DirectPublicationAssetDraft>) => void
  onDirectAssetRemove: (id: number) => void
  onAssetOperationChange: (change: number) => void
  completionError?: string
}

type CreateCollectionOption = {
  id: 'create-collection'
  name: 'Create Collection'
}

const createCollectionOption: CreateCollectionOption = {
  id: 'create-collection',
  name: 'Create Collection',
}

function PublicationAssets({
  publicationId,
  values,
  collections,
  publicationRoles,
  onCreateCollection,
  onEditCollection,
  onContinue,
  onValuesChange,
  onFilesSelected,
  onPendingUploadChange,
  onPendingUploadRemove,
  onDirectAssetAdded,
  onDirectAssetChange,
  onDirectAssetRemove,
  onAssetOperationChange,
  completionError,
}: PublicationAssetsProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [tableError, setTableError] = useState<Record<number, string>>({})
  const [editingAsset, setEditingAsset] = useState<DirectPublicationAssetDraft | null>(null)
  const [failedPreviews, setFailedPreviews] = useState<Set<number>>(() => new Set())
  const [busyDirectOperations, setBusyDirectOperations] = useState(0)
  const [collectionPendingDelete, setCollectionPendingDelete] = useState<Collection | null>(null)
  const [isDeletingCollection, setIsDeletingCollection] = useState(false)
  const [collectionDeleteError, setCollectionDeleteError] = useState('')
  const [collectionDeleteSuccess, setCollectionDeleteSuccess] = useState('')
  const [deletedCollectionIds, setDeletedCollectionIds] = useState<Set<number>>(() => new Set())
  const uploadsInProgress = useRef(new Set<number>())

  const selectedCollections = values.collectionIds
    .map((id) => collections.find((collection) => collection.id === id))
    .filter((collection): collection is Collection => (
      collection !== undefined && !deletedCollectionIds.has(collection.id)
    ))
  const availableCollections = collections.filter(
    (collection) => !deletedCollectionIds.has(collection.id),
  )
  const isCollectionActionDisabled = busyDirectOperations > 0
    || values.pendingUploads.some((draft) => draft.isUploading)
  const roleOptions = [...new Set([
    ...publicationRoles,
    ...values.directAssets.map((relation) => relation.role),
  ])]

  const addFiles = (files: File[]) => {
    const currentKeys = new Set(values.pendingUploads.map(
      ({ file }) => `${file.name}:${file.size}:${file.lastModified}`,
    ))
    onFilesSelected(files.filter((file) => (
      !currentKeys.has(`${file.name}:${file.size}:${file.lastModified}`)
    )))
  }

  const confirmDeleteCollection = async () => {
    if (!collectionPendingDelete) return

    setIsDeletingCollection(true)
    setCollectionDeleteError('')
    try {
      await deleteCollectionRequest(collectionPendingDelete.id)
      invalidate('collections')
      setDeletedCollectionIds((current) => new Set(current).add(collectionPendingDelete.id))
      onValuesChange({
        collectionIds: values.collectionIds.filter((id) => id !== collectionPendingDelete.id),
      })
      setCollectionDeleteSuccess(`Collection "${collectionPendingDelete.name}" deleted successfully.`)
      setCollectionPendingDelete(null)
    } catch (deleteError) {
      setCollectionDeleteError(getErrorMessage(deleteError, 'Could not delete collection.'))
    } finally {
      setIsDeletingCollection(false)
    }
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
    const queued = values.pendingUploads.filter((draft) => !draft.error && !draft.isUploading)
    if (!values.uploadRole.trim()) {
      queued.forEach((draft) => onPendingUploadChange(draft.key, {
        error: 'Choose an Asset Role before uploading.',
      }))
      return
    }
    await Promise.all(queued.map((draft) => submitUpload(draft, values.uploadRole)))
  }

  const removeDirectAsset = async (relation: DirectPublicationAssetDraft) => {
    setTableError((current) => ({ ...current, [relation.id]: '' }))
    setBusyDirectOperations((count) => count + 1)
    onAssetOperationChange(1)
    try {
      await deletePublicationAssetRequest(relation.id)
      invalidate('publicationAssets')
      onDirectAssetRemove(relation.id)
    } catch (removeError) {
      setTableError((current) => ({
        ...current,
        [relation.id]: getErrorMessage(removeError, 'Could not remove asset from publication.'),
      }))
    } finally {
      setBusyDirectOperations((count) => count - 1)
      onAssetOperationChange(-1)
    }
  }

  return (
    <div className="publication-assets">
      {completionError && <Alert severity="error">{completionError}</Alert>}
      <PublicationCollectionsList
        selectedCollections={selectedCollections}
        options={[...availableCollections, createCollectionOption]}
        createDisabled={isCollectionActionDisabled}
        successMessage={collectionDeleteSuccess}
        onDismissSuccess={() => setCollectionDeleteSuccess('')}
        onSelectionChange={(next) => {
          const createCollectionSelected = next.some(
            (option) => option.id === createCollectionOption.id,
          )
          onValuesChange({
            collectionIds: next
              .filter((option): option is Collection => typeof option.id === 'number')
              .map(({ id }) => id),
          })
          if (createCollectionSelected && !isCollectionActionDisabled) onCreateCollection()
        }}
        onDelete={(collection) => {
          setCollectionDeleteError('')
          setCollectionPendingDelete(collection)
        }}
        onEdit={onEditCollection}
        deleteDialog={<PublicationCollectionDeleteDialog
          collectionName={collectionPendingDelete?.name ?? null}
          error={collectionDeleteError}
          isDeleting={isDeletingCollection}
          onClose={() => {
            if (!isDeletingCollection) setCollectionPendingDelete(null)
          }}
          onConfirm={() => void confirmDeleteCollection()}
          open={collectionPendingDelete !== null}
        />}
      />

      <section className="publication-assets-direct" aria-labelledby="publication-direct-assets-heading">
        <h3 id="publication-direct-assets-heading">Direct Assets</h3>
        <PublicationAssetUploadQueue
          isDragging={isDragging}
          onDraggingChange={setIsDragging}
          onFilesSelected={addFiles}
          onRemove={onPendingUploadRemove}
          onRetry={(draft) => void submitUpload(draft, values.uploadRole)}
          onRoleChange={(uploadRole) => onValuesChange({ uploadRole })}
          onUpload={() => void uploadQueuedFiles()}
          pendingUploads={values.pendingUploads}
          roleOptions={roleOptions}
          uploadDisabled={!values.pendingUploads.some((draft) => !draft.error && !draft.isUploading)}
          uploadRole={values.uploadRole}
        />

        <PublicationDirectAssetsTable
          relations={values.directAssets}
          roles={roleOptions}
          errors={tableError}
          failedPreviews={failedPreviews}
          onPreviewError={(id) => setFailedPreviews((current) => new Set(current).add(id))}
          onEdit={setEditingAsset}
          onRemove={(relation) => void removeDirectAsset(relation)}
          onRoleSaved={(id, role) => onDirectAssetChange(id, { role })}
          onWorkingChange={(working) => {
            setBusyDirectOperations((count) => count + (working ? 1 : -1))
            onAssetOperationChange(working ? 1 : -1)
          }}
        />
      </section>

      <div className="publication-form-section-actions">
        <Button endIcon={<ArrowDownwardIcon />} onClick={onContinue} variant="contained">
          Continue
        </Button>
      </div>

      {editingAsset && (
        <PublicationDirectAssetEditDialog
          onClose={() => setEditingAsset(null)}
          onSaved={(relation) => {
            setEditingAsset(relation)
            onDirectAssetChange(relation.id, relation)
          }}
          relation={editingAsset}
          roles={roleOptions}
        />
      )}
    </div>
  )
}

export default PublicationAssets
