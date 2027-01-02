import { getApiError } from './api-error'

export function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export async function requestJson<T>(path: string, fallback: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init })

  if (!response.ok) {
    const error = await getApiError(response, fallback)
    notifyUnauthorized(error)
    throw error
  }

  return await response.json() as T
}

export async function requestVoid(path: string, fallback: string, init: RequestInit): Promise<void> {
  const response = await fetch(path, { credentials: 'include', ...init })

  if (!response.ok) {
    const error = await getApiError(response, fallback)
    notifyUnauthorized(error)
    throw error
  }
}

function notifyUnauthorized(error: Error): void {
  if (error instanceof Error && 'status' in error && error.status === 401) {
    window.dispatchEvent(new Event('publicator:unauthorized'))
  }
}
