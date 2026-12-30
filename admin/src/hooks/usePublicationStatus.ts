import { useRef, useState } from 'react'
import type { PublicationListRow } from '../components/publications/list/publication-list-utils'
import { getErrorMessage } from '../services/api-error'
import { updatePublicationStatusRequest } from '../services/publications.service'
import { invalidate } from '../state/resource-invalidation'

function usePublicationStatus(isRefreshing: boolean, onSuccess: (message: string) => void) {
  const [error, setError] = useState('')
  const [updating, setUpdating] = useState<Set<number>>(() => new Set())
  const locks = useRef(new Set<number>())

  const toggle = async (row: PublicationListRow) => {
    if (locks.current.has(row.id) || isRefreshing) return
    if (row.meta.status !== 'draft' && row.meta.status !== 'published') return
    const status = row.meta.status === 'draft' ? 'published' : 'draft'
    locks.current.add(row.id)
    setUpdating((current) => new Set(current).add(row.id))
    setError('')
    onSuccess('')
    try {
      await updatePublicationStatusRequest(row.meta.id, status)
      onSuccess(`Publication "${row.meta.title}" ${status === 'published' ? 'published' : 'unpublished'}.`)
      invalidate('publications')
    } catch (failure) {
      setError(getErrorMessage(failure, 'Could not update publication status.'))
    } finally {
      locks.current.delete(row.id)
      setUpdating((current) => {
        const next = new Set(current)
        next.delete(row.id)
        return next
      })
    }
  }

  return { error, clearError: () => setError(''), updating, toggle }
}

export default usePublicationStatus
