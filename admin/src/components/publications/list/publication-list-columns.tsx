import type { ReactNode } from 'react'
import { IconButton, Tooltip } from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import PublicIcon from '@mui/icons-material/Public'
import PublicOffIcon from '@mui/icons-material/PublicOff'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import type { PublicationListRow } from './publication-list-utils'
import { getPreviewUrl, isPreviewableImage } from '../../assets/asset-utils'

export type PublicationColumn = {
  id: string
  label: string
  className: string
  render: (row: PublicationListRow) => ReactNode
}

type PublicationListColumnCallbacks = {
  navigate: (path: string) => void
  onDelete: (row: PublicationListRow) => void
  onTogglePublicationStatus: (row: PublicationListRow) => void
  isStatusUpdateDisabled: (row: PublicationListRow) => boolean
}

function getThumbnail(row: PublicationListRow) {
  const images = row.assets
    .filter(({ asset }) => asset.type === 'Image' && isPreviewableImage(asset.url))
  return images[0]?.asset.url
}

function getVisibility(row: PublicationListRow) {
  return row.publicationContexts.some((item) => item.visible) ? 'visible' : 'hidden'
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-GB', { dateStyle: 'short' }).format(date)
}

export function createPublicationListColumns({
  navigate,
  onDelete,
  onTogglePublicationStatus,
  isStatusUpdateDisabled,
}: PublicationListColumnCallbacks): PublicationColumn[] {
  return [
    {
      id: 'image',
      label: 'Image',
      className: 'publication-image-column',
      render: (row) => {
        const thumbnail = getThumbnail(row)
        return thumbnail ? (
          <img
            className="publication-thumbnail"
            src={getPreviewUrl(thumbnail)}
            alt=""
            loading="lazy"
          />
        ) : <span className="publication-thumbnail-placeholder" aria-label="No image" />
      },
    },
    {
      id: 'mainInfo',
      label: 'Main info',
      className: 'publication-info-column',
      render: (row) => (
        <div className="publication-main-info">
          <div className="publication-meta-line">
            <span className="publication-id">{row.id}</span>
            <span className="publication-meta-separator" aria-hidden="true" />
            {row.publicationContexts.some((item) => item.featured)
              ? <StarIcon className="publication-featured" titleAccess="Featured" />
              : <StarBorderIcon className="publication-featured publication-featured-off" titleAccess="Not featured" />}
            <span className="publication-meta-separator" aria-hidden="true" />
            <span
              className={`publication-visibility publication-visibility-${getVisibility(row)}`}
              title={getVisibility(row)}
            >
              {getVisibility(row) === 'visible'
                ? <VisibilityIcon aria-hidden="true" />
                : <VisibilityOffIcon aria-hidden="true" />}
            </span>
            <span className="publication-meta-separator" aria-hidden="true" />
            <span className="publication-context-names">
              {row.publicationContexts.map((item) => item.context.name).join(', ') || 'No context'}
            </span>
          </div>
          <strong className="publication-title">{row.meta.title}</strong>
          <span className="publication-client">{row.meta.client?.name ?? 'No client'}</span>
          <span className="publication-type">{row.type.name}</span>
          <span className="publication-date">{formatDate(row.meta.date)}</span>
        </div>
      ),
    },
    {
      id: 'tags',
      label: 'Tags',
      className: 'publication-tags-column',
      render: (row) => (
        <div className="publication-chip-list">
          {row.tags.slice(0, 3).map((tag) => <span className="publication-tag-chip" key={tag.id}>{tag.name}</span>)}
          {row.tags.length > 3 && <span className="publication-more-chip">+{row.tags.length - 3}</span>}
          {row.tags.length === 0 && <span className="publication-muted">—</span>}
        </div>
      ),
    },
    {
      id: 'skills',
      label: 'Skills',
      className: 'publication-skills-column',
      render: (row) => (
        <div className="publication-chip-list">
          {row.skills.slice(0, 3).map((skill) => (
            <span className="publication-skill-chip" key={skill.id}>
              {skill.icon && <img src={skill.icon} alt="" loading="lazy" />}
              {skill.name}
            </span>
          ))}
          {row.skills.length > 3 && <span className="publication-more-chip">+{row.skills.length - 3}</span>}
          {row.skills.length === 0 && <span className="publication-muted">—</span>}
        </div>
      ),
    },
    {
      id: 'assets',
      label: 'Assets',
      className: 'publication-assets-column',
      render: (row) => (
        <div className="publication-asset-counts">
          {row.directAssetCount > 0 && (
            <span title="Publication assets"><ImageOutlinedIcon aria-hidden="true" />{row.directAssetCount} publication</span>
          )}
          {row.collectionCount > 0 && (
            <span title="Collections">{row.collectionCount} collections</span>
          )}
          {row.collectionAssetCount > 0 && (
            <span className="publication-asset-counts-nested" title="Collection item assets"><ImageOutlinedIcon aria-hidden="true" />{row.collectionAssetCount} item</span>
          )}
        </div>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      className: 'publication-actions-column',
      render: (row) => (
        <span className="data-grid-actions">
          {row.meta.status === 'draft' || row.meta.status === 'published' ? (
            <Tooltip title={`${row.meta.status === 'draft' ? 'Publish' : 'Unpublish'} ${row.meta.title}`}>
              <span>
                <IconButton
                  aria-label={`${row.meta.status === 'draft' ? 'Publish' : 'Unpublish'} ${row.meta.title}`}
                  disabled={isStatusUpdateDisabled(row)}
                  onClick={() => onTogglePublicationStatus(row)}
                >
                  {row.meta.status === 'draft'
                    ? <PublicOffIcon aria-hidden="true" />
                    : <PublicIcon aria-hidden="true" />}
                </IconButton>
              </span>
            </Tooltip>
          ) : (
            <span>Unknown status: {row.meta.status}</span>
          )}
          <Tooltip title={`Edit ${row.meta.title}`}>
            <IconButton
              aria-label={`Edit ${row.meta.title}`}
              onClick={() => navigate(`/publications/${row.id}/edit`)}
            >
              <EditIcon aria-hidden="true" />
            </IconButton>
          </Tooltip>
          <Tooltip title={`Delete ${row.meta.title}`}>
            <IconButton
              aria-label={`Delete ${row.meta.title}`}
              onClick={() => onDelete(row)}
            >
              <DeleteIcon aria-hidden="true" />
            </IconButton>
          </Tooltip>
        </span>
      ),
    },
  ]
}
