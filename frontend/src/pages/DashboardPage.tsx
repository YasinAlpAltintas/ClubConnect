import { useCallback, useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { type AuthenticatedMember } from './LobbyPage'
import { type ClubDto, type InventoryItemDto, getMemberClubs, getClubDetails, getClubMembers, updateMemberRole, removeClubMember, getClubEvents, getClubTasks, assignClubTask, updateClubTaskStatus, getClubInventory, returnInventoryItem } from '../lib/api'
import { useActiveClub } from '../lib/useActiveClub'
import ClubSidebar, { SidebarMenuButton } from '../components/ClubSidebar'
import { readSidebarCollapsed, storeSidebarCollapsed } from '../lib/sidebarPreference'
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
import { Alert, AppHeader, Badge, Button, PageHeader, Spinner } from '../components/ui'
import InviteCodeCard from '../components/InviteCodeCard'
import SiteFooter from '../components/SiteFooter'
import OverviewStats from '../components/OverviewStats'
import ClubDetailsDialog from '../components/ClubDetailsDialog'
import ClubAvatar from '../components/ClubAvatar'
import UserMenu from '../components/UserMenu'

type DashboardSubView = 'overview' | 'members' | 'calendar' | 'tasks' | 'inventory'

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
  // Sidebar (INC-63): collapsed to icons on desktop (remembered), drawer on small screens.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  const [promotingMemberId, setPromotingMemberId] = useState<string | null>(null)
  const [promoteNotification, setPromoteNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null)
  const [removeNotification, setRemoveNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [demotingMemberId, setDemotingMemberId] = useState<string | null>(null)
  const [demoteNotification, setDemoteNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false)
  // INC-71: "Club details" for admins.
  const [isClubDetailsOpen, setIsClubDetailsOpen] = useState(false)
  // INC-75: a new task can start linked to an event; an existing task can be edited.
  const [newTaskEventId, setNewTaskEventId] = useState<string | undefined>(undefined)
  const [editTaskId, setEditTaskId] = useState<string | null>(null)
  // Event the calendar opens right away, e.g. from a task's event link (INC-75).
  const [focusEventId, setFocusEventId] = useState<string | undefined>(undefined)
  // Bumped on every request, so the same event opens again after it was closed.
  const [focusCount, setFocusCount] = useState(0)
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
    refetch: refetchClubs,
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
    refetch: refetchClubDetails,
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
    isSuccess: hasClubMembers,
  } = useQuery({
    queryKey: ['clubMembers', targetClubId, member.token],
    queryFn: () => getClubMembers(targetClubId!, member.token),
    // Admins need the member list on the task board, to pick an assignee (INC-37), and everywhere
    // for the member count on the club card in the sidebar (redesign).
    enabled: !!targetClubId && !!member.token && isClubAdmin,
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
    // The board needs the events too, to link tasks to them (INC-75).
    enabled: !!targetClubId && !!member.token && (subView === 'calendar' || subView === 'overview' || subView === 'tasks'),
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
    // The calendar lists the tasks linked to an event (INC-75).
    enabled: !!targetClubId && !!member.token && (subView === 'tasks' || subView === 'overview' || subView === 'calendar'),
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

  // INC-75: open a task's linked event in the calendar, at its month.
  const openEventInCalendar = (eventId: string) => {
    const linked = clubEvents.find((e) => e.id === eventId)
    setCalendarFocusDate(linked ? new Date(linked.startTimeUtc) : undefined)
    setFocusEventId(eventId)
    setFocusCount((n) => n + 1)
    setOpenTaskId(null)
    navigateToSubView('calendar')
  }

  const editTask = editTaskId ? clubTasks.find((task) => task.id === editTaskId) : undefined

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

  const userMenu = (
    <UserMenu displayName={member.displayName} email={member.email} onLogout={onLogout} logoutTestId="dashboard-logout-btn" />
  )

  if (isGeneralAccessDenied || isMembersAccessDenied) {
    return (
      <main className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text" data-testid="dashboard-access-denied">
        <AppHeader
          location={[
            { label: t('header.myClubs'), onClick: onNavigateToLobby, testId: 'back-to-lobby-btn' },
            { label: <Badge tone="danger">{t('dashboard.accessDenied')}</Badge> },
          ]}
          end={userMenu}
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
        location={[
          { label: t('header.myClubs'), onClick: onNavigateToLobby, testId: 'back-to-lobby-btn' },
          { label: currentClub?.name, testId: 'header-club-crumb' },
          ...(subView !== 'overview' ? [{ label: t(`${subViewTitleKey}.title`), testId: 'header-module-crumb' }] : []),
        ]}
        leading={<SidebarMenuButton open={drawerOpen} onClick={() => setDrawerOpen(true)} />}
        end={userMenu}
      />

      <div className="flex flex-1">
        <ClubSidebar
          clubs={clubs}
          activeClubId={targetClubId}
          activeClubName={currentClub?.name}
          onSelectClub={handleSelectClub}
          current={subView}
          isAdmin={isClubAdmin}
          onNavigate={(module) => {
            if (module === 'calendar') {
              setCalendarFocusDate(undefined)
              setFocusEventId(undefined)
            }
            navigateToSubView(module)
          }}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => {
            setSidebarCollapsed((previous) => {
              storeSidebarCollapsed(!previous)
              return !previous
            })
          }}
          drawerOpen={drawerOpen}
          onCloseDrawer={closeDrawer}
          memberCount={hasClubMembers ? clubMembers.length : undefined}
          inviteCode={isClubAdmin ? currentClub?.inviteCode : undefined}
          onOpenClubDetails={isClubAdmin ? () => setIsClubDetailsOpen(true) : undefined}
          token={member.token}
        />
        <div className="flex min-w-0 flex-1 flex-col">
        <div key={subView} className="flex min-w-0 flex-1 animate-page-enter flex-col">
          {/* Main Dashboard Body */}
          {subView === 'members' ? (
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8" data-testid="members-page">
              <PageHeader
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
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8" data-testid="calendar-page">
              <PageHeader
                title={t('calendar.title')}
                titleTestId="calendar-page-heading"
                // Redesign: the subtitle says how the calendar works.
                subtitle={currentClub && (isClubAdmin ? t('calendar.hintAdmin') : t('calendar.hintMember'))}
                subtitleTestId="calendar-page-subtitle"
              />

              <ClubCalendarGrid
                key={`${calendarFocusDate?.toISOString() ?? 'today'}-${focusEventId ?? ''}-${focusCount}`}
                initialDate={calendarFocusDate}
                initialEventId={focusEventId}
                tasks={clubTasks}
                currentMemberId={member.memberId}
                onOpenTask={setOpenTaskId}
                onAddTaskForEvent={(eventId) => {
                  setNewTaskEventId(eventId)
                  setIsCreateTaskOpen(true)
                }}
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
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8" data-testid="inventory-page">
              <PageHeader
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
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8" data-testid="tasks-page">
              <PageHeader
                title={t('tasks.title')}
                titleTestId="tasks-page-heading"
                subtitle={currentClub && t('tasks.subtitle', { clubName: currentClub.name })}
                subtitleTestId="tasks-page-subtitle"
                actions={
                  isClubAdmin ? (
                    <Button
                      data-testid="new-task-btn"
                      onClick={() => {
                        setNewTaskEventId(undefined)
                        setIsCreateTaskOpen(true)
                      }}
                    >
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

              <KanbanBoard
                tasks={clubTasks}
                isLoading={isLoadingTasks}
                isError={isTasksError}
                onRetry={() => void refetchTasks()}
                canManage={isClubAdmin}
                currentMemberId={member.memberId}
                members={clubMembers}
                onAssign={async (taskId, assigneeMemberIds) => {
                  await assignClubTask(currentClub!.id, taskId, assigneeMemberIds, member.token)
                  await refetchTasks()
                }}
                onStatusChange={async (taskId, status) => {
                  await updateClubTaskStatus(currentClub!.id, taskId, status, member.token)
                  await refetchTasks()
                }}
                onOpenTask={setOpenTaskId}
                onOpenEvent={openEventInCalendar}
              />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
              {/* Redesign: the club name is the page title, the role sits on the right. */}
              {currentClub && (
                <section aria-label="Club Overview" className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                  <ClubAvatar
                    clubId={currentClub.id}
                    name={currentClub.name}
                    colour={currentClub.colour}
                    logoVersion={currentClub.logoVersion}
                    token={member.token}
                    size="lg"
                    testId="dashboard-club-avatar"
                  />
                  <div className="min-w-0">
                    <h1
                      data-testid="dashboard-club-name"
                      className="text-2xl font-bold tracking-tight text-aurora-text [overflow-wrap:anywhere] sm:text-[28px] sm:leading-tight"
                    >
                      {currentClub.name}
                    </h1>
                    {currentClub.description && (
                      <p data-testid="dashboard-club-description" className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-aurora-text-secondary">
                        {currentClub.description}
                      </p>
                    )}
                    {/* INC-71: type, where the club meets, and how to reach it. */}
                    {(currentClub.type || currentClub.address || currentClub.contactEmail || currentClub.website) && (
                      <p data-testid="dashboard-club-meta" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-aurora-text-secondary">
                        {currentClub.type && <span>{t(`clubDetails.types.${currentClub.type}`)}</span>}
                        {currentClub.address && <span>{currentClub.address}</span>}
                        {currentClub.contactEmail && (
                          <a href={`mailto:${currentClub.contactEmail}`} className="text-aurora-link hover:underline">
                            {currentClub.contactEmail}
                          </a>
                        )}
                        {currentClub.website && (
                          <a href={currentClub.website} target="_blank" rel="noopener noreferrer" className="text-aurora-link hover:underline">
                            {currentClub.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                          </a>
                        )}
                      </p>
                    )}
                  </div>
                  </div>
                  {currentClub.role && (
                    <Badge data-testid="dashboard-role-badge" tone={currentClub.role === 'Club Admin' ? 'warning' : 'primary'} className="self-start">
                      {currentClub.role === 'Club Admin' ? t('dashboard.roleAdmin') : t('dashboard.roleMember')}
                    </Badge>
                  )}
                </section>
              )}

              {currentClub && (
                <OverviewStats
                  events={clubEvents}
                  tasks={clubTasks}
                  memberId={member.memberId}
                  members={isClubAdmin && hasClubMembers ? clubMembers : undefined}
                />
              )}

              {/* Personal widgets (INC-20, INC-21) */}
              {currentClub && (
                <section aria-label={t('widgets.title')} className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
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
                  <MyTasksWidget
                    tasks={clubTasks}
                    memberId={member.memberId}
                    isLoading={isLoadingTasks}
                    isError={isTasksError}
                    onRetry={() => void refetchTasks()}
                    onOpenTask={setOpenTaskId}
                    onOpenBoard={() => navigateToSubView('tasks')}
                  />
                </section>
              )}

            </div>
          )}
        </div>
        <SiteFooter variant="app" />
        </div>
      </div>

      {isClubDetailsOpen && currentClub && (
        <ClubDetailsDialog
          club={currentClub}
          token={member.token}
          onClose={() => setIsClubDetailsOpen(false)}
          onSaved={() => {
            setIsClubDetailsOpen(false)
            void refetchClubs()
            void refetchClubDetails()
          }}
        />
      )}

      {/* Task window with its discussion (INC-39), opened from the board or from My tasks (INC-20). */}
      {currentClub && openTask && (subView === 'tasks' || subView === 'overview' || subView === 'calendar') && (
        <TaskDetailsModal
          clubId={currentClub.id}
          task={openTask}
          clubName={currentClub.name}
          token={member.token}
          currentMemberId={member.memberId}
          onEdit={
            isClubAdmin
              ? () => {
                  setEditTaskId(openTask.id)
                  setOpenTaskId(null)
                }
              : undefined
          }
          onOpenEvent={openEventInCalendar}
          onClose={() => setOpenTaskId(null)}
          isAdmin={isClubAdmin}
        />
      )}

      {/* New task (INC-37), optionally for an event, or editing a task (INC-75). */}
      {currentClub && (isCreateTaskOpen || editTask) && (
        <CreateTaskModal
          key={editTask?.id ?? `new-${newTaskEventId ?? ''}`}
          clubId={currentClub.id}
          token={member.token}
          members={clubMembers}
          events={clubEvents}
          initialEventId={newTaskEventId}
          task={editTask}
          onClose={() => {
            setIsCreateTaskOpen(false)
            setEditTaskId(null)
          }}
          onCreated={async (task) => {
            const fromEvent = !editTask && newTaskEventId
            setIsCreateTaskOpen(false)
            setEditTaskId(null)
            if (!editTask) {
              setTaskCreatedNotice(t('tasks.created', { title: task.title }))
              setTimeout(() => setTaskCreatedNotice(null), 4000)
            }
            await refetchTasks()
            // Back to the event, which now lists the new task.
            if (fromEvent) openEventInCalendar(newTaskEventId)
          }}
        />
      )}
    </main>
  )
}
