import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ClubDto } from '../lib/api'
import ClubSwitcherDropdown from './ClubSwitcherDropdown'
import ClubAvatar from './ClubAvatar'
import InviteCodeCard from './InviteCodeCard'
import { cn } from './ui'


/** The modules of a club that the sidebar links to (INC-63). */
export type ClubModule = 'overview' | 'calendar' | 'tasks' | 'inventory' | 'members'

const ICONS: Record<ClubModule, string> = {
  overview: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  calendar: 'M7 3v3M17 3v3M3.5 9h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5z',
  tasks: 'M9 5v14M15 5v14M5 5h14a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 5z',
  inventory: 'M20 7.5 19.4 18a2 2 0 0 1-2 1.9H6.6a2 2 0 0 1-2-1.9L4 7.5M3 4.5h18v3H3zM10 11.5h4',
  members: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.6a3 3 0 0 1 0 5.8',
}

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={cn('h-5 w-5 shrink-0', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  )
}

export interface ClubSidebarProps {
  clubs: ClubDto[]
  activeClubId: string | null
  activeClubName?: string
  onSelectClub: (clubId: string) => void
  current: ClubModule
  /** Admin-only items (Members) are left out for Club Members. */
  isAdmin: boolean
  onNavigate: (module: ClubModule) => void
  /** Desktop: icons only. */
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Mobile: the drawer is open. */
  drawerOpen: boolean
  onCloseDrawer: () => void
  /** Redesign: the club card says "Club Admin, 5 members". */
  memberCount?: number
  /** Redesign: admins see the invite code at the bottom of the sidebar. */
  inviteCode?: string
  /** INC-71: admins open "Club details" from the sidebar. */
  onOpenClubDetails?: () => void
  /** INC-73: to load the club logo. */
  token?: string
}

/**
 * Left sidebar inside a club (INC-63): the club switcher at the top, then the club's modules with
 * the current one highlighted. On desktop it can collapse to icons; below 900px it is a drawer.
 */
