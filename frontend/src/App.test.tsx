import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, waitFor, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'

vi.mock('./lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/api')>()
  return {
    ...actual,
    loginMember: vi.fn(),
    registerMember: vi.fn(),
    checkEmailExists: vi.fn(),
    logoutMember: vi.fn(),
    getMemberClubs: vi.fn(),
    getClubDetails: vi.fn(),
  }
})

import { loginMember, checkEmailExists, logoutMember, getMemberClubs, getClubDetails } from './lib/api'
import { TOKEN_STORAGE_KEY } from './lib/jwt'

const mockedLogin = vi.mocked(loginMember)
const mockedCheckEmail = vi.mocked(checkEmailExists)
const mockedLogout = vi.mocked(logoutMember)
const mockedGetMemberClubs = vi.mocked(getMemberClubs)
const mockedGetClubDetails = vi.mocked(getClubDetails)

function renderApp(props?: { initialView?: 'landing' | 'register' | 'login' | 'lobby' | 'dashboard'; initialMember?: { memberId: string; email: string; token?: string } | null }) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App {...props} />
    </QueryClientProvider>,
  )
}

/** A token that is valid for an hour, so the app does not log out right away. */
function futureToken() {
  const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const payload = btoa(JSON.stringify({ exp, sub: 'm-1', email: 'ada@example.com' })).replace(/=/g, '')
  return `${header}.${payload}.sig`
}

