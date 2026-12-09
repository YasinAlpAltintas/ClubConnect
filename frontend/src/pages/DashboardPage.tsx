import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { type AuthenticatedMember } from './LobbyPage'
import { type ClubDto, type InventoryItemDto, getMemberClubs, getClubDetails, getClubMembers, updateMemberRole, removeClubMember, getClubEvents, getClubTasks, assignClubTask, updateClubTaskStatus, getClubInventory, returnInventoryItem } from '../lib/api'
import { useActiveClub } from '../lib/useActiveClub'
import ClubSwitcherDropdown from '../components/ClubSwitcherDropdown'
import ClubMembersTable from '../components/ClubMembersTable'
import ClubCalendarGrid from '../components/ClubCalendarGrid'
import KanbanBoard from '../components/KanbanBoard'
import CreateTaskModal from '../components/CreateTaskModal'
import TaskDetailsModal from '../components/TaskDetailsModal'
import MyTasksWidget from '../components/MyTasksWidget'
import NextEventsWidget from '../components/NextEventsWidget'
import InventoryList from '../components/InventoryList'
import AddInventoryItemModal from '../components/AddInventoryItemModal'
import BorrowItemModal from '../components/BorrowItemModal'
import { Alert, AppHeader, Badge, Button, Card, PageHeader, Spinner } from '../components/ui'
import InviteCodeCard from '../components/InviteCodeCard'
import ThemeToggle from '../components/ThemeToggle'
import LanguageToggle from '../components/LanguageToggle'

type DashboardSubView = 'overview' | 'members' | 'calendar' | 'tasks' | 'inventory'

const MODULE_ACCENTS = {
  primary: 'bg-aurora-primary/10 text-aurora-primary ring-aurora-primary/20',
  secondary: 'bg-aurora-secondary/10 text-aurora-secondary ring-aurora-secondary/20',
  success: 'bg-aurora-success/10 text-aurora-success-bright ring-aurora-success/20',
} as const

interface ModuleCardProps {
  accent: keyof typeof MODULE_ACCENTS
  /** SVG path data for the 24×24 outline icon. */
  icon: string
  title: string
  description: string
  badge?: string
  action?: { label: string; testId: string; onClick: () => void }
}

/** A club module tile on the dashboard overview (calendar, tasks, logistics). */
function ModuleCard({ accent, icon, title, description, badge, action }: ModuleCardProps) {
  return (
    <Card as="article" interactive className="flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${MODULE_ACCENTS[accent]}`}>
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
            </svg>
          </div>
          {badge && (
            <Badge tone="muted" size="sm">
              {badge}
            </Badge>
          )}
        </div>
        <h3 className="mt-4 font-semibold text-aurora-text">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-aurora-text-secondary">{description}</p>
      </div>
      {action && (
        <div className="mt-4 border-t border-aurora-border/60 pt-3">
          <Button variant="secondary" fullWidth data-testid={action.testId} onClick={action.onClick}>
            <span>{action.label}</span>
            <span aria-hidden="true">→</span>
          </Button>
        </div>
      )}
    </Card>
  )
}

function buildDashboardHash(clubId: string, view: DashboardSubView): string {
  return view === 'overview' ? `#dashboard/${clubId}` : `#dashboard/${clubId}/${view}`
}

export interface DashboardPageProps {
  member: AuthenticatedMember
  onLogout: () => void
  onNavigateToLobby: () => void
  onSessionExpired?: () => void
  initialActiveClubId?: string | null
  initialClubs?: ClubDto[]
}