export default function ClubSidebar({
  clubs,
  activeClubId,
  activeClubName,
  onSelectClub,
  current,
  isAdmin,
  onNavigate,
  collapsed,
  onToggleCollapsed,
  drawerOpen,
  onCloseDrawer,
  memberCount,
  inviteCode,
  onOpenClubDetails,
  token,
}: ClubSidebarProps) {
  const { t } = useTranslation()
  const drawerRef = useRef<HTMLDivElement>(null)

  const modules: ClubModule[] = ['overview', 'calendar', 'tasks', 'inventory', ...(isAdmin ? (['members'] as const) : [])]

  useEffect(() => {
    if (!drawerOpen) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    drawerRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseDrawer()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [drawerOpen, onCloseDrawer])

  const activeClub = clubs.find((club) => club.id === activeClubId)
  const roleLabel = activeClub?.role
    ? activeClub.role === 'Club Admin'
      ? t('clubSwitcher.roleAdmin')
      : t('clubSwitcher.roleMember')
    : undefined
  const clubSubtitle =
    roleLabel && memberCount !== undefined
      ? t('sidebar.clubRoleMembers', { role: roleLabel, count: memberCount })
      : roleLabel

  // Redesign: the club as a card (initials, name, role and size); with more clubs it opens the switcher.
  function renderClub(compact: boolean): ReactNode {
    if (compact) return null
    return clubs.length > 1 ? (
      <ClubSwitcherDropdown
        clubs={clubs}
        activeClubId={activeClubId}
        onSelectClub={onSelectClub}
        hideSingleIndicator
        fullWidth
        subtitle={clubSubtitle}
        token={token}
      />
    ) : (
      <div className="flex items-center gap-2.5 rounded-xl border border-aurora-border bg-aurora-elevated/60 p-2">
        {activeClubId && activeClubName && <ClubAvatar clubId={activeClubId} name={activeClubName} size="sm" colour={activeClub?.colour} logoVersion={activeClub?.logoVersion} token={token} />}
        <span className="min-w-0 flex-1">
          <span data-testid="sidebar-club-name" className="block truncate text-sm font-semibold text-aurora-text">
            {activeClubName}
          </span>
          {clubSubtitle && <span className="block truncate text-xs text-aurora-text-secondary">{clubSubtitle}</span>}
        </span>
      </div>
    )
  }

  const inviteCard = inviteCode ? <InviteCodeCard code={inviteCode} role="Club Admin" variant="sidebar" /> : null

  // INC-71: "Club details" under a small "Club" heading, for admins.
  function renderClubLinks(compact: boolean, idPrefix: string, onAfter?: () => void) {
    if (!isAdmin || !onOpenClubDetails) return null
    const label = t('clubDetails.open')
    return (
      <div className="mt-3">
        {!compact && <p className="px-3 pb-1 text-xs font-medium text-aurora-text-secondary">{t('sidebar.clubSection')}</p>}
        <button
          type="button"
          data-testid={`${idPrefix}-club-details`}
          aria-label={compact ? label : undefined}
          title={compact ? label : undefined}
          onClick={() => {
            onOpenClubDetails()
            onAfter?.()
          }}
          className={cn(
            'flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium text-aurora-text-secondary transition-colors hover:bg-aurora-elevated hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary',
            compact && 'justify-center px-0',
          )}
        >
          <Icon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          {!compact && <span className="truncate">{label}</span>}
        </button>
      </div>
    )
  }

  function renderNav(compact: boolean, idPrefix: string, onAfterNavigate?: () => void) {
    return (
      <ul className="flex flex-col gap-1">
        {modules.map((module) => {
          const isCurrent = module === current
          const label = t(`sidebar.${module}`)
          return (
            <li key={module}>
              <button
                type="button"
                data-testid={`${idPrefix}-${module}`}
                aria-current={isCurrent ? 'page' : undefined}
                aria-label={compact ? label : undefined}
                title={compact ? label : undefined}
                onClick={() => {
                  onNavigate(module)
                  onAfterNavigate?.()
                }}
                className={cn(
                  'relative flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary',
                  compact && 'justify-center px-0',
                  isCurrent
                    ? // Redesign: the current module also gets a bar at the edge of the sidebar.
                      "bg-aurora-primary/12 text-aurora-link before:absolute before:top-1.5 before:bottom-1.5 before:-left-3 before:w-[3px] before:rounded-r-full before:bg-aurora-primary before:content-['']"
                    : 'text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text',
                )}
              >
                <Icon d={ICONS[module]} />
                {!compact && <span className="truncate">{label}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <>
      {/* Desktop (≥ 900px): a column next to the content; collapsing is instant, never an animated width. */}
      <aside
        data-testid="club-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        aria-label={t('sidebar.label')}
        className={cn(
          'hidden shrink-0 border-r border-aurora-border bg-aurora-surface min-[900px]:block',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <div className="sticky top-16 flex max-h-[calc(100vh-4rem)] min-h-[calc(100vh-4rem)] flex-col gap-4 overflow-y-auto p-3">
          {renderClub(collapsed)}
          <nav aria-label={t('sidebar.modules')}>
            {renderNav(collapsed, 'sidebar-nav')}
            {renderClubLinks(collapsed, 'sidebar')}
          </nav>
          {/* Redesign: the invite code and the collapse button sit at the bottom. */}
          <div className="mt-auto flex flex-col gap-2">
          {!collapsed && inviteCard}
          <button
            type="button"
            data-testid="sidebar-collapse-btn"
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
            title={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
            onClick={onToggleCollapsed}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-aurora-text-muted hover:bg-aurora-elevated hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary',
              collapsed && 'justify-center px-0',
            )}
          >
            <Icon d={collapsed ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} className="h-4 w-4" />
            {!collapsed && <span>{t('sidebar.collapse')}</span>}
          </button>
          </div>
        </div>
      </aside>

      {/* Mobile (< 900px): a drawer over the content, opened from the menu button in the top bar. */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 min-[900px]:hidden" data-testid="sidebar-drawer">
          <div
            data-testid="sidebar-drawer-scrim"
            className="absolute inset-0 bg-aurora-scrim/50"
            onClick={onCloseDrawer}
            aria-hidden="true"
          />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('sidebar.label')}
            className="absolute inset-y-0 left-0 flex border-r border-aurora-border bg-aurora-surface w-72 max-w-[85vw] animate-[drawer-in_160ms_ease-out] flex-col gap-4 p-4 shadow-aurora-3 motion-reduce:animate-none"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">{renderClub(false)}</div>
              <button
                type="button"
                data-testid="sidebar-drawer-close"
                aria-label={t('sidebar.close')}
                onClick={onCloseDrawer}
                className="cursor-pointer rounded-lg p-2 text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
              >
                <Icon d="M6 6l12 12M18 6 6 18" className="h-4 w-4" />
              </button>
            </div>
            <nav aria-label={t('sidebar.modules')}>
              {renderNav(false, 'drawer-nav', onCloseDrawer)}
              {renderClubLinks(false, 'drawer', onCloseDrawer)}
            </nav>
            {inviteCode && <div className="mt-auto">{inviteCard}</div>}
          </div>
        </div>
      )}
    </>
  )
}

/** Menu button in the top bar that opens the sidebar drawer on small screens (INC-63). */
export function SidebarMenuButton({ onClick, open }: { onClick: () => void; open: boolean }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      data-testid="sidebar-menu-btn"
      aria-label={t('sidebar.open')}
      aria-expanded={open}
      onClick={onClick}
      className="-ml-1 shrink-0 cursor-pointer rounded-lg p-1.5 text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary min-[900px]:hidden"
    >
      <Icon d="M4 7h16M4 12h16M4 17h16" />
    </button>
  )
}
