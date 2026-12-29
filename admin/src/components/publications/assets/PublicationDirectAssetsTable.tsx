import { IconButton, Table, TableBody, TableCell, TableHead, TableRow, Tooltip } from '@mui/material'
import AudioFileOutlinedIcon from '@mui/icons-material/AudioFileOutlined'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined'
import VideoFileOutlinedIcon from '@mui/icons-material/VideoFileOutlined'
import type { DirectPublicationAssetDraft } from '../../../entities/publication-form'
import {
  formatFileSize,
  getAssetName,
  getFileFormat,
  getPreviewUrl,
  isPreviewableImage,
} from '../../assets/asset-utils'
import PublicationAssetRoleCell from './PublicationAssetRoleCell'
import '../publication-form.css'

type PublicationDirectAssetsTableProps = {
  relations: DirectPublicationAssetDraft[]
  roles: string[]
  errors: Record<number, string>
  failedPreviews: Set<number>
  onPreviewError: (assetId: number) => void
  onEdit: (relation: DirectPublicationAssetDraft) => void
  onRemove: (relation: DirectPublicationAssetDraft) => void
  onRoleSaved: (relationId: number, role: string) => void
  onWorkingChange: (working: boolean) => void
}

function formatUploadDate(value?: string | null) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function getPreviewIcon(type: string) {
  if (type === 'Video') return <VideoFileOutlinedIcon aria-hidden="true" />
  if (type === 'Audio') return <AudioFileOutlinedIcon aria-hidden="true" />
  if (type === 'Document') return <PictureAsPdfOutlinedIcon aria-hidden="true" />
  return <InsertDriveFileOutlinedIcon aria-hidden="true" />
}

function PublicationDirectAssetsTable({
  relations,
  roles,
  errors,
  failedPreviews,
  onPreviewError,
  onEdit,
  onRemove,
  onRoleSaved,
  onWorkingChange,
}: PublicationDirectAssetsTableProps) {
  return (
    <div className="publication-assets-table-wrap">
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell className="publication-assets-preview-column">Preview</TableCell>
            <TableCell className="publication-assets-info-column">Main Info</TableCell>
            <TableCell className="publication-assets-role-column">Asset Role</TableCell>
            <TableCell className="publication-assets-actions-column">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {relations.map((relation) => {
            const asset = relation.asset
            const previewUrl = getPreviewUrl(asset.url)
            const isImage = isPreviewableImage(asset.url) && !failedPreviews.has(asset.id)
            return (
              <TableRow key={relation.id}>
                <TableCell className="publication-assets-preview-column">
                  <a
                    aria-label={`Open ${getAssetName(asset)}`}
                    className="publication-assets-preview-link"
                    href={previewUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {isImage ? (
                      <img
                        alt=""
                        onError={() => onPreviewError(asset.id)}
                        src={previewUrl}
                      />
                    ) : getPreviewIcon(asset.type)}
                  </a>
                </TableCell>
                <TableCell className="publication-assets-info-column">
                  <div className="publication-assets-main-info">
                    <strong>{asset.id} | {asset.type} | {getFileFormat(asset.url)} | {getAssetName(asset)}</strong>
                    <a href={previewUrl} rel="noreferrer" target="_blank">{asset.url}</a>
                    <span>
                      {asset.mimeType || 'MIME type unavailable'}
                      {' | '}
                      {asset.dimensions
                        ? `${asset.dimensions.width} × ${asset.dimensions.height} | `
                        : ''}
                      {asset.sizeBytes !== undefined && asset.sizeBytes !== null
                        ? formatFileSize(asset.sizeBytes)
                        : 'Size unavailable'}
                      {asset.uploadedAt ? ` | ${formatUploadDate(asset.uploadedAt)}` : ''}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="publication-assets-role-column">
                  <PublicationAssetRoleCell
                    key={`${relation.id}-${relation.role}`}
                    onSaved={(role) => onRoleSaved(relation.id, role)}
                    onWorkingChange={onWorkingChange}
                    relation={relation}
                    roles={roles}
                  />
                </TableCell>
                <TableCell className="publication-assets-actions-column">
                  <span className="data-grid-actions">
                    <Tooltip title="Edit asset">
                      <IconButton aria-label={`Edit ${getAssetName(asset)}`} onClick={() => onEdit(relation)}>
                        <EditIcon aria-hidden="true" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Remove association from publication">
                      <IconButton
                        aria-label={`Remove ${getAssetName(asset)} from publication`}
                        onClick={() => onRemove(relation)}
                      >
                        <DeleteIcon aria-hidden="true" />
                      </IconButton>
                    </Tooltip>
                    {errors[relation.id] && (
                      <span className="publication-assets-error" role="alert">{errors[relation.id]}</span>
                    )}
                  </span>
                </TableCell>
              </TableRow>
            )
          })}
          {relations.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="publication-assets-empty">No direct assets.</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}

export default PublicationDirectAssetsTable
