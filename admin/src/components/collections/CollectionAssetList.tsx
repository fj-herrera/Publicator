import { Chip, IconButton, Tooltip } from '@mui/material'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import DeleteIcon from '@mui/icons-material/Delete'
import FolderIcon from '@mui/icons-material/Folder'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import UndoIcon from '@mui/icons-material/Undo'
import type { CollectionAssetDraft } from '../../entities/collection'
import {
  formatFileSize,
  getAssetName,
  getPreviewUrl,
  isPreviewableImage,
} from '../assets/asset-utils'
import RoleCombobox from '../assets/RoleCombobox'
import DataGrid, { type DataGridColumn } from '../data-display/DataGrid'

type CollectionAssetListProps = {
  drafts: CollectionAssetDraft[]
  roles: string[]
  onChangeDraft: (key: number, changes: Partial<CollectionAssetDraft>) => void
  onMoveDraft: (key: number, direction: -1 | 1) => void
  onRemoveDraft: (key: number) => void
}

type DraftRow = {
  id: number
  draft: CollectionAssetDraft
  // Position among the assets that stay in the collection; null for removed ones.
  position: number | null
}

const uploadDateFormatter = new Intl.DateTimeFormat('es-ES')

function CollectionAssetList({
  drafts,
  roles,
  onChangeDraft,
  onMoveDraft,
  onRemoveDraft,
}: CollectionAssetListProps) {
  let activePosition = 0
  const rows: DraftRow[] = drafts.map((draft) => ({
    id: draft.key,
    draft,
    position: draft.isRemoved ? null : ++activePosition,
  }))
  const activeDrafts = drafts.filter((draft) => !draft.isRemoved)
  const firstActiveKey = activeDrafts[0]?.key
  const lastActiveKey = activeDrafts[activeDrafts.length - 1]?.key

  const columns: DataGridColumn<DraftRow>[] = [
    {
      header: 'Preview',
      className: 'collection-image-column',
      render: ({ draft }) => (
        <span className="collection-asset-preview">
          {draft.asset.type === 'Image' && isPreviewableImage(draft.asset.url)
            ? <img alt="" loading="lazy" src={getPreviewUrl(draft.asset.url)} />
            : <InsertDriveFileOutlinedIcon aria-hidden="true" />}
        </span>
      ),
    },
    {
      header: 'Main info',
      className: 'collection-info-column',
      render: ({ draft, position }) => (
        <div className={`collection-main-info${draft.isRemoved ? ' collection-row-removed' : ''}`}>
          <div className="collection-main-line">
            <span className="collection-position">{position ?? '–'}</span>
            <span className="collection-asset-type">
              <ImageOutlinedIcon aria-hidden="true" /> {draft.asset.type}
            </span>
            <span className="collection-asset-name">{getAssetName(draft.asset)}</span>
          </div>
          <Chip
            className="collection-slug"
            icon={<FolderIcon />}
            label={draft.asset.url}
            size="small"
          />
          {draft.asset.sizeBytes != null && (
            <div className="collection-client">{formatFileSize(draft.asset.sizeBytes)}</div>
          )}
          {draft.asset.dimensions && (
            <div className="collection-type">
              {draft.asset.dimensions.width} x {draft.asset.dimensions.height}
            </div>
          )}
          {draft.asset.uploadedAt && (
            <div className="collection-date">
              {uploadDateFormatter.format(new Date(draft.asset.uploadedAt))}
            </div>
          )}
          {draft.error && <p className="collection-form-error" role="alert">{draft.error}</p>}
        </div>
      ),
    },
    {
      header: 'Asset Role',
      className: 'collection-role-column',
      render: ({ draft }) => (
        <RoleCombobox
          disabled={draft.isRemoved}
          id={`collection-asset-role-${draft.key}`}
          label={`Role of ${getAssetName(draft.asset)}`}
          onChange={(role) => onChangeDraft(draft.key, { role })}
          options={roles}
          value={draft.role}
        />
      ),
    },
    {
      header: 'Actions',
      className: 'collection-actions-column',
      render: ({ draft, position }) => (
        <span className="data-grid-actions collection-actions">
          <Tooltip key={`up-${draft.key}-${position ?? 'removed'}`} title="Move up">
            <span>
              <IconButton
                aria-label={`Move ${getAssetName(draft.asset)} up`}
                disabled={draft.isRemoved || draft.key === firstActiveKey}
                onClick={() => onMoveDraft(draft.key, -1)}
              >
                <ArrowUpwardIcon aria-hidden="true" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip key={`down-${draft.key}-${position ?? 'removed'}`} title="Move down">
            <span>
              <IconButton
                aria-label={`Move ${getAssetName(draft.asset)} down`}
                disabled={draft.isRemoved || draft.key === lastActiveKey}
                onClick={() => onMoveDraft(draft.key, 1)}
              >
                <ArrowDownwardIcon aria-hidden="true" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={draft.isRemoved ? 'Keep in the collection' : 'Remove from the collection'}>
            <IconButton
              aria-label={`${draft.isRemoved ? 'Keep' : 'Remove'} ${getAssetName(draft.asset)}`}
              onClick={() => (draft.isRemoved
                ? onChangeDraft(draft.key, { isRemoved: false })
                : onRemoveDraft(draft.key))}
            >
              {draft.isRemoved
                ? <UndoIcon aria-hidden="true" />
                : <DeleteIcon aria-hidden="true" />}
            </IconButton>
          </Tooltip>
        </span>
      ),
    },
  ]

  return drafts.length === 0 ? (
    <p className="collection-editor-empty">This collection has no assets yet.</p>
  ) : (
    <div className="collection-list">
      <DataGrid columns={columns} rows={rows} />
    </div>
  )
}

export default CollectionAssetList
