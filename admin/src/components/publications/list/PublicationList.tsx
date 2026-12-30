import { useState } from 'react'
import { useNavigate } from 'react-router'
import {
  Alert,
  Autocomplete,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
} from '@mui/material'
import TuneIcon from '@mui/icons-material/Tune'
import PushPinIcon from '@mui/icons-material/PushPin'
import SearchIcon from '@mui/icons-material/Search'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { getErrorMessage } from '../../../services/api-error'
import { deletePublicationRequest } from '../../../services/publications.service'
import usePublicationsData from '../../../hooks/usePublicationsData'
import usePublicationStatus from '../../../hooks/usePublicationStatus'
import { invalidateDeleted } from '../../../state/resource-invalidation'
import EmptyState from '../../data-display/EmptyState'
import {
  buildPublicationRows,
  filterPublicationRows,
  type PublicationListFilters,
  type PublicationListRow,
} from './publication-list-utils'
import { createPublicationListColumns } from './publication-list-columns'
import PublicationMultiFilter from './PublicationMultiFilter'
import './publications.css'

type FilterOption = { id: string; label: string }
type FilterKey = keyof PublicationListFilters

const initialFilters: PublicationListFilters = {
  visibility: [],
  contexts: [],
  types: [],
  clients: [],
  tags: [],
}

const visibilityOptions: FilterOption[] = [
  { id: 'visible', label: 'Visible' },
  { id: 'hidden', label: 'Hidden' },
]

const rowsPerPageOptions = [12, 24, 48]

