import { requestJson, requestVoid } from './api-request'

export type AuthConfig = { enabled: boolean }
export type AuthSession = { authenticated: true; email: string }

export function getAuthConfig(): Promise<AuthConfig> {
  return requestJson('/api/auth/config', 'Could not load authentication settings.')
}

export function getAuthSession(): Promise<AuthSession> {
  return requestJson('/api/auth/session', 'Could not load session.')
}

export function logoutRequest(): Promise<void> {
  return requestVoid('/api/auth/logout', 'Could not log out.', {
    method: 'POST',
  })
}

export function startGoogleLogin(returnTo: string): void {
  window.location.assign(
    `/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`,
  )
}
