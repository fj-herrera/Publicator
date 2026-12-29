import { Button } from '@mui/material'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  publicationFormSections,
  type PublicationFormData,
  type PublicationFormSectionId,
} from '../../../entities/publication-form'
import usePublicationForm from '../../../hooks/usePublicationForm'
import usePublicationMainInfoSave from '../../../hooks/usePublicationMainInfoSave'
import PublicationFormSections from './PublicationFormSections'
import PublicationMainInfo from './PublicationMainInfo'
import PublicationAssets from '../assets/PublicationAssets'
import PublicationTexts from './PublicationTexts'
import PublicationSectionPlaceholder from './PublicationSectionPlaceholder'
import '../publication-form.css'
import type { PublicationFormSession } from '../../../services/publication-form-session'

type PublicationFormProps = {
  data: PublicationFormData
  resume?: PublicationFormSession | null
  onCancel: () => void
  onCreateCollection: (session: PublicationFormSession) => void
  onEditCollection: (session: PublicationFormSession, collectionId: number) => void
}

function PublicationForm({
  data,
  resume,
  onCancel,
  onCreateCollection,
  onEditCollection,
}: PublicationFormProps) {
  const form = usePublicationForm(
    resume?.values ?? data.initialValues,
    data.catalogs.lastContextPosition,
    resume?.openSection,
  )
  const {
    publicationId,
    metaId,
    isSaving: isSavingMainInfo,
    saveError: mainInfoSaveError,
    setSaveError: setMainInfoSaveError,
    getPublicationId,
    isSaveLocked,
    save: saveMainInfo,
  } = usePublicationMainInfoSave({
    initialPublicationId: resume?.publicationId ?? data.publicationId,
    initialMetaId: resume?.metaId ?? data.metaId,
    savedMainInfo: data.initialValues.mainInfo,
  })
  const [isFinalizing, setIsFinalizing] = useState(false)
  const sectionComplete = {
    mainInfo: form.isSectionComplete('mainInfo') && !mainInfoSaveError,
    assets: form.isSectionComplete('assets'),
    texts: form.isSectionComplete('texts'),
  }

  const persistMainInfo = async () => {
    if (isSaveLocked() || !form.validateTo('assets')) return false
    return saveMainInfo(form.values.mainInfo)
  }

  const finishForm = async () => {
    if (!form.validateAll()) return
    setIsFinalizing(true)
    try {
      if (!(await persistMainInfo())) {
        form.openSectionDirectly('mainInfo')
        return
      }
      if (getPublicationId() === null) {
        setMainInfoSaveError('The Publication could not be created.')
        form.openSectionDirectly('mainInfo')
        return
      }
      onCancel()
    } finally {
      setIsFinalizing(false)
    }
  }

  const requestSection = async (target: PublicationFormSectionId) => {
    const currentIndex = publicationFormSections.indexOf(form.openSection)
    const targetIndex = publicationFormSections.indexOf(target)

    if (targetIndex <= currentIndex) {
      form.openSectionDirectly(target)
      return
    }
    if (!form.validateTo(target)) return
    if (currentIndex === 0 && !(await persistMainInfo())) return
    form.openSectionDirectly(target)
  }

  const sectionContent: Record<PublicationFormSectionId, ReactNode> = {
    mainInfo: (
      <PublicationMainInfo
        catalogs={data.catalogs}
        errors={form.errors.mainInfo}
        onChange={form.updateMainInfo}
        onContextsChange={form.setContexts}
        onContinue={() => void requestSection('assets')}
        onSlugChange={form.setSlug}
        onTitleChange={form.setTitle}
        isSaving={isSavingMainInfo}
        saveError={mainInfoSaveError}
        values={form.values.mainInfo}
      />
    ),
    assets: publicationId === null ? (
      <PublicationSectionPlaceholder label="Save Main Info before adding Assets." />
    ) : (
      <PublicationAssets
        collections={data.catalogs.collections}
        completionError={Object.values(form.errors.assets).join(' ')}
        onAssetOperationChange={form.changePendingAssetOperations}
        onCreateCollection={() => {
          if (publicationId !== null && metaId !== null) {
            onCreateCollection({
              publicationId,
              metaId,
              values: form.values,
              openSection: 'assets',
            })
          }
        }}
        onEditCollection={(collectionId) => {
          if (publicationId !== null && metaId !== null) {
            onEditCollection({
              publicationId,
              metaId,
              values: form.values,
              openSection: 'assets',
            }, collectionId)
          }
        }}
        onContinue={() => void requestSection('texts')}
        onDirectAssetAdded={form.addDirectAsset}
        onDirectAssetChange={form.updateDirectAsset}
        onDirectAssetRemove={form.removeDirectAsset}
        onFilesSelected={form.addUploadFiles}
        onPendingUploadChange={form.updatePendingUpload}
        onPendingUploadRemove={form.removePendingUpload}
        onValuesChange={form.updateAssets}
        publicationId={publicationId}
        publicationRoles={data.catalogs.publicationRoles}
        values={form.values.assets}
      />
    ),
    texts: publicationId === null ? (
      <PublicationSectionPlaceholder label="Save Main Info before adding Texts." />
    ) : (
      <PublicationTexts
        completionError={Object.values(form.errors.texts).join(' ')}
        onValuesChange={form.updateTexts}
        publicationId={publicationId}
        values={form.values.texts}
      />
    ),
  }

  return (
    <div className="publication-form">
      <PublicationFormSections
        catalogs={data.catalogs}
        onSectionChange={(section, isExpanded) => {
          if (isExpanded && !isSavingMainInfo) void requestSection(section)
        }}
        openSection={form.openSection}
        sectionComplete={sectionComplete}
        sectionContent={sectionContent}
        values={form.values}
      />
      <div className="publication-form-actions">
        <Button
          disabled={isFinalizing || isSavingMainInfo}
          onClick={() => void finishForm()}
          startIcon={<CheckIcon />}
          variant="contained"
        >
          {isFinalizing ? 'Checking...' : 'Save'}
        </Button>
        <Button onClick={onCancel} startIcon={<CloseIcon />} variant="outlined">Cancel</Button>
      </div>
    </div>
  )
}

export default PublicationForm
