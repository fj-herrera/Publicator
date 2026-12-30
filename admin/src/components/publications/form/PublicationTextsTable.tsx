import {
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  Tooltip,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import type { PublicationTextFormat, PublicationTextRecord } from '../../../entities/publication-text'

type PublicationTextsTableProps = {
  visibleTexts: PublicationTextRecord[]
  count: number
  page: number
  rowsPerPage: number
  onPageChange: (page: number) => void
  onRowsPerPageChange: (rowsPerPage: number) => void
  onEdit: (association: PublicationTextRecord) => void
  onRemove: (association: PublicationTextRecord) => void
}

function formatLabel(format: PublicationTextFormat) {
  return format === 'PLAIN' ? 'Plain Text' : 'MD'
}

function PublicationTextsTable({
  visibleTexts,
  count,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  onEdit,
  onRemove,
}: PublicationTextsTableProps) {
  return (
    <div className="publication-texts-table-wrap">
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell className="publication-text-type-column">Text type</TableCell>
            <TableCell className="publication-text-format-column">Format</TableCell>
            <TableCell>Content</TableCell>
            <TableCell className="publication-text-actions-column">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {visibleTexts.map((association) => (
            <TableRow key={association.id}>
              <TableCell>{association.type}</TableCell>
              <TableCell>{association.text ? formatLabel(association.text.format) : 'Unavailable'}</TableCell>
              <TableCell>
                <span className="publication-text-content" title={association.text?.text ?? ''}>
                  {association.text?.text ?? ''}
                </span>
              </TableCell>
              <TableCell>
                <span className="data-grid-actions">
                  <Tooltip title="Edit text">
                    <IconButton
                      aria-label={`Edit ${association.type} text`}
                      disabled={!association.text}
                      onClick={() => onEdit(association)}
                    >
                      <EditIcon aria-hidden="true" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Remove this text from the publication">
                    <IconButton
                      aria-label={`Remove ${association.type} text`}
                      onClick={() => onRemove(association)}
                    >
                      <DeleteIcon aria-hidden="true" />
                    </IconButton>
                  </Tooltip>
                </span>
              </TableCell>
            </TableRow>
          ))}
          {count === 0 && (
            <TableRow>
              <TableCell className="publication-texts-empty" colSpan={4}>No texts associated.</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <TablePagination
        component="div"
        count={count}
        onPageChange={(_event, nextPage) => onPageChange(nextPage)}
        onRowsPerPageChange={(event) => onRowsPerPageChange(Number(event.target.value))}
        page={page}
        rowsPerPage={rowsPerPage}
        rowsPerPageOptions={[10, 20, 50]}
      />
    </div>
  )
}

export default PublicationTextsTable
