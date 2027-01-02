import { createContext } from 'react'
import type { AuthSession } from '../services/auth.service'

export type AuthState =
  | { status: 'loading'; retry: () => void }
  | { status: 'disabled'; retry: () => void }
  | { status: 'unauthenticated'; retry: () => void; error?: string }
  | { status: 'authenticated'; retry: () => void; session: AuthSession }
  | { status: 'error'; retry: () => void; error: string }

export type AuthContextValue = AuthState & {
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
