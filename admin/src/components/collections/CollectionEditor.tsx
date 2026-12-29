import { useRef, useState } from 'react'
import { Alert, Autocomplete, Button, TextField } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import { apiMessages } from '../../constants/api-messages'
import type { Asset, PublicationAssetTarget } from '../../entities/asset'
import type {
  CollectionAsset,
  CollectionAssetDraft,
  CollectionRow,
} from '../../entities/collection'
import { getErrorMessage } from '../../services/api-error'
import {
  saveCollectionAssetDrafts,
  updateCollectionRequest,
} from '../../services/collections.service'
import { invalidate, type ResourceName } from '../../state/resource-invalidation'
import CollectionTypeField from './CollectionTypeField'
import CollectionAssetList from './CollectionAssetList'
import CollectionAssetPicker from './CollectionAssetPicker'
import './collections.css'

type CollectionEditorProps = {
  collection: CollectionRow
  inventory: Asset[]
  publications: PublicationAssetTarget[]
  roles: string[]
  typeOptions: string[]
  // The collection comes from shared data that is reloading after a write.
  isRefreshing: boolean
  // The shared data could not be loaded, so it may not match the server.
  isStale: boolean
  onSaved: () => void
  onClose: () => void
}

function toDrafts(items: CollectionAsset[]): CollectionAssetDraft[] {
  return items.map((item, index) => ({
    key: index,
    id: item.id,
    asset: item.asset,
    role: item.role,
    isRemoved: false,
  }))
}

function CollectionEditor({
  collection,
  inventory,
  publications,
  roles,
  typeOptions,
  isRefreshing,
  isStale,
  onSaved,
  onClose,
}: CollectionEditorProps) {
  const nextKey = useRef(collection.assets.length)
  const [name, setName] = useState(collection.name)
  const [type, setType] = useState(collection.type)
  const [publication, setPublication] = useState(
    () => publications.find((item) => item.id === collection.publication.id) ?? null,
  )
  const [drafts, setDrafts] = useState(() => toDrafts(collection.assets))
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  const activeDrafts = drafts.filter((draft) => !draft.isRemoved)
  const availableAssets = inventory.filter(
    (asset) => !activeDrafts.some((draft) => draft.asset.id === asset.id),
  )

  const changeDraft = (key: number, changes: Partial<CollectionAssetDraft>) => {
    setDrafts((current) => current.map((draft) => (
      draft.key === key ? { ...draft, ...changes, error: undefined } : draft
    )))
  }

  const removeDraft = (key: number) => setDrafts((current) => current
    .filter((draft) => draft.id !== null || draft.key !== key)
    .map((draft) => (draft.key === key ? { ...draft, isRemoved: true, error: undefined } : draft)))

  const moveDraft = (key: number, direction: -1 | 1) => setDrafts((current) => {
    const index = current.findIndex((draft) => draft.key === key)
    let target = index + direction

    while (target >= 0 && target < current.length && current[target].isRemoved) {
      target += direction
    }

    if (target < 0 || target >= current.length) {
      return current
    }

    const next = [...current]
    ;[next[index], next[target]] = [next[target], next[index]]
    return next
  })

  const addAssets = (selected: Asset[], role: string) => {
    setDrafts((current) => [
      ...current,
      ...selected.map((asset) => ({
        key: nextKey.current++,
        id: null,
        asset,
        role,
        isRemoved: false,
      })),
    ])
    setIsPickerOpen(false)
  }

  const handleSave = async () => {
    const trimmedName = name.trim()
    const trimmedType = type.trim()

    if (!trimmedName) {
      setError('Enter a collection name.')
      return
    }

    if (!trimmedType || trimmedType.length > 50) {
      setError('Enter a collection type of 1 to 50 characters.')
      return
    }

    if (!publication) {
      setError('Select the publication of the collection.')
      return
    }

    if (activeDrafts.some((draft) => !draft.role.trim() || draft.role.trim().length > 50)) {
      setError('Every asset needs a role of 1 to 50 characters.')
      return
    }

    setIsSaving(true)
    setError('')
    const written = new Set<ResourceName>()

    try {
      const changes: { name?: string; type?: string; publicationId?: number } = {}
      if (trimmedName !== collection.name) changes.name = trimmedName
      if (trimmedType !== collection.type) changes.type = trimmedType
      if (publication.id !== collection.publication.id) {
        changes.publicationId = publication.id
      }

      if (Object.keys(changes).length > 0) {
        await updateCollectionRequest(collection.id, changes)
        written.add('collections')
      }

      const result = await saveCollectionAssetDrafts(collection.id, drafts, collection.assets)
      if (result.hasChanges) written.add('collectionAssets')

      if (result.failures.size === 0 && !result.orderError) {
        onSaved()
        return
      }

      setDrafts(drafts.flatMap<CollectionAssetDraft>((draft) => {
        const failure = result.failures.get(draft.key)

        if (failure) {
          return [{ ...draft, error: failure }]
        }

        if (draft.isRemoved) {
          return []
        }

        return [{ ...draft, id: draft.id ?? result.createdIds.get(draft.key) ?? null, error: undefined }]
      }))

      const messages: string[] = []
      if (result.failures.size > 0) {
        messages.push('Some changes could not be saved. Review the marked rows and save again.')
      }
      if (result.orderError) {
        messages.push(`The assets were saved but the order was not: ${result.orderError}`)
      }
      setError(messages.join(' '))
    } catch (saveError) {
      setError(getErrorMessage(saveError, apiMessages.collections.updateFailed))
    } finally {
      if (written.size > 0) invalidate(...written)
      setIsSaving(false)
    }
  }

  return (
    <section
      aria-label={`Edit ${collection.name}`}
      className="collection-editor"
    >
      <header className="collection-editor-header">
        <div className="collection-editor-name">
          <TextField
            fullWidth
            label="Name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </div>
        <CollectionTypeField
          className="collection-editor-type"
          onChange={setType}
          options={typeOptions}
          value={type}
        />
        <Autocomplete
          className="collection-editor-publication"
          getOptionLabel={(option) => option.meta.title}
          isOptionEqualToValue={(option, selected) => option.id === selected.id}
          onChange={(_event, selected) => setPublication(selected)}
          options={publications}
          renderInput={(params) => <TextField {...params} label="Publication" required />}
          value={publication}
        />
        <div className="collection-form-actions">
          <Button
            disabled={isSaving || isRefreshing || isStale}
            onClick={() => void handleSave()}
            startIcon={<CheckIcon />}
            variant="contained"
          >
            {isSaving ? 'Saving...' : 'Save'}
          </Button>
          <Button
            disabled={isSaving}
            onClick={onClose}
            startIcon={<CloseIcon />}
            variant="outlined"
          >
            Cancel
          </Button>
        </div>
      </header>

      {error && <Alert className="collection-editor-alert" severity="error">{error}</Alert>}

      <div className="collection-editor-toolbar">
        <Button
          disabled={isStale}
          onClick={() => setIsPickerOpen((isOpen) => !isOpen)}
          startIcon={<AddIcon />}
          variant="outlined"
        >
          Add assets
        </Button>
      </div>

      {isPickerOpen && (
        <CollectionAssetPicker
          assets={availableAssets}
          hasGalleryAssets={inventory.length > 0}
          onAdd={addAssets}
          onClose={() => setIsPickerOpen(false)}
          roles={roles}
        />
      )}

      <CollectionAssetList
        drafts={drafts}
        onChangeDraft={changeDraft}
        onMoveDraft={moveDraft}
        onRemoveDraft={removeDraft}
        roles={roles}
      />
    </section>
  )
}

export default CollectionEditor
