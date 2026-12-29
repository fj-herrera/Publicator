import { Button, IconButton, Tooltip } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined'
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined'
import type { DirectAssetUploadDraft } from '../../../entities/publication-form'
import { formatFileSize } from '../../assets/asset-utils'
import RoleCombobox from '../../assets/RoleCombobox'
import '../publication-form.css'

type PublicationAssetUploadQueueProps = {
  isDragging: boolean
  pendingUploads: DirectAssetUploadDraft[]
  roleOptions: string[]
  uploadDisabled: boolean
  uploadRole: string
  onDraggingChange: (isDragging: boolean) => void
  onFilesSelected: (files: File[]) => void
  onRemove: (key: number) => void
  onRetry: (draft: DirectAssetUploadDraft) => void
  onRoleChange: (role: string) => void
  onUpload: () => void
}

function PublicationAssetUploadQueue({
  isDragging,
  pendingUploads,
  roleOptions,
  uploadDisabled,
  uploadRole,
  onDraggingChange,
  onFilesSelected,
  onRemove,
  onRetry,
  onRoleChange,
  onUpload,
}: PublicationAssetUploadQueueProps) {
  return (
    <>
      <div
        className={`publication-assets-dropzone${isDragging ? ' publication-assets-dropzone-active' : ''}`}
        onDragEnter={(event) => {
          event.preventDefault()
          onDraggingChange(true)
        }}
        onDragLeave={(event) => {
          event.preventDefault()
          onDraggingChange(false)
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          onDraggingChange(false)
          onFilesSelected(Array.from(event.dataTransfer.files))
        }}
      >
        <label className="publication-assets-dropzone-label">
          <input
            accept=".svg,.png,.jpg,.jpeg,.webp,.gif,.mp3,.wav,.ogg,.mp4,.webm,.pdf"
            multiple
            onChange={(event) => {
              onFilesSelected(Array.from(event.currentTarget.files ?? []))
              event.currentTarget.value = ''
            }}
            type="file"
          />
          <CloudUploadOutlinedIcon aria-hidden="true" />
          <span>Open or drag and drop</span>
          <span>SVG, PNG, JPG, WebP, GIF, MP3, WAV, OGG, MP4, WebM, or PDF. Max 100 MB per file.</span>
        </label>
      </div>
      <div className="publication-assets-upload-role">
        <label htmlFor="publication-assets-upload-role">Asset Role *</label>
        <RoleCombobox
          id="publication-assets-upload-role"
          label="Asset Role"
          onChange={onRoleChange}
          options={roleOptions}
          value={uploadRole}
        />
        <Button
          disabled={uploadDisabled}
          onClick={onUpload}
          startIcon={<CloudUploadOutlinedIcon />}
          variant="contained"
        >
          Upload selected
        </Button>
      </div>

      {pendingUploads.length > 0 && (
        <ul className="publication-assets-upload-list" aria-label="Files queued for direct upload">
          {pendingUploads.map((draft) => (
            <li key={draft.key}>
              <InsertDriveFileOutlinedIcon aria-hidden="true" className="publication-assets-upload-icon" />
              <span className="publication-assets-upload-name" title={draft.file.name}>{draft.file.name}</span>
              <span className="publication-assets-upload-size">{formatFileSize(draft.file.size)}</span>
              {draft.asset && (
                <span className="publication-assets-upload-status">
                  Uploaded to the gallery (asset #{draft.asset.id}); association not confirmed.
                  Retry checks for an existing association without uploading again.
                </span>
              )}
              {draft.error && <span className="publication-assets-error publication-assets-upload-error" role="alert">{draft.error}</span>}
              <div className="publication-assets-upload-actions">
                {draft.error && (
                  <Button disabled={draft.isUploading} onClick={() => onRetry(draft)} size="small">
                    Retry
                  </Button>
                )}
                <Tooltip title="Remove file from this form">
                  <span>
                    <IconButton
                      aria-label={`Remove ${draft.file.name}`}
                      disabled={draft.isUploading}
                      onClick={() => onRemove(draft.key)}
                      size="small"
                    >
                      <CloseIcon />
                    </IconButton>
                  </span>
                </Tooltip>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default PublicationAssetUploadQueue
