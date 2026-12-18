import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import LobbyPage, { type LobbyPageProps } from './LobbyPage'
import * as api from '../lib/api'

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api')
  return {
    ...actual,
    createClub: vi.fn(),
    joinClub: vi.fn(),
    getMemberClubs: vi.fn(),
  }
})

function renderLobbyPage(props: LobbyPageProps) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <LobbyPage {...props} />
    </QueryClientProvider>,
  )
}

describe('LobbyPage', () => {
  const dummyMember = {
    memberId: 'mem-12345',
    email: 'visitor@example.com',
    displayName: 'Test Visitor',
    token: 'valid-test-token',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.getMemberClubs).mockResolvedValue([])
    vi.mocked(api.joinClub).mockResolvedValue({
      id: 'c-1',
      name: 'Leuven Coding Society',
      description: 'Campus developers',
      role: 'Club Member',
    })
  })

  it('renders lobby heading, welcome with displayName, and initials avatar', () => {
    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    expect(screen.getByRole('heading', { name: 'My clubs' })).toBeInTheDocument()
    expect(screen.getByText('Welcome back, Test Visitor!')).toBeInTheDocument()
    expect(screen.queryByText('mem-12345')).not.toBeInTheDocument()
    expect(screen.getAllByText('Test Visitor').length).toBeGreaterThan(0)
  })

  it('calls onLogout when clicking logout button', async () => {
    const handleLogout = vi.fn()
    const user = userEvent.setup()
    renderLobbyPage({ member: dummyMember, onLogout: handleLogout, initialClubs: [] })

    await user.click(screen.getByTestId('user-menu-btn'))
    await user.click(screen.getByTestId('header-logout-btn'))

    expect(handleLogout).toHaveBeenCalledTimes(1)
  })

  it('switches language when language toggle button is clicked', async () => {
    const user = userEvent.setup()
    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    await user.click(screen.getByTestId('user-menu-btn'))
    await user.click(screen.getByTestId('user-menu-language'))

    // Verify it switched (the menu now reads Dutch), then switch back for the other tests.
    expect(screen.getByTestId('user-menu-language')).toHaveTextContent('Taal')
    await user.click(screen.getByTestId('user-menu-language'))
    expect(screen.getByTestId('user-menu-language')).toHaveTextContent('Language')
  })

  it('renders empty state with clear calls to action when member has no clubs', () => {
    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    expect(screen.getByTestId('lobby-empty-state')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: "You haven't joined any clubs yet" })).toBeInTheDocument()
    expect(screen.getByText(/ClubConnect brings student life to your fingertips/)).toBeInTheDocument()

    // CTAs
    expect(screen.getByRole('button', { name: 'Explore Clubs' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Create New Club/i }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('button', { name: 'Join Club' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('e.g. 048291')).toBeInTheDocument()

    // 3 Steps
    expect(screen.getByText('1. Discover Communities')).toBeInTheDocument()
    expect(screen.getByText('2. Connect & Network')).toBeInTheDocument()
    expect(screen.getByText('3. Attend Events')).toBeInTheDocument()
  })

  it('opens and closes the explore clubs modal', async () => {
    const user = userEvent.setup()
    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    await user.click(screen.getByRole('button', { name: 'Explore Clubs' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Club Discovery' })).toBeInTheDocument()
    expect(screen.getByText(/Club discovery and directory browsing are arriving in Sprint 2/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  // INC-71: step 1 (name, type, address), then Next.
  async function fillStepOne(user: ReturnType<typeof userEvent.setup>, name: string) {
    await user.type(screen.getByLabelText(/Club Name/i), name)
    await user.click(screen.getByText('Sport'))
    await user.type(screen.getByLabelText(/^Address/), 'Sportkot, Leuven')
    await user.click(screen.getByRole('button', { name: 'Next' }))
  }

  it('opens create new club modal, validates input, and cancels cleanly', async () => {
    const user = userEvent.setup()
    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const createButtons = screen.getAllByRole('button', { name: /Create New Club/i })
    await user.click(createButtons[0])

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Create New Club' })).toBeInTheDocument()

    // INC-71: step 1 asks name, type and address, each with its own message.
    await user.click(screen.getByRole('button', { name: 'Next' }))
    const alerts = screen.getAllByRole('alert').map((a) => a.textContent)
    expect(alerts).toEqual(['Club name is required.', 'Choose the type of club.', 'Enter the address where the club meets.'])

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('successfully creates a club and closes modal', async () => {
    const user = userEvent.setup()
    vi.mocked(api.createClub).mockResolvedValue({
      id: 'c-100',
      name: 'Leuven Coding Society',
      description: 'Campus developers',
      role: 'Club Admin',
    })

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const createButtons = screen.getAllByRole('button', { name: /Create New Club/i })
    await user.click(createButtons[0])

    await fillStepOne(user, 'Leuven Coding Society')

    // Step 2: Back keeps what was filled in.
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText(/Club Name/i)).toHaveValue('Leuven Coding Society')
    await user.click(screen.getByRole('button', { name: 'Next' }))

    await user.type(screen.getByLabelText(/Description/i), 'Campus developers')
    await user.click(screen.getByTestId('club-colour-green'))
    const email = screen.getByLabelText(/Contact email/i)
    await user.clear(email)
    await user.type(email, 'abc')
    await user.click(screen.getByRole('button', { name: 'Create Club' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address')
    await user.clear(email)
    await user.type(email, 'board@coding.be')
    await user.click(screen.getByRole('button', { name: 'Create Club' }))

    await waitFor(() => {
      expect(api.createClub).toHaveBeenCalledWith(
        {
          name: 'Leuven Coding Society',
          description: 'Campus developers',
          type: 'sport',
          address: 'Sportkot, Leuven',
          colour: 'green',
          contactEmail: 'board@coding.be',
          website: undefined,
        },
        'valid-test-token',
      )
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  }, 15_000) // Types a whole two-step form; slow on a busy machine.

  it('displays API error alert when club creation fails', async () => {
    const user = userEvent.setup()
    vi.mocked(api.createClub).mockRejectedValue(
      new api.CreateClubApiException({ code: 'validation', message: 'Club name already exists' }),
    )

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const createButtons = screen.getAllByRole('button', { name: /Create New Club/i })
    await user.click(createButtons[0])

    await fillStepOne(user, 'Existing Club')
    await user.click(screen.getByRole('button', { name: 'Create Club' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Club name already exists')
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('calls onSessionExpired when API returns 401 unauthorized', async () => {
    const user = userEvent.setup()
    const handleSessionExpired = vi.fn()
    vi.mocked(api.createClub).mockRejectedValue(
      new api.CreateClubApiException({ code: 'unauthorized' }),
    )

    renderLobbyPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onSessionExpired: handleSessionExpired,
      initialClubs: [],
    })

    const createButtons = screen.getAllByRole('button', { name: /Create New Club/i })
    await user.click(createButtons[0])

    await fillStepOne(user, 'New Club')
    await user.click(screen.getByRole('button', { name: 'Create Club' }))

    await waitFor(() => {
      expect(handleSessionExpired).toHaveBeenCalledTimes(1)
    })
  })

  it('shows validation error when submitting empty invite code in empty lobby', async () => {
    const user = userEvent.setup()
    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    await user.click(screen.getByRole('button', { name: 'Join Club' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Invite code is required.')
  })

  it('shows validation error when entering fewer than 6 digits in empty lobby', async () => {
    const user = userEvent.setup()
    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const input = screen.getByPlaceholderText('e.g. 048291')
    await user.type(input, '123')
    await user.click(screen.getByRole('button', { name: 'Join Club' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Invite code must be exactly 6 digits.')
  })

  it('submits valid 6-digit invite code in empty lobby and displays success notice', async () => {
    const user = userEvent.setup()
    vi.mocked(api.joinClub).mockResolvedValue({
      id: 'c-1',
      name: 'Leuven Coding Society',
      description: 'Campus developers',
      role: 'Club Member',
    })

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const input = screen.getByPlaceholderText('e.g. 048291')
    await user.type(input, '048291')
    await user.click(screen.getByRole('button', { name: 'Join Club' }))

    await waitFor(() => {
      expect(api.joinClub).toHaveBeenCalledWith({ code: '048291' }, 'valid-test-token')
      expect(screen.getByRole('status')).toHaveTextContent(
        'Successfully joined Leuven Coding Society as a Club Member!',
      )
    })
  })

  it('displays not found error when invite code does not exist', async () => {
    const user = userEvent.setup()
    vi.mocked(api.joinClub).mockRejectedValue(
      new api.JoinClubApiException({ code: 'notFound', message: 'Invalid or unknown invite code.' }),
    )

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const input = screen.getByPlaceholderText('e.g. 048291')
    await user.type(input, '999999')
    await user.click(screen.getByRole('button', { name: 'Join Club' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid or unknown invite code.')
    })
  })

  it('displays already member error when joining a club twice', async () => {
    const user = userEvent.setup()
    vi.mocked(api.joinClub).mockRejectedValue(
      new api.JoinClubApiException({ code: 'alreadyMember', message: 'You are already a member of this club.' }),
    )

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const input = screen.getByPlaceholderText('e.g. 048291')
    await user.type(input, '123456')
    await user.click(screen.getByRole('button', { name: 'Join Club' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('You are already a member of this club.')
    })
  })

  it('displays rate limit error when submitting too many times', async () => {
    const user = userEvent.setup()
    vi.mocked(api.joinClub).mockRejectedValue(
      new api.JoinClubApiException({ code: 'rateLimited' }),
    )

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: [] })

    const input = screen.getByPlaceholderText('e.g. 048291')
    await user.type(input, '123456')
    await user.click(screen.getByRole('button', { name: 'Join Club' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Too many join attempts. Please wait a minute before trying again.',
      )
    })
  })

  it('renders active clubs grid when member is already part of clubs and opens Join Club modal', async () => {
    const user = userEvent.setup()
    const dummyClubs = [
      {
        id: 'club-1',
        name: 'Robotics Association',
        description: 'Building autonomous rovers and drones.',
        role: 'Club Admin',
        inviteCode: '048291',
      },
      {
        id: 'club-2',
        name: 'Debate Society',
        description: 'Weekly British Parliamentary debates.',
        role: 'Club Member',
      },
    ]

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: dummyClubs })

    expect(screen.getAllByText('Robotics Association')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Debate Society')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Club Admin')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Club Member')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Invite Code: 048291')[0]).toBeInTheDocument()

    // Header buttons
    const joinButton = screen.getByRole('button', { name: 'Join Club' })
    await user.click(joinButton)

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Join a Club' })).toBeInTheDocument()

    // Submit valid code in modal
    const modalInput = within(dialog).getByLabelText(/Invite Code/i)
    await user.type(modalInput, '654321')
    await user.click(within(dialog).getByRole('button', { name: 'Join Club' }))

    await waitFor(() => {
      expect(api.joinClub).toHaveBeenCalledWith({ code: '654321' }, 'valid-test-token')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('copies invite code to clipboard when Club Admin clicks copy button', async () => {
    const user = userEvent.setup()
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    })

    const dummyClubs = [
      {
        id: 'club-1',
        name: 'Robotics Association',
        role: 'Club Admin',
        inviteCode: '048291',
      },
    ]

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: dummyClubs })

    const copyBtn = screen.getAllByRole('button', { name: 'Copy code' })[0]
    await user.click(copyBtn)

    expect(writeTextMock).toHaveBeenCalledWith('048291')
    await waitFor(() => {
      expect(screen.getAllByText('Copied!')[0]).toBeInTheDocument()
    })
  })

  it('shows the active club once, on its card, without a banner or a switcher in the top bar (INC-65)', () => {
    const multiClubs = [
      { id: 'club-alpha', name: 'Club Alpha', description: 'First club description', role: 'Club Admin', inviteCode: '111111' },
      { id: 'club-beta', name: 'Club Beta', description: 'Second club description', role: 'Club Member' },
    ]

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: multiClubs })

    expect(screen.queryByTestId('active-club-workspace')).toBeNull()
    expect(screen.queryByRole('button', { name: /Switch club/i })).toBeNull()
    expect(screen.getAllByText('Club Alpha')).toHaveLength(1)
    const activeCard = screen.getByTestId('club-card-club-alpha')
    expect(activeCard).toHaveAttribute('aria-current', 'true')
    expect(within(activeCard).getAllByText('Last opened')).toHaveLength(1)
    expect(screen.queryByText('Active Club Workspace')).toBeNull()
    expect(screen.getAllByText('Invite Code: 111111')).toHaveLength(1)
  })

  it('switches active club when clicking switch to workspace button in club card', async () => {
    const user = userEvent.setup()
    const multiClubs = [
      {
        id: 'club-1',
        name: 'Club 1',
        description: 'Desc 1',
        role: 'Club Admin',
      },
      {
        id: 'club-2',
        name: 'Club 2',
        description: 'Desc 2',
        role: 'Club Member',
      },
    ]

    renderLobbyPage({ member: dummyMember, onLogout: vi.fn(), initialClubs: multiClubs })

    // Card 2 has "Switch to workspace →" button
    const switchBtn = screen.getByRole('button', { name: /Switch to workspace/i })
    await user.click(switchBtn)

    // Now Club 2 is active (marked on its card)
    expect(screen.getByTestId('club-card-club-2')).toHaveAttribute('aria-current', 'true')
    expect(screen.getByTestId('club-card-club-1')).not.toHaveAttribute('aria-current')
  })

  it('club cards: avatar, full name, role and description; the card opens with Enter (INC-69)', async () => {
    const user = userEvent.setup()
    const handleEnterDashboard = vi.fn()
    const longName = 'Leuven Association for Autonomous Underwater Robotics and Marine Research'
    renderLobbyPage({
      member: dummyMember,
      onLogout: vi.fn(),
      initialClubs: [{ id: 'club-1', name: longName, description: 'Desc 1', role: 'Club Member' }],
      onEnterDashboard: handleEnterDashboard,
    })

    const card = screen.getByTestId('club-card-club-1')
    expect(within(card).getByTestId('club-avatar-club-1')).toHaveTextContent('LA')
    const open = within(card).getByRole('button', { name: `Open ${longName}` })
    expect(open).toHaveTextContent(longName)
    expect(open.className).not.toContain('truncate')
    expect(within(card).getByText('Club Member')).toBeInTheDocument()
    expect(within(card).getByText('Desc 1')).toBeInTheDocument()
    expect(within(card).queryByText(/Enter Dashboard/)).toBeNull()

    open.focus()
    await user.keyboard('{Enter}')
    expect(handleEnterDashboard).toHaveBeenCalledWith('club-1')
  })

  it('renders the open-club buttons and triggers onEnterDashboard when clicked', async () => {
    const user = userEvent.setup()
    const handleEnterDashboard = vi.fn()
    const multiClubs = [
      {
        id: 'club-1',
        name: 'Club 1',
        description: 'Desc 1',
        role: 'Club Admin',
      },
      {
        id: 'club-2',
        name: 'Club 2',
        description: 'Desc 2',
        role: 'Club Member',
      },
    ]

    renderLobbyPage({
      member: dummyMember,
      onLogout: vi.fn(),
      initialClubs: multiClubs,
      onEnterDashboard: handleEnterDashboard,
    })

    // Verify Enter Dashboard buttons exist
    const enterClub1Btn = screen.getByTestId('enter-dashboard-club-1')
    const enterClub2Btn = screen.getByTestId('enter-dashboard-club-2')

    expect(enterClub1Btn).toBeInTheDocument()
    expect(enterClub2Btn).toBeInTheDocument()

    // Click Enter Dashboard on club-2
    await user.click(enterClub2Btn)
    expect(handleEnterDashboard).toHaveBeenCalledWith('club-2')
  })
})
