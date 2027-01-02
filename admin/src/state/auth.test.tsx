import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../services/api-error'
import Login from '../pages/Login'
import { AuthProvider } from './auth'
import { useAuth } from './use-auth'

const authService = vi.hoisted(() => ({
  getAuthConfig: vi.fn(),
  getAuthSession: vi.fn(),
  logoutRequest: vi.fn(),
  startGoogleLogin: vi.fn(),
}))

vi.mock('../services/auth.service', () => authService)

function Probe() {
  const auth = useAuth()
  return (
    <div>
      <span data-testid="status">{auth.status}</span>
      {auth.status === 'authenticated' && (
        <span data-testid="email">{auth.session.email}</span>
      )}
      <button onClick={() => void auth.logout()}>logout</button>
    </div>
  )
}

function renderAuth() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

describe('Admin authentication state', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does not request a session when authentication is disabled', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: false })
    renderAuth()

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('disabled'))
    expect(authService.getAuthSession).not.toHaveBeenCalled()
  })

  it('restores a valid session when authentication is enabled', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: true })
    authService.getAuthSession.mockResolvedValue({
      authenticated: true,
      email: 'admin@example.com',
    })
    renderAuth()

    await waitFor(() =>
      expect(screen.getByTestId('email').textContent).toBe('admin@example.com'),
    )
  })

  it('shows unauthenticated state for an invalid session', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: true })
    authService.getAuthSession.mockRejectedValue(
      new ApiError('Invalid or expired session', 401),
    )
    renderAuth()

    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('unauthenticated'),
    )
  })

  it('switches to login after a later API 401', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: true })
    authService.getAuthSession.mockResolvedValue({
      authenticated: true,
      email: 'admin@example.com',
    })
    authService.logoutRequest.mockResolvedValue(undefined)
    renderAuth()

    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('authenticated'),
    )
    act(() => window.dispatchEvent(new Event('publicator:unauthorized')))
    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('unauthenticated'),
    )
  })

  it('ends the session on logout', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: true })
    authService.getAuthSession.mockResolvedValue({
      authenticated: true,
      email: 'admin@example.com',
    })
    authService.logoutRequest.mockResolvedValue(undefined)
    renderAuth()

    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('authenticated'),
    )
    fireEvent.click(screen.getByRole('button', { name: 'logout' }))
    await waitFor(() =>
      expect(screen.getByTestId('status').textContent).toBe('unauthenticated'),
    )
    expect(authService.logoutRequest).toHaveBeenCalledOnce()
  })

  it('starts Google login with the current destination', async () => {
    render(
      <MemoryRouter initialEntries={['/publications/12/edit?tab=assets']}>
        <Login />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Enter with Google' }))

    expect(authService.startGoogleLogin).toHaveBeenCalledWith(
      '/publications/12/edit?tab=assets',
    )
  })

  it('uses the default destination after an auth error at /login', async () => {
    render(
      <MemoryRouter initialEntries={['/login?authError=account_not_allowed']}>
        <Login />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Enter with Google' }))

    expect(authService.startGoogleLogin).toHaveBeenCalledWith('/publications')
  })

})
