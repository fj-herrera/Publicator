import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { ApiError, getErrorMessage } from '../services/api-error'
import {
  getAuthConfig,
  getAuthSession,
  logoutRequest,
} from '../services/auth.service'
import { AuthContext, type AuthContextValue, type AuthState } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    retry: () => undefined,
  })
  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const config = await getAuthConfig()
        if (!active) return
        if (!config.enabled) {
          setState({ status: 'disabled', retry })
          return
        }

        try {
          const session = await getAuthSession()
          if (active) setState({ status: 'authenticated', session, retry })
        } catch (error) {
          if (active && isUnauthorized(error)) {
            setState({ status: 'unauthenticated', retry })
          } else if (active) {
            setState({
              status: 'error',
              error: getErrorMessage(error, 'Could not restore session.'),
              retry,
            })
          }
        }
      } catch (error) {
        if (active) {
          setState({
            status: 'error',
            error: getErrorMessage(error, 'Could not load authentication settings.'),
            retry,
          })
        }
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [attempt, retry])

  useEffect(() => {
    const onUnauthorized = () => {
      setState((current) =>
        current.status === 'disabled' || current.status === 'loading'
          ? current
          : { status: 'unauthenticated', retry },
      )
    }
    window.addEventListener('publicator:unauthorized', onUnauthorized)
    return () =>
      window.removeEventListener('publicator:unauthorized', onUnauthorized)
  }, [retry])

  const logout = useCallback(async () => {
    await logoutRequest()
    setState({ status: 'unauthenticated', retry })
  }, [retry])

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, logout }),
    [logout, state],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}
