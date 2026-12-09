import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import DashboardPage, { type DashboardPageProps } from './DashboardPage'
import * as api from '../lib/api'

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api')
  return {
    ...actual,
    getMemberClubs: vi.fn(),
    getClubDetails: vi.fn(),
    getClubMembers: vi.fn(),
    getClubEvents: vi.fn(),
    getClubTasks: vi.fn(),
    createClubTask: vi.fn(),
    assignClubTask: vi.fn(),
  }
})

function renderDashboardPage(props: DashboardPageProps) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <DashboardPage {...props} />
    </QueryClientProvider>,
  )
}

describe('DashboardPage', () => {
  const dummyMember = {
    memberId: 'mem-100',
    email: 'admin@example.com',
    token: 'valid-test-token',
  }

  const dummyClubAdmin: api.ClubDto = {
    id: 'club-alpha',
    name: 'Leuven Robotics Club',
    description: 'Hardware, drones, and autonomous systems.',
    role: 'Club Admin',
    inviteCode: '048291',
  }

  const dummyClubMember: api.ClubDto = {
    id: 'club-beta',
    name: 'Leuven Chess Guild',
    description: 'Weekly tournaments and blitz.',
    role: 'Club Member',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    window.location.hash = ''
    vi.mocked(api.getMemberClubs).mockResolvedValue([dummyClubAdmin, dummyClubMember])
    vi.mocked(api.getClubDetails).mockResolvedValue(dummyClubAdmin)
  })

  it('renders club overview and module placeholders for Club Admin', async () => {
    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin, dummyClubMember],
      initialActiveClubId: 'club-alpha',
    })

    expect(await screen.findByTestId('dashboard-club-name')).toHaveTextContent('Leuven Robotics Club')
    expect(screen.getByTestId('dashboard-role-badge')).toHaveTextContent(/Club Admin|Clubbeheerder/i)
    expect(screen.getByTestId('dashboard-club-description')).toHaveTextContent('Hardware, drones, and autonomous systems.')

    // Invite code section is visible for Club Admin
    expect(screen.getByTestId('dashboard-invite-code-section')).toBeInTheDocument()
    expect(screen.getByText(/048291/)).toBeInTheDocument()

    // INC-63: the sidebar is the navigation; the module cards are gone from the overview.
    expect(screen.getByTestId('sidebar-nav-overview')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('sidebar-nav-members')).toBeInTheDocument()
    expect(screen.queryByText(/Calendar & Events|Kalender & Evenementen/i)).not.toBeInTheDocument()
  })

  it('copies invite code when clicking copy button', async () => {
    const user = userEvent.setup()
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    })

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    const copyBtn = await screen.findByTestId('dashboard-copy-invite-code')
    await user.click(copyBtn)

    expect(writeTextMock).toHaveBeenCalledWith('048291')
    await waitFor(() => {
      expect(screen.getByText(/Copied!|Gekopieerd!/i)).toBeInTheDocument()
    })
  })

  it('does not display invite code section for Club Member', async () => {
    vi.mocked(api.getClubDetails).mockResolvedValue(dummyClubMember)

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubMember],
      initialActiveClubId: 'club-beta',
    })

    expect(await screen.findByTestId('dashboard-club-name')).toHaveTextContent('Leuven Chess Guild')
    expect(screen.getByTestId('dashboard-role-badge')).toHaveTextContent(/Club Member|Clublid/i)
    expect(screen.queryByTestId('dashboard-invite-code-section')).not.toBeInTheDocument()
  })

  it('calls onNavigateToLobby when clicking Back to Lobby button', async () => {
    const user = userEvent.setup()
    const handleNavigate = vi.fn()

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: handleNavigate,
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    const backBtn = await screen.findByTestId('back-to-lobby-btn')
    await user.click(backBtn)

    expect(handleNavigate).toHaveBeenCalledTimes(1)
  })

  it('calls onLogout when clicking Log out button', async () => {
    const user = userEvent.setup()
    const handleLogout = vi.fn()

    renderDashboardPage({
      member: dummyMember,
      onLogout: handleLogout,
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    await user.click(await screen.findByTestId('user-menu-btn'))
    await user.click(screen.getByTestId('dashboard-logout-btn'))

    expect(handleLogout).toHaveBeenCalledTimes(1)
  })

  it('switches the language from the avatar menu', async () => {
    const user = userEvent.setup()

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    await user.click(await screen.findByTestId('user-menu-btn'))
    expect(screen.getByTestId('user-menu-language')).toHaveTextContent('English')
    await user.click(screen.getByTestId('user-menu-language'))

    expect(screen.getByTestId('user-menu-language')).toHaveTextContent('Nederlands')
    await user.click(screen.getByTestId('user-menu-language'))
  })

  it('renders Access Denied view when API returns 403 Forbidden', async () => {
    const forbiddenError = new Error('Failed to fetch club details (403)') as Error & { status: number }
    forbiddenError.status = 403
    vi.mocked(api.getClubDetails).mockRejectedValue(forbiddenError)

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [],
      initialActiveClubId: 'club-forbidden',
    })

    expect(await screen.findByTestId('dashboard-access-denied')).toBeInTheDocument()
    expect(screen.getAllByText(/Access Denied|Toegang geweigerd/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByTestId('back-to-lobby-btn').length).toBeGreaterThanOrEqual(1)
  })

  it('calls onSessionExpired when API returns 401 Unauthorized', async () => {
    const handleExpired = vi.fn()
    const unauthError = new Error('Failed to fetch club details (401)') as Error & { status: number }
    unauthError.status = 401
    vi.mocked(api.getClubDetails).mockRejectedValue(unauthError)

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      onSessionExpired: handleExpired,
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    await waitFor(() => {
      expect(handleExpired).toHaveBeenCalled()
    })
  })

  it('switches active club via dropdown in dashboard and updates hash', async () => {
    const user = userEvent.setup()
    window.location.hash = '#dashboard/club-alpha'

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin, dummyClubMember],
      initialActiveClubId: 'club-alpha',
    })

    const switcherBtn = await screen.findByRole('button', { name: /Switch club/i })
    await user.click(switcherBtn)

    const optionBeta = screen.getByRole('option', { name: /Leuven Chess Guild/i })
    await user.click(optionBeta)

    expect(window.location.hash).toBe('#dashboard/club-beta')
  })

  it('shows Members button for Club Admin and hides it for Club Member', async () => {
    // 1. Club Admin renders with Members button
    const { unmount } = renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    expect(await screen.findByTestId('sidebar-nav-members')).toBeInTheDocument()
    // The top bar no longer has its own Members button (INC-64); the module card is the entry.
    expect(screen.queryByTestId('dashboard-members-nav-btn')).not.toBeInTheDocument()
    unmount()

    // 2. Club Member renders WITHOUT Members button
    vi.mocked(api.getClubDetails).mockResolvedValue(dummyClubMember)
    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubMember],
      initialActiveClubId: 'club-beta',
    })

    expect(await screen.findByTestId('dashboard-club-name')).toHaveTextContent('Leuven Chess Guild')
    expect(screen.queryByTestId('sidebar-nav-members')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dashboard-members-nav-btn')).not.toBeInTheDocument()
  })

  it('navigates to members view when clicking Members button and displays table', async () => {
    const user = userEvent.setup()
    vi.mocked(api.getClubMembers).mockResolvedValue([
      {
        memberId: 'm-1',
        displayName: 'Alice Lead',
        email: 'alice@example.com',
        role: 'Club Admin',
        joinedAtUtc: '2026-01-01T00:00:00Z',
      },
    ])

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    const membersBtn = await screen.findByTestId('sidebar-nav-members')
    await user.click(membersBtn)

    expect(await screen.findByTestId('members-page-heading')).toHaveTextContent(/Club Members|Clubleden/i)
    expect(screen.getByTestId('members-invite-code-card')).toBeInTheDocument()
    expect(screen.getByTestId('invite-code-value')).toHaveTextContent('048291')
    expect(screen.getByTestId('club-members-table')).toBeInTheDocument()
    expect(screen.getByTestId('member-name-m-1')).toHaveTextContent('Alice Lead')
    expect(window.location.hash).toBe('#dashboard/club-alpha/members')

    // Navigate back to dashboard overview
    // INC-65: one way back, through the sidebar; no in-page back link.
    expect(screen.queryByTestId('back-to-dashboard-link')).toBeNull()
    await user.click(screen.getByTestId('sidebar-nav-overview'))

    expect(await screen.findByTestId('dashboard-club-name')).toHaveTextContent('Leuven Robotics Club')
    expect(window.location.hash).toBe('#dashboard/club-alpha')
  })

  it('displays access denied when non-admin navigates directly to members view', async () => {
    window.location.hash = '#dashboard/club-beta/members'
    vi.mocked(api.getClubDetails).mockResolvedValue(dummyClubMember)

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubMember],
      initialActiveClubId: 'club-beta',
    })

    expect(await screen.findByTestId('dashboard-access-denied')).toBeInTheDocument()
    expect(screen.getByText(/You do not have administrative access|Je hebt geen beheerdersrechten/i)).toBeInTheDocument()
  })

  it('navigates to calendar view when clicking Calendar button and displays calendar grid', async () => {
    const user = userEvent.setup()
    vi.mocked(api.getClubEvents).mockResolvedValue([
      {
        id: 'evt-test-1',
        clubId: 'club-alpha',
        title: 'Weekly Robotics Meetup',
        description: 'Building autonomous line-follower.',
        location: 'Lab 1',
        startTimeUtc: '2026-11-20T10:00:00Z',
        endTimeUtc: '2026-11-20T12:00:00Z',
        createdByMemberId: 'mem-100',
        createdAtUtc: '2026-11-01T10:00:00Z',
      },
    ])

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    const calendarBtn = await screen.findByTestId('sidebar-nav-calendar')
    await user.click(calendarBtn)

    expect(await screen.findByTestId('calendar-page-heading')).toHaveTextContent(/Club Calendar|Clubkalender/i)
    expect(screen.getByTestId('club-calendar-section')).toBeInTheDocument()
    expect(screen.getByTestId('calendar-month-heading')).toBeInTheDocument()
    expect(window.location.hash).toBe('#dashboard/club-alpha/calendar')

    // Navigate back to overview
    expect(screen.queryByTestId('calendar-back-to-dashboard-link')).toBeNull()
    const backBtn = screen.getByTestId('sidebar-nav-overview')
    await user.click(backBtn)

    expect(await screen.findByTestId('dashboard-club-name')).toHaveTextContent('Leuven Robotics Club')
    expect(window.location.hash).toBe('#dashboard/club-alpha')
  })

  it('navigates to the Kanban task board and back (INC-27)', async () => {
    const user = userEvent.setup()
    vi.mocked(api.getClubTasks).mockResolvedValue([
      {
        id: 'task-1',
        clubId: 'club-alpha',
        title: 'Prepare robot demo',
        description: null,
        status: 'in_progress',
        assigneeMemberId: null,
        assigneeDisplayName: null,
        createdAtUtc: '2026-11-01T10:00:00Z',
      },
    ])

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    await user.click(await screen.findByTestId('sidebar-nav-tasks'))

    expect(await screen.findByTestId('tasks-page-heading')).toHaveTextContent(/Task Board|Takenbord/i)
    expect(window.location.hash).toBe('#dashboard/club-alpha/tasks')
    expect(api.getClubTasks).toHaveBeenCalledWith('club-alpha', dummyMember.token)
    expect(await screen.findByText('Prepare robot demo')).toBeInTheDocument()

    expect(screen.queryByTestId('tasks-back-to-dashboard-link')).toBeNull()
    await user.click(screen.getByTestId('sidebar-nav-overview'))

    expect(await screen.findByTestId('dashboard-club-name')).toHaveTextContent('Leuven Robotics Club')
    expect(window.location.hash).toBe('#dashboard/club-alpha')
  })

  it('lets a regular Club Member open the task board from the URL', async () => {
    window.location.hash = '#dashboard/club-beta/tasks'
    vi.mocked(api.getClubDetails).mockResolvedValue(dummyClubMember)
    vi.mocked(api.getClubTasks).mockResolvedValue([])

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubMember],
      initialActiveClubId: dummyClubMember.id,
    })

    expect(await screen.findByTestId('kanban-empty-board')).toBeInTheDocument()
    expect(screen.getByTestId('kanban-column-todo')).toBeInTheDocument()
    // INC-37: only Club Admins can create tasks.
    expect(screen.queryByTestId('new-task-btn')).not.toBeInTheDocument()
  })

  it('lets a Club Admin assign an existing task to a member and shows it after reload (INC-38)', async () => {
    window.location.hash = '#dashboard/club-alpha/tasks'
    const task: api.ClubTaskDto = {
      id: 'task-1',
      clubId: 'club-alpha',
      title: 'Order servos',
      description: null,
      status: 'todo',
      assigneeMemberId: null,
      assigneeDisplayName: null,
      createdAtUtc: '2026-12-04T10:00:00Z',
    }
    vi.mocked(api.getClubTasks)
      .mockResolvedValueOnce([task])
      .mockResolvedValue([{ ...task, assigneeMemberId: 'mem-200', assigneeDisplayName: 'Sara Peeters' }])
    vi.mocked(api.getClubMembers).mockResolvedValue([
      { memberId: 'mem-200', displayName: 'Sara Peeters', email: 'sara@example.com', role: 'Club Member', joinedAtUtc: '2026-09-03T10:00:00Z' },
    ])
    vi.mocked(api.assignClubTask).mockResolvedValue({ ...task, assigneeMemberId: 'mem-200', assigneeDisplayName: 'Sara Peeters' })
    const user = userEvent.setup()

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    const select = (await screen.findByTestId('kanban-task-assignee-select')) as HTMLSelectElement
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(2))
    await user.selectOptions(select, 'mem-200')

    expect(api.assignClubTask).toHaveBeenCalledWith('club-alpha', 'task-1', 'mem-200', dummyMember.token)
    await waitFor(() => expect((screen.getByTestId('kanban-task-assignee-select') as HTMLSelectElement).value).toBe('mem-200'))
    expect(api.getClubTasks).toHaveBeenCalledTimes(2)
  })

  it('lets a Club Admin create a task that then appears in To Do (INC-37)', async () => {
    const user = userEvent.setup()
    window.location.hash = '#dashboard/club-alpha/tasks'
    const newTask: api.ClubTaskDto = {
      id: 'task-new',
      clubId: 'club-alpha',
      title: 'Book the sports hall',
      description: 'Reserve it for Demo Day',
      status: 'todo',
      assigneeMemberId: 'mem-200',
      assigneeDisplayName: 'Sara Peeters',
      createdAtUtc: '2026-12-04T10:00:00Z',
    }
    vi.mocked(api.getClubTasks).mockResolvedValueOnce([]).mockResolvedValue([newTask])
    vi.mocked(api.getClubMembers).mockResolvedValue([
      { memberId: 'mem-100', displayName: 'Alex Janssens', email: 'admin@example.com', role: 'Club Admin', joinedAtUtc: '2026-09-01T10:00:00Z' },
      { memberId: 'mem-200', displayName: 'Sara Peeters', email: 'sara@example.com', role: 'Club Member', joinedAtUtc: '2026-09-03T10:00:00Z' },
    ])
    vi.mocked(api.createClubTask).mockResolvedValue(newTask)

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubAdmin],
      initialActiveClubId: 'club-alpha',
    })

    await user.click(await screen.findByTestId('new-task-btn'))
    await user.type(screen.getByTestId('new-task-title-input'), 'Book the sports hall')
    await user.type(screen.getByTestId('new-task-description-input'), 'Reserve it for Demo Day')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3))
    await user.selectOptions(screen.getByTestId('new-task-assignee-select'), 'mem-200')
    await user.click(screen.getByTestId('new-task-submit-btn'))

    expect(api.createClubTask).toHaveBeenCalledWith(
      'club-alpha',
      { title: 'Book the sports hall', description: 'Reserve it for Demo Day', assigneeMemberId: 'mem-200' },
      dummyMember.token,
    )
    expect(await screen.findByTestId('task-created-notice')).toHaveTextContent('Book the sports hall')
    expect(screen.queryByTestId('new-task-modal')).not.toBeInTheDocument()
    const todoColumn = await screen.findByTestId('kanban-column-todo')
    expect(await within(todoColumn).findByText('Book the sports hall')).toBeInTheDocument()
    expect(within(todoColumn).getByText('Sara Peeters')).toBeInTheDocument()
  })

  it('allows regular Club Member to view calendar without access denied', async () => {
    window.location.hash = '#dashboard/club-beta/calendar'
    vi.mocked(api.getClubDetails).mockResolvedValue(dummyClubMember)
    vi.mocked(api.getClubEvents).mockResolvedValue([])

    renderDashboardPage({
      member: dummyMember,
      onLogout: vi.fn(),
      onNavigateToLobby: vi.fn(),
      initialClubs: [dummyClubMember],
      initialActiveClubId: 'club-beta',
    })

    expect(await screen.findByTestId('calendar-page-heading')).toHaveTextContent(/Club Calendar|Clubkalender/i)
    expect(screen.getByTestId('club-calendar-section')).toBeInTheDocument()
    expect(screen.queryByTestId('dashboard-access-denied')).not.toBeInTheDocument()
  })
})
