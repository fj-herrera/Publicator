import { Accordion, AccordionDetails, AccordionSummary, Chip, LinearProgress } from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined'
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined'
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined'
import WorkIcon from '@mui/icons-material/Work'
import type { ReactNode } from 'react'
import {
  publicationFormSections,
  type PublicationFormData,
  type PublicationFormSectionId,
  type PublicationFormValues,
} from '../../../entities/publication-form'

type PublicationFormSectionsProps = {
  catalogs: Pick<PublicationFormData['catalogs'], 'types' | 'contexts' | 'clients'>
  values: PublicationFormValues
  openSection: PublicationFormSectionId
  sectionComplete: Record<PublicationFormSectionId, boolean>
  sectionContent: Record<PublicationFormSectionId, ReactNode>
  onSectionChange: (section: PublicationFormSectionId, isExpanded: boolean) => void
}

const sectionLabels: Record<PublicationFormSectionId, string> = {
  mainInfo: 'Main Info',
  assets: 'Assets',
  texts: 'Texts',
}

function PublicationFormSections({
  catalogs,
  values,
  openSection,
  sectionComplete,
  sectionContent,
  onSectionChange,
}: PublicationFormSectionsProps) {
  const mainInfo = values.mainInfo
  const mainInfoType = catalogs.types.find((item) => item.id === mainInfo.typeId)?.name
  const mainInfoContexts = mainInfo.contexts
    .map((item) => catalogs.contexts.find((context) => context.id === item.contextId)?.name)
    .filter((name): name is string => Boolean(name))
  const mainInfoClient = catalogs.clients.find((item) => item.id === mainInfo.clientId)?.name
  const completedSectionCount = Object.values(sectionComplete).filter(Boolean).length

  return (
    <>
      <div className="publication-form-progress" aria-label={`${completedSectionCount} of 3 sections complete`}>
        <span>{completedSectionCount}/3</span>
        <LinearProgress
          aria-label="Form completion"
          value={(completedSectionCount / publicationFormSections.length) * 100}
          variant="determinate"
        />
      </div>
      {publicationFormSections.map((section, index) => (
        <Accordion
          className="publication-form-section"
          disableGutters
          expanded={openSection === section}
          key={section}
          onChange={(_event, isExpanded) => onSectionChange(section, isExpanded)}
        >
          <AccordionSummary
            aria-controls={`publication-section-${section}`}
            expandIcon={<ExpandMoreIcon />}
            id={`publication-section-${section}-header`}
          >
            {sectionComplete[section] && (
              <CheckCircleIcon
                aria-label={`${sectionLabels[section]} complete`}
                className="publication-form-section-complete"
              />
            )}
            <span className="publication-form-section-number">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="publication-form-section-title">{sectionLabels[section]}</span>
            {section === 'mainInfo' && (
              <span className="publication-form-section-summary publication-main-info-summary">
                <span className="publication-main-info-title">
                  {mainInfo.title.trim() || 'New publication'}
                </span>
                <span className="publication-main-info-metadata">
                  {mainInfoType && (
                    <span><BookmarkBorderIcon aria-hidden="true" />{mainInfoType}</span>
                  )}
                  {mainInfoContexts.length > 0 && (
                    <span><BusinessOutlinedIcon aria-hidden="true" />{mainInfoContexts.join(', ')}</span>
                  )}
                  {mainInfoClient && (
                    <span><WorkIcon aria-hidden="true" />{mainInfoClient}</span>
                  )}
                  <Chip
                    className="publication-main-info-tag-count"
                    icon={<LocalOfferOutlinedIcon />}
                    label={mainInfo.tagIds.length}
                    size="small"
                  />
                </span>
              </span>
            )}
            {section === 'assets' && (
              <span className="publication-summary-counts publication-assets-summary">
                <span className="publication-summary-count-item">
                  <span>Collections</span>
                  <Chip
                    icon={<LayersOutlinedIcon />}
                    label={values.assets.collectionIds.length}
                    size="small"
                  />
                </span>
                <span className="publication-summary-count-item">
                  <span>Assets</span>
                  <Chip
                    icon={<ImageOutlinedIcon />}
                    label={values.assets.directAssets.length}
                    size="small"
                  />
                </span>
              </span>
            )}
            {section === 'texts' && (
              <span className="publication-text-counts">
                <span className="publication-summary-count-item">
                  <span>Plain Texts</span>
                  <Chip
                    icon={<LayersOutlinedIcon />}
                    label={values.texts.associations.filter((item) => item.text?.format === 'PLAIN').length}
                    size="small"
                  />
                </span>
                <span className="publication-summary-count-item">
                  <span>MD Texts</span>
                  <Chip
                    icon={<DescriptionOutlinedIcon />}
                    label={values.texts.associations.filter((item) => item.text?.format === 'MD').length}
                    size="small"
                  />
                </span>
              </span>
            )}
          </AccordionSummary>
          <AccordionDetails id={`publication-section-${section}`}>
            {sectionContent[section]}
          </AccordionDetails>
        </Accordion>
      ))}
    </>
  )
}

export default PublicationFormSections
