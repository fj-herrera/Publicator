import { useState } from 'react'
import { IconButton, Tooltip } from '@mui/material'
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined'
import type { DirectPublicationAssetDraft } from '../../../entities/publication-form'
import { updatePublicationAssetRole } from '../../../services/assets.service'
import { getErrorMessage } from '../../../services/api-error'
import { invalidate } from '../../../state/resource-invalidation'
import { getAssetName } from '../../assets/asset-utils'
import RoleCombobox from '../../assets/RoleCombobox'
import '../publication-form.css'

type RoleCellProps = {
  relation: DirectPublicationAssetDraft
  roles: string[]
  onSaved: (role: string) => void
  onWorkingChange: (working: boolean) => void
}

function PublicationAssetRoleCell({ relation, roles, onSaved, onWorkingChange }: RoleCellProps) {
  const [role, setRole] = useState(relation.role)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const isDirty = role.trim() !== relation.role

  const save = async () => {
    const nextRole = role.trim()
    if (!nextRole || nextRole.length > 50) {
      setError('Asset Role is required and must be 50 characters or fewer.')
      return
    }
    setIsSaving(true)
    setError('')
    onWorkingChange(true)
    try {
      await updatePublicationAssetRole(relation.id, nextRole)
      invalidate('publicationAssets')
      setRole(nextRole)
      onSaved(nextRole)
    } catch (saveError) {
      setError(getErrorMessage(saveError, 'Could not update Asset Role.'))
    } finally {
      setIsSaving(false)
      onWorkingChange(false)
    }
  }

  return (
    <div className="publication-assets-role-cell">
      <RoleCombobox
        id={`publication-assets-role-${relation.id}`}
        label={`Asset Role for ${getAssetName(relation.asset)}`}
        onChange={setRole}
        options={roles}
        portalOptions
        value={role}
      />
      {isDirty && (
        <Tooltip title="Save Asset Role">
          <span>
            <IconButton aria-label="Save Asset Role" disabled={isSaving} onClick={() => void save()} size="small">
              <SaveOutlinedIcon />
            </IconButton>
          </span>
        </Tooltip>
      )}
      {error && <span className="publication-assets-error" role="alert">{error}</span>}
    </div>
  )
}

export default PublicationAssetRoleCell