export default function DashboardPage({
  member,
  onLogout,
  onNavigateToLobby,
  onSessionExpired,
  initialActiveClubId,
  initialClubs,
}: DashboardPageProps) {
  const { t } = useTranslation()
  const [selectedClubId, setSelectedClubId] = useState<string | null | undefined>(initialActiveClubId)

  const getSubViewFromHash = (): DashboardSubView => {
    if (typeof window !== 'undefined') {
      if (window.location.hash.includes('/members')) {
        return 'members'
      }
      if (window.location.hash.includes('/calendar')) {
        return 'calendar'
      }
      if (window.location.hash.includes('/tasks')) {
        return 'tasks'
      }
      if (window.location.hash.includes('/inventory')) {
        return 'inventory'
      }
    }
    return 'overview'
  }

  const [subView, setSubView] = useState<DashboardSubView>(getSubViewFromHash)
  const [promotingMemberId, setPromotingMemberId] = useState<string | null>(null)
  const [promoteNotification, setPromoteNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null)
  const [removeNotification, setRemoveNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [demotingMemberId, setDemotingMemberId] = useState<string | null>(null)
  const [demoteNotification, setDemoteNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false)
  // Task opened with its discussion (INC-39).
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  // Month the calendar opens at when an event is picked in the Next events widget (INC-21).
  const [calendarFocusDate, setCalendarFocusDate] = useState<Date | undefined>(undefined)
  const [taskCreatedNotice, setTaskCreatedNotice] = useState<string | null>(null)
  const [isAddItemOpen, setIsAddItemOpen] = useState(false)
  const [itemAddedNotice, setItemAddedNotice] = useState<string | null>(null)
  // Item the member is borrowing (INC-43).
  const [borrowingItem, setBorrowingItem] = useState<InventoryItemDto | null>(null)

  useEffect(() => {
    function handleHashChange() {
      setSubView(getSubViewFromHash())
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (initialActiveClubId !== undefined) {
      setSelectedClubId(initialActiveClubId)
    }
  }, [initialActiveClubId])

  const {
    data: clubs = initialClubs ?? [],
    isLoading: isLoadingClubs,
  } = useQuery({
    queryKey: ['memberClubs', member.token],
    queryFn: () => getMemberClubs(member.token),
    initialData: initialClubs,
    enabled: !!member.token,
  })

  const { activeClubId, activeClub, setActiveClubId } = useActiveClub({
    clubs,
    memberId: member.memberId,
    initialActiveClubId,
  })

  const targetClubId = selectedClubId ?? activeClubId

  const {
    data: clubDetails,
    isLoading: isLoadingDetails,
    error: detailsError,
  } = useQuery({
    queryKey: ['clubDetails', targetClubId, member.token],
    queryFn: () => getClubDetails(targetClubId!, member.token),
    enabled: !!targetClubId && !!member.token,
    retry: false,
  })

  useEffect(() => {
    if (detailsError) {
      const status = (detailsError as { status?: number }).status
      const msg = detailsError instanceof Error ? detailsError.message : ''
      if (status === 401 || msg.includes('401')) {
        onSessionExpired?.()
      }
    }
  }, [detailsError, onSessionExpired])

  const currentClub = clubDetails ?? clubs.find((c) => c.id === targetClubId) ?? activeClub
  const isClubAdmin = currentClub?.role === 'Club Admin'

  const {
    data: clubMembers = [],
    isLoading: isLoadingMembers,
    isError: isMembersError,
    error: membersError,
    refetch: refetchMembers,
  } = useQuery({
    queryKey: ['clubMembers', targetClubId, member.token],
    queryFn: () => getClubMembers(targetClubId!, member.token),
    // Admins also need the member list on the task board, to pick an assignee (INC-37).
    enabled: !!targetClubId && !!member.token && (subView === 'members' || subView === 'tasks') && isClubAdmin,
    retry: false,
  })

  useEffect(() => {
    if (membersError) {
      const status = (membersError as { status?: number }).status
      const msg = membersError instanceof Error ? membersError.message : ''
      if (status === 401 || msg.includes('401')) {
        onSessionExpired?.()
      }
    }
  }, [membersError, onSessionExpired])

  const {
    data: clubEvents = [],
    isLoading: isLoadingEvents,
    isError: isEventsError,
    error: eventsError,
    refetch: refetchEvents,
  } = useQuery({
    queryKey: ['clubEvents', targetClubId, member.token],
    queryFn: () => getClubEvents(targetClubId!, undefined, member.token),
    // The calendar and the Next events widget on the overview (INC-21) use the same list.
    enabled: !!targetClubId && !!member.token && (subView === 'calendar' || subView === 'overview'),
    retry: false,
  })

  useEffect(() => {
    if (eventsError) {
      const status = (eventsError as { status?: number }).status
      const msg = eventsError instanceof Error ? eventsError.message : ''
      if (status === 401 || msg.includes('401')) {
        onSessionExpired?.()
      }
    }
  }, [eventsError, onSessionExpired])

  const {
    data: clubTasks = [],
    isLoading: isLoadingTasks,
    isError: isTasksError,
    error: tasksError,
    refetch: refetchTasks,
  } = useQuery({
    queryKey: ['clubTasks', targetClubId, member.token],
    queryFn: () => getClubTasks(targetClubId!, member.token),
    // The board and the My tasks widget on the overview (INC-20) use the same list.
    enabled: !!targetClubId && !!member.token && (subView === 'tasks' || subView === 'overview'),
    retry: false,
  })
  const {
    data: inventoryItems = [],
    isLoading: isLoadingInventory,
    isError: isInventoryError,
    error: inventoryError,
    refetch: refetchInventory,
  } = useQuery({
    queryKey: ['clubInventory', targetClubId, member.token],
    queryFn: () => getClubInventory(targetClubId!, member.token),
    enabled: !!targetClubId && !!member.token && subView === 'inventory',
    retry: false,
  })

  useEffect(() => {
    if (inventoryError && (inventoryError as { status?: number }).status === 401) {
      onSessionExpired?.()
    }
  }, [inventoryError, onSessionExpired])

  // Always show the saved version of the opened task, so a status change on the board shows in the dialog too.
  const openTask = openTaskId ? clubTasks.find((task) => task.id === openTaskId) : undefined

  useEffect(() => {
    if (tasksError) {
      const status = (tasksError as { status?: number }).status
      const msg = tasksError instanceof Error ? tasksError.message : ''
      if (status === 401 || msg.includes('401')) {
        onSessionExpired?.()
      }
    }
  }, [tasksError, onSessionExpired])

  const navigateToSubView = (nextView: DashboardSubView) => {
    setSubView(nextView)
    if (typeof window !== 'undefined' && targetClubId) {
      window.location.hash = buildDashboardHash(targetClubId, nextView)
    }
  }

  const handleSelectClub = (clubId: string) => {
    setSelectedClubId(clubId)
    setActiveClubId(clubId)
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#dashboard')) {
      window.location.hash = buildDashboardHash(clubId, subView)
    }
  }

  useEffect(() => {
    if (targetClubId && typeof window !== 'undefined' && window.location.hash.startsWith('#dashboard')) {
      const expectedHash = buildDashboardHash(targetClubId, subView)
      if (window.location.hash !== expectedHash) {
        window.location.hash = expectedHash
      }
    }
  }, [targetClubId, subView])

  async function handlePromoteMember(memberId: string) {
    if (!targetClubId || promotingMemberId) return
    setPromotingMemberId(memberId)
    setPromoteNotification(null)

    try {
      const updated = await updateMemberRole(targetClubId, memberId, 'Club Admin', member.token)
      await refetchMembers()
      setPromoteNotification({
        type: 'success',
        message: t('members.actions.promoteSuccess', { name: updated.displayName || updated.email }),
      })
      setTimeout(() => setPromoteNotification(null), 4000)
    } catch (err) {
      setPromoteNotification({
        type: 'error',
        message: err instanceof Error ? err.message : t('members.actions.promoteError', 'Failed to promote member.'),
      })
      setTimeout(() => setPromoteNotification(null), 4000)
    } finally {
      setPromotingMemberId(null)
    }
  }

  async function handleRemoveMember(memberId: string) {
    if (!targetClubId || removingMemberId) return
    setRemovingMemberId(memberId)
    setRemoveNotification(null)

    try {
      await removeClubMember(targetClubId, memberId, member.token)
      await refetchMembers()
      setRemoveNotification({
        type: 'success',
        message: t('members.actions.removeSuccess', 'Member removed successfully.'),
      })
      setTimeout(() => setRemoveNotification(null), 4000)
    } catch (err) {
      setRemoveNotification({
        type: 'error',
        message: err instanceof Error ? err.message : t('members.actions.removeError', 'Failed to remove member.'),
      })
      setTimeout(() => setRemoveNotification(null), 4000)
    } finally {
      setRemovingMemberId(null)
    }
  }

  async function handleDemoteMember(memberId: string) {
    if (!targetClubId || demotingMemberId) return
    setDemotingMemberId(memberId)
    setDemoteNotification(null)

    try {
      const updated = await updateMemberRole(targetClubId, memberId, 'Club Member', member.token)
      await refetchMembers()
      setDemoteNotification({
        type: 'success',
        message: t('members.actions.demoteSuccess', { name: updated.displayName || updated.email }),
      })
      setTimeout(() => setDemoteNotification(null), 4000)
    } catch (err) {
      setDemoteNotification({
        type: 'error',
        message: err instanceof Error ? err.message : t('members.actions.demoteError', 'Failed to demote member.'),
      })
      setTimeout(() => setDemoteNotification(null), 4000)
    } finally {
      setDemotingMemberId(null)
    }
  }

  const isGeneralAccessDenied = Boolean(
    (detailsError && ((detailsError as { status?: number }).status === 403 || (detailsError as { status?: number }).status === 404 || (detailsError instanceof Error && (detailsError.message.includes('403') || detailsError.message.includes('404'))))) ||
    (!isLoadingClubs && clubs.length > 0 && targetClubId && !clubs.some((c) => c.id === targetClubId)) ||
    (!isLoadingClubs && clubs.length === 0)
  )

  const isMembersAccessDenied = Boolean(
    subView === 'members' && !isLoadingClubs && currentClub && currentClub.role !== 'Club Admin'
  )

  if (isGeneralAccessDenied || isMembersAccessDenied) {
    return (
      <main className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text" data-testid="dashboard-access-denied">
        <AppHeader
          start={<Badge tone="danger">{t('dashboard.accessDenied')}</Badge>}
          end={
            <>
              <ThemeToggle />
              {isMembersAccessDenied && (
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid="access-denied-dashboard-header-btn"
                  onClick={() => navigateToSubView('overview')}
                  className="ring-1 ring-aurora-primary/30"
                >
                  {t('members.backToDashboard')}
                </Button>
              )}
              <Button variant="outline" size="sm" data-testid="back-to-lobby-btn" onClick={onNavigateToLobby}>
                {t('dashboard.backToLobby')}
              </Button>
              <Button variant="secondary" size="sm" data-testid="dashboard-logout-btn" onClick={onLogout}>
                {t('lobby.logout')}
              </Button>
            </>
          }
        />

        <div className="mx-auto flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-aurora-danger/10 text-aurora-danger-bright ring-1 ring-aurora-danger/20">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0-10.5a9.75 9.75 0 110 19.5 9.75 9.75 0 010-19.5zm.008 14.25h-.016a.75.75 0 01-.742-.75.75.75 0 01.75-.75h.008a.75.75 0 01.75.75.75.75 0 01-.75.75z" />
            </svg>
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-aurora-text">
            {t('dashboard.accessDenied')}
          </h1>
          <p className="mt-2 max-w-sm text-sm text-aurora-text-secondary">
            {isMembersAccessDenied
              ? t('members.accessDeniedMessage')
              : t('dashboard.accessDeniedMessage')}
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {isMembersAccessDenied && (
              <Button size="lg" data-testid="access-denied-dashboard-btn" onClick={() => navigateToSubView('overview')}>
                {t('members.backToDashboard')}
              </Button>
            )}
            <Button variant="secondary" size="lg" data-testid="access-denied-back-btn" onClick={onNavigateToLobby}>
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span>{t('dashboard.backToLobby')}</span>
            </Button>
          </div>
        </div>
      </main>
    )
  }

  if ((isLoadingClubs || isLoadingDetails) && !currentClub) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-aurora-bg text-aurora-text" data-testid="dashboard-loading-state">
        <Spinner size="lg" />
      </main>
    )
  }

  const subViewTitleKey =
    subView === 'members' ? 'members' : subView === 'calendar' ? 'calendar' : subView === 'inventory' ? 'inventory' : 'tasks'

  return (
    <main className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text" data-testid="club-dashboard-page">
      {/* Top Navigation Header */}
      <AppHeader
        start={
          <>
            <Button variant="outline" size="sm" data-testid="back-to-lobby-btn" onClick={onNavigateToLobby}>
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span>{t('dashboard.backToLobby')}</span>
            </Button>
            <ClubSwitcherDropdown
              clubs={clubs}
              activeClubId={targetClubId}
              onSelectClub={handleSelectClub}
              hideSingleIndicator={true}
            />
          </>
        }
        end={
          <>
            <ThemeToggle />
            {subView !== 'overview' ? (
              <Button
                variant="ghost"
                size="sm"
                data-testid={`${subView}-back-to-dashboard-btn`}
                onClick={() => navigateToSubView('overview')}
                className="ring-1 ring-aurora-primary/30"
              >
                {t(`${subViewTitleKey}.backToDashboard`)}
              </Button>
            ) : (
              isClubAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  data-testid="dashboard-members-nav-btn"
                  onClick={() => navigateToSubView('members')}
                >
                  {t('members.navButton')}
                </Button>
              )
            )}
            <LanguageToggle data-testid="dashboard-language-toggle" />
            <Button variant="secondary" size="sm" data-testid="dashboard-logout-btn" onClick={onLogout}>
              {t('lobby.logout')}
            </Button>
          </>
        }
      />

      {/* Main Dashboard Body */}
      {subView === 'members' ? (
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6" data-testid="members-page">
          <PageHeader
            back={{ label: t('members.backToDashboard'), onClick: () => navigateToSubView('overview'), testId: 'back-to-dashboard-link' }}
            title={t('members.title')}
            titleTestId="members-page-heading"
            badge={
              !isLoadingMembers && (
                <Badge data-testid="members-count-badge">{t('members.memberCount', { count: clubMembers.length })}</Badge>
              )
            }
            subtitle={currentClub && t('members.subtitle', { clubName: currentClub.name })}
            subtitleTestId="members-page-subtitle"
          />

          {currentClub && isClubAdmin && currentClub.inviteCode && (
            <div className="mb-6">
              <InviteCodeCard
                code={currentClub.inviteCode}
                clubName={currentClub.name}
                role={currentClub.role}
                variant="members"
              />
            </div>
          )}

          {(
            [
              ['promote', promoteNotification, setPromoteNotification],
              ['remove', removeNotification, setRemoveNotification],
              ['demote', demoteNotification, setDemoteNotification],
            ] as const
          ).map(
            ([action, notification, setNotification]) =>
              notification && (
                <Alert
                  key={action}
                  tone={notification.type === 'success' ? 'success' : 'danger'}
                  role="alert"
                  data-testid={`${action}-${notification.type}-alert`}
                  onDismiss={() => setNotification(null)}
                  className="mb-6"
                >
                  {notification.message}
                </Alert>
              ),
          )}

          <ClubMembersTable
            members={clubMembers}
            isLoading={isLoadingMembers}
            isError={isMembersError}
            errorMessage={membersError instanceof Error ? membersError.message : undefined}
            onRetry={() => void refetchMembers()}
            isClubAdmin={isClubAdmin}
            currentMemberId={member.memberId}
            onPromoteMember={handlePromoteMember}
            isPromotingMemberId={promotingMemberId}
            onRemoveMember={handleRemoveMember}
            isRemovingMemberId={removingMemberId}
            onDemoteMember={handleDemoteMember}
            isDemotingMemberId={demotingMemberId}
          />
        </div>
      ) : subView === 'calendar' ? (
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6" data-testid="calendar-page">
          <PageHeader
            back={{ label: t('calendar.backToDashboard'), onClick: () => navigateToSubView('overview'), testId: 'calendar-back-to-dashboard-link' }}
            title={t('calendar.title')}
            titleTestId="calendar-page-heading"
            subtitle={currentClub && t('calendar.subtitle', { clubName: currentClub.name })}
            subtitleTestId="calendar-page-subtitle"
          />

          <ClubCalendarGrid
            key={calendarFocusDate?.toISOString() ?? 'today'}
            initialDate={calendarFocusDate}
            events={clubEvents}
            isLoading={isLoadingEvents}
            isError={isEventsError}
            errorMessage={eventsError instanceof Error ? eventsError.message : undefined}
            onRetry={() => void refetchEvents()}
            clubName={currentClub?.name ?? ''}
            clubId={currentClub?.id}
            token={member.token}
            isAdmin={currentClub?.role === 'Club Admin'}
            onEventCreated={() => void refetchEvents()}
            onEventUpdated={() => void refetchEvents()}
          />
        </div>
      ) : subView === 'inventory' ? (
        <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6" data-testid="inventory-page">
          <PageHeader
            back={{ label: t('inventory.backToDashboard'), onClick: () => navigateToSubView('overview'), testId: 'inventory-back-to-dashboard-link' }}
            title={t('inventory.title')}
            titleTestId="inventory-page-heading"
            subtitle={currentClub && t('inventory.subtitle', { clubName: currentClub.name })}
            actions={
              isClubAdmin ? (
                <Button data-testid="add-item-btn" onClick={() => setIsAddItemOpen(true)}>
                  <span aria-hidden="true">+</span>
                  <span>{t('inventory.add.button')}</span>
                </Button>
              ) : undefined
            }
          />

          {!isClubAdmin && (
            <p data-testid="inventory-members-hint" className="mb-4 text-xs text-aurora-text-secondary">
              {t('inventory.membersHint')}
            </p>
          )}

          {itemAddedNotice && (
            <Alert tone="success" data-testid="item-added-notice" className="mb-4" role="status">
              {itemAddedNotice}
            </Alert>
          )}

          {isAddItemOpen && currentClub && (
            <AddInventoryItemModal
              clubId={currentClub.id}
              token={member.token}
              onClose={() => setIsAddItemOpen(false)}
              onAdded={(items) => {
                setIsAddItemOpen(false)
                setItemAddedNotice(
                  items.length > 1 ? t('inventory.add.addedMany', { count: items.length }) : t('inventory.add.added', { name: items[0]?.name }),
                )
                setTimeout(() => setItemAddedNotice(null), 4000)
                void refetchInventory()
              }}
            />
          )}

          {borrowingItem && currentClub && (
            <BorrowItemModal
              clubId={currentClub.id}
              item={borrowingItem}
              token={member.token}
              onClose={() => setBorrowingItem(null)}
              onBorrowed={(item) => {
                setBorrowingItem(null)
                setItemAddedNotice(t('inventory.borrow.borrowed', { name: item.name }))
                setTimeout(() => setItemAddedNotice(null), 4000)
                void refetchInventory()
              }}
              onConflict={() => void refetchInventory()}
            />
          )}

          <InventoryList
            items={inventoryItems}
            isLoading={isLoadingInventory}
            isError={isInventoryError}
            onRetry={() => void refetchInventory()}
            currentMemberId={member.memberId}
            onBorrow={setBorrowingItem}
            canReturnAll={isClubAdmin}
            onReturn={async (item) => {
              try {
                await returnInventoryItem(currentClub!.id, item.id, member.token)
                setItemAddedNotice(t('inventory.return.returned', { name: item.name }))
                setTimeout(() => setItemAddedNotice(null), 4000)
              } catch (err) {
                if ((err as { status?: number }).status === 409) {
                  throw new Error(t('inventory.return.notBorrowed'))
                }
                throw err
              } finally {
                void refetchInventory()
              }
            }}
          />
        </div>
      ) : subView === 'tasks' ? (
        <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6" data-testid="tasks-page">
          <PageHeader
            back={{ label: t('tasks.backToDashboard'), onClick: () => navigateToSubView('overview'), testId: 'tasks-back-to-dashboard-link' }}
            title={t('tasks.title')}
            titleTestId="tasks-page-heading"
            subtitle={currentClub && t('tasks.subtitle', { clubName: currentClub.name })}
            subtitleTestId="tasks-page-subtitle"
            actions={
              isClubAdmin ? (
                <Button data-testid="new-task-btn" onClick={() => setIsCreateTaskOpen(true)}>
                  <span aria-hidden="true">+</span>
                  <span>{t('tasks.newTaskButton')}</span>
                </Button>
              ) : undefined
            }
          />

          {taskCreatedNotice && (
            <Alert tone="success" data-testid="task-created-notice" className="mb-4" role="status">
              {taskCreatedNotice}
            </Alert>
          )}

          {isCreateTaskOpen && currentClub && (
            <CreateTaskModal
              clubId={currentClub.id}
              token={member.token}
              members={clubMembers}
              onClose={() => setIsCreateTaskOpen(false)}
              onCreated={(task) => {
                setIsCreateTaskOpen(false)
                setTaskCreatedNotice(t('tasks.created', { title: task.title }))
                setTimeout(() => setTaskCreatedNotice(null), 4000)
                void refetchTasks()
              }}
            />
          )}

          <KanbanBoard
            tasks={clubTasks}
            isLoading={isLoadingTasks}
            isError={isTasksError}
            onRetry={() => void refetchTasks()}
            canManage={isClubAdmin}
            currentMemberId={member.memberId}
            members={clubMembers}
            onAssign={async (taskId, assigneeMemberId) => {
              await assignClubTask(currentClub!.id, taskId, assigneeMemberId, member.token)
              await refetchTasks()
            }}
            onStatusChange={async (taskId, status) => {
              await updateClubTaskStatus(currentClub!.id, taskId, status, member.token)
              await refetchTasks()
            }}
            onOpenTask={setOpenTaskId}
          />
        </div>
      ) : (
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          {currentClub && (
            <Card as="section" className="mb-8 text-aurora-text" aria-label="Club Overview">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center space-x-3">
                    <h1
                      data-testid="dashboard-club-name"
                      className="text-2xl font-bold tracking-tight text-aurora-text sm:text-3xl"
                    >
                      {currentClub.name}
                    </h1>
                    {currentClub.role && (
                      <Badge data-testid="dashboard-role-badge" tone={currentClub.role === 'Club Admin' ? 'warning' : 'primary'}>
                        {currentClub.role === 'Club Admin' ? t('dashboard.roleAdmin') : t('dashboard.roleMember')}
                      </Badge>
                    )}
                  </div>
                  {currentClub.description && (
                    <p
                      data-testid="dashboard-club-description"
                      className="mt-2 max-w-2xl text-sm text-aurora-text-secondary leading-relaxed"
                    >
                      {currentClub.description}
                    </p>
                  )}
                </div>

                {isClubAdmin && (
                  <div className="flex items-center space-x-3 sm:self-start">
                    <Button variant="secondary" data-testid="dashboard-members-btn" onClick={() => navigateToSubView('members')}>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                      </svg>
                      <span>{t('members.title')}</span>
                    </Button>
                  </div>
                )}
              </div>

              {currentClub.role === 'Club Admin' && currentClub.inviteCode && (
                <InviteCodeCard
                  code={currentClub.inviteCode}
                  clubName={currentClub.name}
                  role={currentClub.role}
                  variant="overview"
                />
              )}
            </Card>
          )}

          {/* Personal widgets (INC-20, INC-21) */}
          {currentClub && (
            <section aria-label={t('widgets.title')} className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
              <MyTasksWidget
                tasks={clubTasks}
                memberId={member.memberId}
                isLoading={isLoadingTasks}
                isError={isTasksError}
                onRetry={() => void refetchTasks()}
                onOpenTask={setOpenTaskId}
                onOpenBoard={() => navigateToSubView('tasks')}
              />
              <NextEventsWidget
                events={clubEvents}
                isLoading={isLoadingEvents}
                isError={isEventsError}
                onRetry={() => void refetchEvents()}
                onOpenEvent={(event) => {
                  setCalendarFocusDate(new Date(event.startTimeUtc))
                  navigateToSubView('calendar')
                }}
                onOpenCalendar={() => {
                  setCalendarFocusDate(undefined)
                  navigateToSubView('calendar')
                }}
              />
            </section>
          )}

          {/* Modules Section */}
          <section aria-label="Club Modules" className="space-y-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-aurora-text">
                {t('dashboard.modules.title')}
              </h2>
              <p className="text-xs text-aurora-text-secondary">
                {t('dashboard.modules.subtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <ModuleCard
                accent="primary"
                icon="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
                title={t('dashboard.modules.calendarTitle')}
                description={t('dashboard.modules.calendarDesc')}
                action={{
                  label: t('calendar.openCalendar'),
                  testId: 'dashboard-calendar-btn',
                  onClick: () => {
                    setCalendarFocusDate(undefined)
                    navigateToSubView('calendar')
                  },
                }}
              />
              <ModuleCard
                accent="secondary"
                icon="M9 4.5v15m6-15v15m-10.5-15h15a2.25 2.25 0 012.25 2.25v10.5a2.25 2.25 0 01-2.25 2.25h-15A2.25 2.25 0 013 17.25V6.75A2.25 2.25 0 015.25 4.5z"
                title={t('dashboard.modules.tasksTitle')}
                description={t('dashboard.modules.tasksDesc')}
                action={{ label: t('tasks.openBoard'), testId: 'dashboard-tasks-btn', onClick: () => navigateToSubView('tasks') }}
              />
              <ModuleCard
                accent="success"
                icon="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0l-3-3m3 3l3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
                title={t('dashboard.modules.logisticsTitle')}
                description={t('dashboard.modules.logisticsDesc')}
                action={{ label: t('inventory.open'), testId: 'dashboard-inventory-btn', onClick: () => navigateToSubView('inventory') }}
              />
            </div>
          </section>
        </div>
      )}

      {/* Task window with its discussion (INC-39), opened from the board or from My tasks (INC-20). */}
      {currentClub && openTask && (subView === 'tasks' || subView === 'overview') && (
        <TaskDetailsModal
          clubId={currentClub.id}
          task={openTask}
          token={member.token}
          onClose={() => setOpenTaskId(null)}
        />
      )}
    </main>
  )
}
