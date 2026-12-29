import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'

type PublicationCollectionDeleteDialogProps = {
  open: boolean
  collectionName: string | null
  error: string
  isDeleting: boolean
  onClose: () => void
  onConfirm: () => void
}

function PublicationCollectionDeleteDialog({
  open,
  collectionName,
  error,
  isDeleting,
  onClose,
  onConfirm,
}: PublicationCollectionDeleteDialogProps) {
  return (
    <Dialog
      aria-labelledby="publication-delete-collection-title"
      onClose={onClose}
      open={open}
    >
      <DialogTitle id="publication-delete-collection-title">Delete collection?</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        <DialogContentText>
          {collectionName !== null
            ? `Delete "${collectionName}"? Its assets will stay in the gallery.`
            : ''}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button disabled={isDeleting} onClick={onClose}>
          Cancel
        </Button>
        <Button
          color="error"
          disabled={isDeleting}
          onClick={onConfirm}
          startIcon={<DeleteIcon />}
          variant="contained"
        >
          {isDeleting ? 'Deleting...' : 'Delete'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default PublicationCollectionDeleteDialog
