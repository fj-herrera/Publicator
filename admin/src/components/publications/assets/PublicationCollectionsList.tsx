import type { ReactNode } from 'react'
import { Alert, Autocomplete, Chip, IconButton, TextField, Tooltip } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import type { Collection } from '../../../entities/collection'
import '../publication-form.css'

type CollectionSelectOption = Collection | { id: 'create-collection'; name: 'Create Collection' }

type PublicationCollectionsListProps = {
  selectedCollections: Collection[]
  options: CollectionSelectOption[]
  createDisabled: boolean
  successMessage: string
  deleteDialog: ReactNode
  onDismissSuccess: () => void
  onSelectionChange: (selection: CollectionSelectOption[]) => void
  onDelete: (collection: Collection) => void
  onEdit: (collectionId: number) => void
}

function PublicationCollectionsList({
  selectedCollections,
  options,
  createDisabled,
  successMessage,
  deleteDialog,
  onDismissSuccess,
  onSelectionChange,
  onDelete,
  onEdit,
}: PublicationCollectionsListProps) {
  return (
    <section className="publication-assets-collections" aria-labelledby="publication-collections-heading">
      {successMessage && (
        <Alert onClose={onDismissSuccess} severity="success">
          {successMessage}
        </Alert>
      )}
      <div className="publication-assets-section-heading">
        <h3 id="publication-collections-heading">Collections</h3>
      </div>
      <Autocomplete
        filterSelectedOptions
        getOptionLabel={(option) => `${option.name} (#${option.id})`}
        isOptionEqualToValue={(option, value) => option.id === value.id}
        multiple
        getOptionDisabled={(option) => option.id === 'create-collection' && createDisabled}
        onChange={(_event, next) => onSelectionChange(next)}
        options={options}
        renderOption={(props, option) => (
          <li
            {...props}
            className={[
              props.className,
              option.id === 'create-collection' ? 'publication-create-collection-option' : '',
            ].filter(Boolean).join(' ')}
          >
            {option.id === 'create-collection' && <AddIcon aria-hidden="true" />}
            {option.name}
          </li>
        )}
        renderValue={(selected, getItemProps) => selected
          .filter((option): option is Collection => typeof option.id === 'number')
          .map((collection, index) => {
            const { key, ...itemProps } = getItemProps({ index })
            return (
              <span className="publication-collection-chip" key={key}>
                <Tooltip title={`Delete ${collection.name}`}>
                  <Chip
                    {...itemProps}
                    aria-label={`Delete collection ${collection.name}`}
                    deleteIcon={<DeleteIcon />}
                    label={collection.name}
                    onDelete={() => onDelete(collection)}
                  />
                </Tooltip>
                <Tooltip title={`Edit ${collection.name}`}>
                  <IconButton
                    aria-label={`Edit collection ${collection.name}`}
                    className="publication-collection-chip-edit"
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      onEdit(collection.id)
                    }}
                    onMouseDown={(event) => event.stopPropagation()}
                    size="small"
                  >
                    <EditIcon aria-hidden="true" />
                  </IconButton>
                </Tooltip>
              </span>
            )
          })}
        renderInput={(params) => <TextField {...params} label="Collections" />}
        value={selectedCollections}
      />
      {deleteDialog}
    </section>
  )
}

export default PublicationCollectionsList
