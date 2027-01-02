import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AuthProvider } from './state/auth'
import { ApiError } from './services/api-error'

const authService = vi.hoisted(() => ({
  getAuthConfig: vi.fn(),
  getAuthSession: vi.fn(),
  logoutRequest: vi.fn(),
  startGoogleLogin: vi.fn(),
}))

vi.mock('./services/auth.service', () => authService)
vi.mock('./components/layout/Header', () => ({ default: () => <div>app-header</div> }))
vi.mock('./components/layout/Menu', () => ({ default: () => <div>app-menu</div> }))
vi.mock('./pages/Publications', () => ({ default: () => <div>publication-routes</div> }))
vi.mock('./pages/Gallery', () => ({ default: () => <div>gallery-route</div> }))
vi.mock('./pages/Clients', () => ({ default: () => <div>clients-route</div> }))
vi.mock('./pages/Skills', () => ({ default: () => <div>skills-route</div> }))
vi.mock('./pages/Settings', () => ({ default: () => <div>settings-route</div> }))

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('Admin route authentication', () => {
  beforeEach(() => vi.clearAllMocks())

  it('keeps the existing app available without requesting a session when disabled', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: false })
    renderApp('/gallery')

    await waitFor(() => expect(screen.getByText('app-header')).toBeTruthy())
    expect(screen.getByText('gallery-route')).toBeTruthy()
    expect(authService.getAuthSession).not.toHaveBeenCalled()
  })

  it('shows login instead of protected routes without a session', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: true })
    authService.getAuthSession.mockRejectedValue(
      new ApiError('Authentication required', 401),
    )
    renderApp('/publications/8/edit')

    expect(
      await screen.findByRole('button', { name: 'Enter with Google' }),
    ).toBeTruthy()
    expect(screen.queryByText('app-header')).toBeNull()
    expect(screen.queryByText('publication-routes')).toBeNull()
  })

  it('restores access to protected routes for a valid session', async () => {
    authService.getAuthConfig.mockResolvedValue({ enabled: true })
    authService.getAuthSession.mockResolvedValue({
      authenticated: true,
      email: 'admin@example.com',
    })
    renderApp('/publications')

    expect(await screen.findByText('publication-routes')).toBeTruthy()
    expect(screen.getByText('app-header')).toBeTruthy()
  })
})
