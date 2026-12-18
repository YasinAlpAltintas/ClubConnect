import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import ClubSidebar, { type ClubSidebarProps } from './ClubSidebar'

const clubs = [
  { id: 'c1', name: 'Leuven Robotics Lab', role: 'Club Admin' },
  { id: 'c2', name: 'Chess Club', role: 'Club Member' },
]

function renderSidebar(props: Partial<ClubSidebarProps> = {}) {
  const all: ClubSidebarProps = {
    clubs,
    activeClubId: 'c1',
    activeClubName: 'Leuven Robotics Lab',
    onSelectClub: vi.fn(),
    current: 'overview',
    isAdmin: true,
    onNavigate: vi.fn(),
    collapsed: false,
    onToggleCollapsed: vi.fn(),
    drawerOpen: false,
    onCloseDrawer: vi.fn(),
    ...props,
  }
  render(<ClubSidebar {...all} />)
  return all
}

describe('ClubSidebar (INC-63)', () => {
  it('lists the modules with the current one highlighted, and the club switcher at the top', async () => {
    const props = renderSidebar({ current: 'tasks' })
    const labels = ['overview', 'calendar', 'tasks', 'inventory', 'members'].map(
      (m) => screen.getByTestId(`sidebar-nav-${m}`).textContent,
    )
    expect(labels).toEqual(['Overview', 'Calendar', 'Tasks', 'Inventory', 'Members'])
    expect(screen.getByTestId('sidebar-nav-tasks')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('sidebar-nav-overview')).not.toHaveAttribute('aria-current')
    expect(screen.getByTestId('club-switcher-trigger')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('sidebar-nav-calendar'))
    expect(props.onNavigate).toHaveBeenCalledWith('calendar')
  })

  it('never shows admin-only items to a Club Member', () => {
    renderSidebar({ isAdmin: false })
    expect(screen.queryByTestId('sidebar-nav-members')).toBeNull()
    expect(screen.getByTestId('sidebar-nav-tasks')).toBeInTheDocument()
  })

  it('shows the club name instead of a switcher when there is one club', () => {
    renderSidebar({ clubs: [clubs[0]] })
    expect(screen.queryByTestId('club-switcher-trigger')).toBeNull()
    expect(screen.getByTestId('sidebar-club-name')).toHaveTextContent('Leuven Robotics Lab')
  })

  it('collapsed: icons only, with the name as label and tooltip', async () => {
    const props = renderSidebar({ collapsed: true })
    const calendar = screen.getByTestId('sidebar-nav-calendar')
    expect(calendar).toHaveAccessibleName('Calendar')
    expect(calendar).toHaveAttribute('title', 'Calendar')
    expect(calendar.textContent).toBe('')
    expect(screen.getByTestId('club-sidebar')).toHaveAttribute('data-collapsed', 'true')
    await userEvent.click(screen.getByTestId('sidebar-collapse-btn'))
    expect(props.onToggleCollapsed).toHaveBeenCalledOnce()
  })

  it('drawer: closes with Escape, the scrim, and after choosing a module', async () => {
    const props = renderSidebar({ drawerOpen: true })
    expect(screen.getByTestId('sidebar-drawer')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(props.onCloseDrawer).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByTestId('sidebar-drawer-scrim'))
    expect(props.onCloseDrawer).toHaveBeenCalledTimes(2)
    await userEvent.click(screen.getByTestId('drawer-nav-inventory'))
    expect(props.onNavigate).toHaveBeenCalledWith('inventory')
    expect(props.onCloseDrawer).toHaveBeenCalledTimes(3)
  })

  it('is translated into Dutch', async () => {
    await i18n.changeLanguage('nl-BE')
    try {
      renderSidebar()
      expect(screen.getByTestId('sidebar-nav-overview')).toHaveTextContent('Overzicht')
      expect(screen.getByTestId('sidebar-nav-members')).toHaveTextContent('Leden')
    } finally {
      await i18n.changeLanguage('en')
    }
  })

  it('admins open Club details from the sidebar; members do not see it (INC-71)', async () => {
    const user = userEvent.setup()
    const onOpenClubDetails = vi.fn()
    renderSidebar({ onOpenClubDetails })
    await user.click(screen.getByTestId('sidebar-club-details'))
    expect(onOpenClubDetails).toHaveBeenCalledOnce()
  })

  it('members do not see Club details (INC-71)', () => {
    renderSidebar({ isAdmin: false, onOpenClubDetails: vi.fn() })
    expect(screen.queryByTestId('sidebar-club-details')).not.toBeInTheDocument()
  })
})