describe('App navigation flows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset the URL without firing a hashchange event: a late event would steer the next test.
    window.history.replaceState(null, '', window.location.pathname)
    window.localStorage.clear()
    mockedGetMemberClubs.mockResolvedValue([{ id: 'club-1', name: 'Leuven Robotics Club', role: 'Club Admin' }])
    mockedGetClubDetails.mockResolvedValue({ id: 'club-1', name: 'Leuven Robotics Club', role: 'Club Admin' })
  })

  it('renders the landing page by default for visitors and navigates to login view (INC-49)', async () => {
    const user = userEvent.setup()
    renderApp()

    expect(screen.getByRole('heading', { level: 1, name: 'Run your club in one place.' })).toBeInTheDocument()

    const loginButton = screen.getByRole('button', { name: 'Log in' })
    await user.click(loginButton)

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#login')
  })

  it('opens the register view from the landing page with Get started (INC-49)', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByTestId('landing-get-started'))

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#register')
  })

  it('opens the footer pages from the landing page and shows them on a direct visit (INC-67)', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByRole('link', { name: 'Privacy' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#privacy')
    cleanup()

    window.history.replaceState(null, '', '#contact')
    renderApp()
    expect(screen.getByRole('heading', { level: 1, name: 'Contact' })).toBeInTheDocument()
  })

  it('opens Settings only for logged-in members; others see the login page (INC-54)', async () => {
    window.history.replaceState(null, '', '#settings')
    renderApp()
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument()
    cleanup()

    window.history.replaceState(null, '', '#settings')
    renderApp({ initialMember: { memberId: 'm-1', email: 'ada@example.com', token: 't' } })
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })

  it('opens Settings from the avatar menu in the lobby (INC-54)', async () => {
    const user = userEvent.setup()
    renderApp({ initialView: 'lobby', initialMember: { memberId: 'm-1', email: 'ada@example.com', token: futureToken() } })

    expect(await screen.findByRole('heading', { name: 'Club Lobby' })).toBeInTheDocument()
    await user.click(screen.getByTestId('user-menu-btn'))
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#settings')
  })

  it('navigates to login view when clicking inline Log in link on duplicate email', async () => {
    const user = userEvent.setup()
    mockedCheckEmail.mockResolvedValue(true)
    window.location.hash = '#register'
    renderApp()

    const emailInput = screen.getByLabelText('E-mail address')
    await user.type(emailInput, 'existing@example.com')
    await user.tab()

    expect(await screen.findByText('An account with this e-mail already exists.')).toBeInTheDocument()

    const loginButtons = screen.getAllByRole('button', { name: 'Log in' })
    expect(loginButtons.length).toBe(2)
    // Click the inline login button (the first one, inside email error)
    await user.click(loginButtons[0])

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#login')
  })

  it('navigates from login view back to register view', async () => {
    const user = userEvent.setup()
    renderApp({ initialView: 'login' })

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()

    const registerButton = screen.getByRole('button', { name: 'Create an account' })
    await user.click(registerButton)

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#register')
  })

  it('navigates to lobby on successful login and back to login on logout', async () => {
    const user = userEvent.setup()
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const exp = Math.floor(Date.now() / 1000) + 3600
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-999', email: 'visitor@example.com' })).replace(/=/g, '')
    const validFutureToken = `${header}.${payload}.sig`

    mockedLogin.mockResolvedValueOnce({
      memberId: 'mem-999',
      email: 'visitor@example.com',
      displayName: null,
      token: validFutureToken,
    })

    renderApp({ initialView: 'login' })

    await user.type(screen.getByLabelText('E-mail address'), 'visitor@example.com')
    await user.type(screen.getByLabelText('Password'), 'ValidPass123')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Club Lobby' })).toBeInTheDocument()
    })
    expect(screen.getByText('Welcome back, visitor@example.com!')).toBeInTheDocument()
    expect(window.location.hash).toBe('#lobby')
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBe(validFutureToken)

    // Log out lives in the avatar menu of the top bar (INC-64).
    await user.click(screen.getByTestId('user-menu-btn'))
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(mockedLogout).toHaveBeenCalledWith(validFutureToken)
    expect(window.location.hash).toBe('#login')
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('restores authenticated session from localStorage on mount', () => {
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const exp = Math.floor(Date.now() / 1000) + 3600
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-stored', email: 'persisted@example.com' })).replace(/=/g, '')
    const token = `${header}.${payload}.sig`

    window.localStorage.setItem(TOKEN_STORAGE_KEY, token)

    renderApp()

    expect(screen.getByRole('heading', { name: 'Club Lobby' })).toBeInTheDocument()
    expect(screen.getByText('Welcome back, persisted@example.com!')).toBeInTheDocument()
  })

  it('purges expired token from localStorage on mount and redirects to login with session expired notice', () => {
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const payload = btoa(JSON.stringify({ exp: 1000, sub: 'mem-stored', email: 'persisted@example.com' })).replace(/=/g, '')
    const token = `${header}.${payload}.sig`

    window.localStorage.setItem(TOKEN_STORAGE_KEY, token)

    renderApp()

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired. Please log in again.')
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('purges expired token on mount even if hash is #lobby and redirects to login', () => {
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const payload = btoa(JSON.stringify({ exp: 1000, sub: 'mem-stored', email: 'persisted@example.com' })).replace(/=/g, '')
    const token = `${header}.${payload}.sig`

    window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
    window.location.hash = '#lobby'

    renderApp()

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired. Please log in again.')
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
    expect(window.location.hash).toBe('#login')
  })

  it('safely logs out when clicking card body logout button', async () => {
    const user = userEvent.setup()
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const exp = Math.floor(Date.now() / 1000) + 3600
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-999', email: 'visitor@example.com' })).replace(/=/g, '')
    const validFutureToken = `${header}.${payload}.sig`

    renderApp({
      initialView: 'lobby',
      initialMember: {
        memberId: 'mem-999',
        email: 'visitor@example.com',
        token: validFutureToken,
      },
    })

    expect(screen.getByRole('heading', { name: 'Club Lobby' })).toBeInTheDocument()

    await user.click(screen.getByTestId('user-menu-btn'))
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(mockedLogout).toHaveBeenCalledWith(validFutureToken)
    expect(window.location.hash).toBe('#login')
  })

  it('redirects unauthenticated visitor to login when initialView is lobby without member', () => {
    renderApp({ initialView: 'lobby', initialMember: null })
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('responds to window hashchange events', async () => {
    renderApp()
    expect(screen.getByRole('heading', { level: 1, name: 'Run your club in one place.' })).toBeInTheDocument()

    act(() => {
      window.location.hash = '#login'
      fireEvent(window, new HashChangeEvent('hashchange'))
    })

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()

    act(() => {
      window.location.hash = '#register'
      fireEvent(window, new HashChangeEvent('hashchange'))
    })

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('automatically redirects to login with session expired notice when JWT token expires', () => {
    vi.useFakeTimers()
    const now = 1000000000 * 1000
    vi.setSystemTime(new Date(now))

    // Token expires in 10 seconds
    const exp = 1000000000 + 10
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-1' })).replace(/=/g, '')
    const token = `${header}.${payload}.sig`

    renderApp({
      initialView: 'lobby',
      initialMember: {
        memberId: 'mem-1',
        email: 'user@example.com',
        token,
      },
    })

    expect(screen.getByRole('heading', { name: 'Club Lobby' })).toBeInTheDocument()

    // Advance timers past expiration
    act(() => {
      vi.advanceTimersByTime(11000)
    })

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired. Please log in again.')
  })

  it('redirects to login immediately if token is already expired on mount', async () => {
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    // Expired in 2000
    const payload = btoa(JSON.stringify({ exp: 1000, sub: 'mem-1' })).replace(/=/g, '')
    const token = `${header}.${payload}.sig`

    renderApp({
      initialView: 'lobby',
      initialMember: {
        memberId: 'mem-1',
        email: 'user@example.com',
        token,
      },
    })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired. Please log in again.')
  })
  it('renders dashboard view when authenticated and navigating to #dashboard', async () => {
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const exp = Math.floor(Date.now() / 1000) + 3600
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-100', email: 'dashboard-user@example.com' })).replace(/=/g, '')
    const validToken = `${header}.${payload}.sig`

    window.location.hash = '#dashboard'
    renderApp({
      initialView: 'dashboard',
      initialMember: {
        memberId: 'mem-100',
        email: 'dashboard-user@example.com',
        token: validToken,
      },
    })

    expect(await screen.findByTestId('club-dashboard-page')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'My clubs' })).toBeInTheDocument()
  })

  it('navigates from dashboard back to lobby when clicking Back to Lobby', async () => {
    const user = userEvent.setup()
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const exp = Math.floor(Date.now() / 1000) + 3600
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-100', email: 'dashboard-user@example.com' })).replace(/=/g, '')
    const validToken = `${header}.${payload}.sig`

    renderApp({
      initialView: 'dashboard',
      initialMember: {
        memberId: 'mem-100',
        email: 'dashboard-user@example.com',
        token: validToken,
      },
    })

    const backBtn = await screen.findByTestId('back-to-lobby-btn')
    await user.click(backBtn)

    expect(await screen.findByRole('heading', { name: 'Club Lobby' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#lobby')
  })

  it('navigates to login view if an unauthenticated user enters #dashboard', async () => {
    window.location.hash = '#dashboard'
    renderApp({
      initialMember: null,
    })

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })
  it('activates specific club when navigating to #dashboard/:clubId', async () => {
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const exp = Math.floor(Date.now() / 1000) + 3600
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-100', email: 'dashboard-user@example.com' })).replace(/=/g, '')
    const validToken = `${header}.${payload}.sig`

    window.location.hash = '#dashboard/club-1'
    renderApp({
      initialView: 'dashboard',
      initialMember: {
        memberId: 'mem-100',
        email: 'dashboard-user@example.com',
        token: validToken,
      },
    })

    expect(await screen.findByTestId('club-dashboard-page')).toBeInTheDocument()
  })
  it('displays access denied when navigating to non-member club #dashboard/:clubId', async () => {
    const header = btoa(JSON.stringify({ alg: 'HS256' })).replace(/=/g, '')
    const exp = Math.floor(Date.now() / 1000) + 3600
    const payload = btoa(JSON.stringify({ exp, sub: 'mem-100', email: 'dashboard-user@example.com' })).replace(/=/g, '')
    const validToken = `${header}.${payload}.sig`

    window.location.hash = '#dashboard/unknown-club'
    renderApp({
      initialView: 'dashboard',
      initialMember: {
        memberId: 'mem-100',
        email: 'dashboard-user@example.com',
        token: validToken,
      },
    })

    expect(await screen.findByTestId('dashboard-access-denied')).toBeInTheDocument()
  })
})