function PublicationList() {
  const navigate = useNavigate()
  const { data, isLoading, isRefreshingPublications, error, retry } = usePublicationsData()
  const [filters, setFilters] = useState(initialFilters)
  const [showFilters, setShowFilters] = useState(false)
  const [search, setSearch] = useState('')
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([])
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(12)
  const [pendingDelete, setPendingDelete] = useState<PublicationListRow | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const publicationStatus = usePublicationStatus(isRefreshingPublications, setSuccessMessage)

  const rows = data ? buildPublicationRows(data) : []
  const filterOptions = data ? {
    contexts: data.contexts.map(({ id, name }) => ({ id: String(id), label: name })),
    types: data.types.map(({ id, name }) => ({ id: String(id), label: name })),
    clients: data.clients.map(({ id, name }) => ({ id: String(id), label: name })),
    tags: data.tags.map(({ id, name }) => ({ id: String(id), label: name })),
  } : { contexts: [], types: [], clients: [], tags: [] }
  const activeFilterCount = Object.values(filters).filter((value) => value.length > 0).length
  const filteredRows = filterPublicationRows(rows, search, filters)

  const availableRowsPerPageOptions = rowsPerPageOptions.filter((size) => size <= filteredRows.length)
  if (availableRowsPerPageOptions.length === 0) {
    availableRowsPerPageOptions.push(rowsPerPageOptions[0])
  }
  const currentRowsPerPage = availableRowsPerPageOptions.includes(rowsPerPage)
    ? rowsPerPage
    : availableRowsPerPageOptions[availableRowsPerPageOptions.length - 1]
  if (rowsPerPage !== currentRowsPerPage) {
    setRowsPerPage(currentRowsPerPage)
  }

  const lastPage = Math.max(0, Math.ceil(filteredRows.length / currentRowsPerPage) - 1)
  // Persist the adjustments so later increases do not restore invalidated values.
  if (page > lastPage) {
    setPage(lastPage)
  }
  const currentPage = Math.min(page, lastPage)

  const updateFilter = (key: FilterKey, value: string[]) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(0)
  }

  const columns = createPublicationListColumns({
    navigate,
    isStatusUpdateDisabled: (row) => publicationStatus.updating.has(row.id) || isRefreshingPublications,
    onTogglePublicationStatus: publicationStatus.toggle,
    onDelete: (row) => {
      setDeleteError('')
      setPendingDelete(row)
    },
  })
  const visibleColumns = columns.filter((column) => !hiddenColumns.includes(column.id))
  const columnOptions = columns.map(({ id, label }) => ({ id, label }))
  const pageRows = filteredRows.slice(
    currentPage * currentRowsPerPage,
    currentPage * currentRowsPerPage + currentRowsPerPage,
  )

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setIsDeleting(true)
    setDeleteError('')
    try {
      await deletePublicationRequest(pendingDelete.id)
      setSuccessMessage(`Publication "${pendingDelete.meta.title}" deleted.`)
      setPendingDelete(null)
      invalidateDeleted('publications')
    } catch (deleteFailure) {
      setDeleteError(getErrorMessage(deleteFailure, 'Could not delete publication.'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section className="publication-list-view" aria-label="Publications list">
      {publicationStatus.error && (
        <Alert className="publication-list-message" onClose={publicationStatus.clearError} severity="error">
          {publicationStatus.error}
        </Alert>
      )}
      {successMessage && (
        <Alert className="publication-list-message" onClose={() => setSuccessMessage('')} severity="success">
          {successMessage}
        </Alert>
      )}
      {error ? (
        <Alert
          action={<Button color="inherit" onClick={retry} size="small">Retry</Button>}
          className="publication-list-message"
          severity="error"
        >
          {error}
        </Alert>
      ) : isLoading ? (
        <div className="publication-list-loading"><CircularProgress size={28} /><span>Loading publications</span></div>
      ) : data && data.publications.length === 0 ? (
        <EmptyState
          icon={<PushPinIcon />}
          title="No publications yet"
          description="There are no publications to show."
        />
      ) : (
        <>
          <div className="publication-list-toolbar">
            <TextField
              className="publication-search"
              label="Search title or slug"
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(0)
              }}
              size="small"
              value={search}
              slotProps={{
                input: {
                  startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment>,
                },
              }}
            />
            <Button
              aria-expanded={showFilters}
              onClick={() => setShowFilters((isVisible) => !isVisible)}
              size="small"
              startIcon={<TuneIcon />}
              variant={showFilters ? 'contained' : 'outlined'}
            >
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </Button>
            <Autocomplete
              className="publication-column-picker"
              disableCloseOnSelect
              getOptionLabel={(option) => option.label}
              isOptionEqualToValue={(option, selected) => option.id === selected.id}
              multiple
              onChange={(_event, selected) => setHiddenColumns(selected.map((option) => option.id))}
              options={columnOptions}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={(
                    <span className="publication-column-picker-label">
                      <VisibilityOffIcon aria-hidden="true" fontSize="inherit" />
                      Columns
                    </span>
                  )}
                  placeholder={hiddenColumns.length === 0 ? 'Select' : ''}
                />
              )}
              renderOption={(props, option) => <li {...props} key={option.id}>{option.label}</li>}
              size="small"
              value={columnOptions.filter((option) => hiddenColumns.includes(option.id))}
            />
          </div>
          {showFilters && (
            <div className="publication-list-filters">
              <Autocomplete
                className="publication-filter"
                getOptionLabel={(option) => option.label}
                isOptionEqualToValue={(option, selected) => option.id === selected.id}
                onChange={(_event, selected) => updateFilter('visibility', selected ? [selected.id] : [])}
                options={visibilityOptions}
                renderInput={(params) => (
                  <TextField {...params} label="Visibility" placeholder={filters.visibility.length === 0 ? 'Select' : ''} />
                )}
                renderOption={(props, option) => <li {...props} key={option.id}>{option.label}</li>}
                size="small"
                value={visibilityOptions.find((option) => filters.visibility.includes(option.id)) ?? null}
              />
              <PublicationMultiFilter
                label="Context"
                onChange={(value) => updateFilter('contexts', value)}
                options={filterOptions.contexts}
                value={filters.contexts}
              />
              <PublicationMultiFilter
                label="Type"
                onChange={(value) => updateFilter('types', value)}
                options={filterOptions.types}
                value={filters.types}
              />
              <PublicationMultiFilter
                label="Client"
                onChange={(value) => updateFilter('clients', value)}
                options={filterOptions.clients}
                value={filters.clients}
              />
              <PublicationMultiFilter
                label="Tags"
                onChange={(value) => updateFilter('tags', value)}
                options={filterOptions.tags}
                value={filters.tags}
              />
            </div>
          )}
          {filteredRows.length === 0 ? (
            <EmptyState
              icon={<SearchIcon />}
              title="No publications found"
              description="Try changing the search or filters."
            />
          ) : (
            <div className="publication-table-wrap">
              <TableContainer>
                <Table className="publication-table" size="small">
                  <TableHead>
                    <TableRow>
                      {visibleColumns.map((column) => (
                        <TableCell className={column.className} key={column.id}>{column.label}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pageRows.map((row) => (
                      <TableRow key={row.id} hover>
                        {visibleColumns.map((column) => (
                          <TableCell className={column.className} key={column.id}>
                            {column.render(row)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={filteredRows.length}
                onPageChange={(_event, nextPage) => setPage(nextPage)}
                onRowsPerPageChange={(event) => {
                  setRowsPerPage(Number(event.target.value))
                  setPage(0)
                }}
                page={currentPage}
                rowsPerPage={currentRowsPerPage}
                rowsPerPageOptions={availableRowsPerPageOptions}
              />
            </div>
          )}
        </>
      )}
      <Dialog
        aria-labelledby="delete-publication-title"
        onClose={() => !isDeleting && setPendingDelete(null)}
        open={pendingDelete !== null}
      >
        <DialogTitle id="delete-publication-title">Delete publication?</DialogTitle>
        <DialogContent>
          {deleteError && <Alert className="publication-list-message" severity="error">{deleteError}</Alert>}
          <DialogContentText>
            Are you sure you want to delete &quot;{pendingDelete?.meta.title}&quot;? This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button disabled={isDeleting} onClick={() => setPendingDelete(null)}>Cancel</Button>
          <Button color="error" disabled={isDeleting} onClick={confirmDelete} variant="contained">
            {isDeleting ? 'Deleting' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  )
}

export default PublicationList
