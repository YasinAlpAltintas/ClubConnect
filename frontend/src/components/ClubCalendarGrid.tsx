import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { type ClubEventDto, type ClubTaskDto, createClubEvent, updateClubEvent, setEventRsvp, isAssignedTo, taskAssignees } from '../lib/api'
import { Alert, Badge, Button, Card, ItemKindLabel, Modal, Spinner, itemKindEdge } from './ui'
import CalendarWeekView, { weekDays } from './CalendarWeekView'
import EventPlaceFields from './EventPlaceFields'
import OnlineIcon from './OnlineIcon'
import AttachmentsSection, { type AttachmentsSectionProps } from './AttachmentsSection'
import { isHttpsUrl, isOnline, meetingService, type EventMode } from '../lib/meetingLinks'

// Shared styles for the event form fields (create and edit dialogs).
const FIELD_CLASS =
  'w-full rounded-xl bg-aurora-elevated px-3.5 py-2 text-xs text-aurora-text ring-1 ring-aurora-border placeholder:text-aurora-text-muted focus:ring-2 focus:ring-aurora-primary focus:outline-hidden'
const LABEL_CLASS = 'block text-xs font-semibold text-aurora-text mb-1'

/** What the calendar shows (INC-85). Recurring items get their own switch with INC-86. */
export interface CalendarFilters {
  events: boolean
  tasks: boolean
}

/** Filters are remembered per member on this device (INC-85), e.g. `clubconnect_calendar_filters:<memberId>`. */
export function calendarFiltersKey(memberId?: string): string {
  return `clubconnect_calendar_filters${memberId ? `:${memberId}` : ''}`
}

/** The INC-76 "Show tasks" switch, read once so its choice carries over. */
const LEGACY_SHOW_TASKS_KEY = 'clubconnect_calendar_show_tasks'

function readFilters(memberId?: string): CalendarFilters {
  try {
    const stored = localStorage.getItem(calendarFiltersKey(memberId))
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<CalendarFilters>
      return { events: parsed.events !== false, tasks: parsed.tasks !== false }
    }
    return { events: true, tasks: localStorage.getItem(LEGACY_SHOW_TASKS_KEY) !== 'false' }
  } catch {
    return { events: true, tasks: true }
  }
}

export type CalendarView = 'month' | 'week'

/** The Month / Week choice, remembered per member on this device (INC-90). */
export function calendarViewKey(memberId?: string): string {
  return `clubconnect_calendar_view${memberId ? `:${memberId}` : ''}`
}

function readView(memberId?: string): CalendarView {
  try {
    return localStorage.getItem(calendarViewKey(memberId)) === 'week' ? 'week' : 'month'
  } catch {
    return 'month'
  }
}

/** At most this many items (events and tasks together) are listed in one day cell. */
const ITEMS_PER_DAY = 3

/** Small calendar icon on a task that belongs to an event (INC-91). */
function EventLinkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={className} aria-hidden="true">
      <rect x="1.5" y="2.5" width="9" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M1.5 5h9M4 1.5v2M8 1.5v2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

/** The task status icon: an open circle for To Do, a half-filled one for In Progress (INC-76). */
function TaskStatusIcon({ status, className }: { status: ClubTaskDto['status']; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={className} aria-hidden="true">
      <circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {status === 'in_progress' && <path d="M6 1.5 A4.5 4.5 0 0 1 6 10.5 Z" fill="currentColor" />}
    </svg>
  )
}

export interface ClubCalendarGridProps {
  events: ClubEventDto[]
  isLoading?: boolean
  isError?: boolean
  errorMessage?: string
  onRetry?: () => void
  clubName: string
  clubId?: string
  token?: string
  isAdmin?: boolean
  initialDate?: Date
  /** Opens this event right away, e.g. from a task's event link (INC-75). */
  initialEventId?: string
  /** The club's tasks; the event window lists the ones linked to it (INC-75). */
  tasks?: ClubTaskDto[]
  /** Opens a linked task (INC-75). */
  onOpenTask?: (taskId: string) => void
  /** Shown to admins in the event window: creates a task linked to this event (INC-75). */
  onAddTaskForEvent?: (eventId: string) => void
  /** The logged-in member, to tag their own tasks with "You" (INC-89). */
  currentMemberId?: string
  onSelectEvent?: (event: ClubEventDto) => void
  onEventCreated?: (event: ClubEventDto) => void
  onEventUpdated?: (event: ClubEventDto) => void
  onEventRsvp?: (event: ClubEventDto) => void
  createEventFn?: typeof createClubEvent
  updateEventFn?: typeof updateClubEvent
  rsvpEventFn?: typeof setEventRsvp
  /** For tests: replace the attachment API calls (INC-109). */
  attachmentsApi?: AttachmentsSectionProps['api']
}

export default function ClubCalendarGrid({
  events,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  clubName,
  clubId,
  token,
  isAdmin = false,
  initialDate,
  initialEventId,
  tasks,
  onOpenTask,
  onAddTaskForEvent,
  currentMemberId,
  onSelectEvent,
  onEventCreated,
  onEventUpdated,
  onEventRsvp,
  createEventFn = createClubEvent,
  updateEventFn = updateClubEvent,
  rsvpEventFn = setEventRsvp,
  attachmentsApi,
}: ClubCalendarGridProps) {
  const { t, i18n } = useTranslation()
  const [currentDate, setCurrentDate] = useState<Date>(() => initialDate ?? new Date())
  const [selectedEvent, setSelectedEvent] = useState<ClubEventDto | null>(
    () => (initialEventId ? events.find((e) => e.id === initialEventId) ?? null : null),
  )

  // INC-24: Schedule New Event state
  const [isNewEventModalOpen, setIsNewEventModalOpen] = useState(false)
  const [eventTitle, setEventTitle] = useState('')
  const [eventDescription, setEventDescription] = useState('')
  const [eventLocation, setEventLocation] = useState('')
  const [eventMode, setEventMode] = useState<EventMode>('on_site')
  const [eventLink, setEventLink] = useState('')
  const [eventStartTime, setEventStartTime] = useState('')
  const [eventEndTime, setEventEndTime] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  // INC-25: Edit Event state
  const [isEditingEvent, setIsEditingEvent] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [editMode, setEditMode] = useState<EventMode>('on_site')
  const [editLink, setEditLink] = useState('')
  const [editStartTime, setEditStartTime] = useState('')
  const [editEndTime, setEditEndTime] = useState('')
  const [editFormError, setEditFormError] = useState<string | null>(null)
  const [isEditSubmitting, setIsEditSubmitting] = useState(false)

  // INC-26: RSVP state
  const [isRsvpSubmitting, setIsRsvpSubmitting] = useState(false)
  const [rsvpError, setRsvpError] = useState<string | null>(null)

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth() // 0-indexed (0 = Jan, 11 = Dec)

  const monthName = useMemo(() => {
    const locale = i18n.language === 'nl' || i18n.language === 'nl-BE' ? 'nl-BE' : 'en-US'
    return currentDate.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  }, [currentDate, i18n.language])

  // INC-90: Month or Week; Previous and Next move one month or one week.
  const [view, setView] = useState<CalendarView>(() => readView(currentMemberId))
  function changeView(next: CalendarView) {
    setView(next)
    try {
      localStorage.setItem(calendarViewKey(currentMemberId), next)
    } catch {
      // Storage can be unavailable (private mode); the view still changes for this visit.
    }
  }
  const days = useMemo(() => weekDays(currentDate), [currentDate])
  const weekRange = useMemo(() => {
    const locale = i18n.language === 'nl' || i18n.language === 'nl-BE' ? 'nl-BE' : 'en-GB'
    const first = days[0].date
    const last = days[6].date
    const sameMonth = first.getMonth() === last.getMonth()
    const from = first.toLocaleDateString(locale, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })
    const to = last.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
    return `${from} – ${to}`
  }, [days, i18n.language])

  function handlePrevMonth() {
    setCurrentDate((prev) =>
      view === 'week'
        ? new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() - 7)
        : new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
    )
  }

  function handleNextMonth() {
    setCurrentDate((prev) =>
      view === 'week'
        ? new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 7)
        : new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
    )
  }

  function handleToday() {
    setCurrentDate(new Date())
  }

  function openCreateModal(dateStr?: string, hour?: number) {
    if (!isAdmin) return
    const targetDate = dateStr ?? `${year}-${String(month + 1).padStart(2, '0')}-01`
    const pad = (n: number) => String(n).padStart(2, '0')
    setEventTitle('')
    setEventDescription('')
    setEventLocation('')
    setEventMode('on_site')
    setEventLink('')
    // INC-90: a click on an hour in the week view fills in that time, for one hour.
    setEventStartTime(hour === undefined ? `${targetDate}T18:00` : `${targetDate}T${pad(hour)}:00`)
    setEventEndTime(hour === undefined ? `${targetDate}T20:00` : `${targetDate}T${pad(Math.min(hour + 1, 23))}:${hour + 1 > 23 ? '59' : '00'}`)
    setFormError(null)
    setIsNewEventModalOpen(true)
  }

  function closeCreateModal() {
    setIsNewEventModalOpen(false)
    setFormError(null)
  }

  async function handleCreateEventSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)

    const trimmedTitle = eventTitle.trim()
    if (!trimmedTitle) {
      setFormError(t('calendar.newEvent.errors.titleRequired', 'Event title is required.'))
      return
    }

    if (trimmedTitle.length > 100) {
      setFormError(t('calendar.newEvent.errors.titleTooLong', 'Event title cannot exceed 100 characters.'))
      return
    }

    if (!eventStartTime || !eventEndTime) {
      setFormError(t('calendar.newEvent.errors.datesInvalid', 'End time must be after start time.'))
      return
    }

    const start = new Date(eventStartTime)
    const end = new Date(eventEndTime)

    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      setFormError(t('calendar.newEvent.errors.datesInvalid', 'End time must be after start time.'))
      return
    }

    // INC-108: an online event needs a full https meeting link.
    if (isOnline(eventMode) && !isHttpsUrl(eventLink)) {
      setFormError(eventLink.trim() ? t('calendar.format.errors.linkInvalid') : t('calendar.format.errors.linkRequired'))
      return
    }

    if (!clubId) {
      setFormError('Missing club identifier.')
      return
    }

    setIsSubmitting(true)
    try {
      const created = await createEventFn(
        clubId,
        {
          title: trimmedTitle,
          description: eventDescription.trim() || undefined,
          location: eventMode === 'online' ? undefined : eventLocation.trim() || undefined,
          mode: eventMode,
          onlineUrl: isOnline(eventMode) ? eventLink.trim() : undefined,
          startTimeUtc: start.toISOString(),
          endTimeUtc: end.toISOString(),
        },
        token,
      )

      closeCreateModal()
      setSuccessBanner(t('calendar.newEvent.successNotice', { title: created.title, defaultValue: `Event "${created.title}" successfully scheduled!` }))
      setTimeout(() => setSuccessBanner(null), 4000)
      onEventCreated?.(created)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('calendar.newEvent.errors.generic', 'Failed to schedule event.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  // Construct 35 or 42 grid cells (weeks starting on Monday = index 0)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1)
    const lastDayOfMonth = new Date(year, month + 1, 0)
    const daysInMonth = lastDayOfMonth.getDate()

    // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat
    // Convert to Monday = 0: (day + 6) % 7
    const startDayIndex = (firstDayOfMonth.getDay() + 6) % 7

    const cells: Array<{
      date: Date
      dateString: string
      isCurrentMonth: boolean
      isToday: boolean
      dayNumber: number
    }> = []

    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

    // Trailing days from previous month
    const prevMonthLastDay = new Date(year, month, 0).getDate()
    for (let i = startDayIndex - 1; i >= 0; i--) {
      const d = prevMonthLastDay - i
      const cellDate = new Date(year, month - 1, d)
      const dateStr = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      cells.push({
        date: cellDate,
        dateString: dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        dayNumber: d,
      })
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const cellDate = new Date(year, month, d)
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      cells.push({
        date: cellDate,
        dateString: dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        dayNumber: d,
      })
    }

    // Leading days from next month to complete the row (grid multiple of 7, up to 35 or 42)
    const totalCells = cells.length <= 35 ? 35 : 42
    const remaining = totalCells - cells.length
    for (let d = 1; d <= remaining; d++) {
      const cellDate = new Date(year, month + 1, d)
      const dateStr = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      cells.push({
        date: cellDate,
        dateString: dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        dayNumber: d,
      })
    }

    return cells
  }, [year, month])

  // INC-85: show or hide events and tasks right away; remembered per member on this device.
  const [filters, setFilters] = useState<CalendarFilters>(() => readFilters(currentMemberId))
  function updateFilters(next: CalendarFilters) {
    setFilters(next)
    try {
      localStorage.setItem(calendarFiltersKey(currentMemberId), JSON.stringify(next))
    } catch {
      // Storage can be unavailable (private mode); the filters still work for this visit.
    }
  }
  const showTasks = Boolean(tasks) && filters.tasks
  const nothingShown = !filters.events && !showTasks

  // INC-91: done/total of the tasks linked to each event, and the event whose links are highlighted.
  const eventProgress = useMemo(() => {
    const map = new Map<string, { done: number; total: number }>()
    for (const task of tasks ?? []) {
      if (!task.eventId) continue
      const p = map.get(task.eventId) ?? { done: 0, total: 0 }
      map.set(task.eventId, { done: p.done + (task.status === 'done' ? 1 : 0), total: p.total + 1 })
    }
    return map
  }, [tasks])
  const [highlightEventId, setHighlightEventId] = useState<string | null>(null)
  const highlightProps = (eventId: string | null | undefined) =>
    eventId
      ? {
          onMouseEnter: () => setHighlightEventId(eventId),
          onMouseLeave: () => setHighlightEventId(null),
          onFocus: () => setHighlightEventId(eventId),
          onBlur: () => setHighlightEventId(null),
        }
      : {}

  const tasksByDate = useMemo(() => {
    const map = new Map<string, ClubTaskDto[]>()
    if (!tasks || !showTasks) return map
    for (const task of tasks) {
      if (!task.dueDate || task.status === 'done') continue
      map.set(task.dueDate, [...(map.get(task.dueDate) ?? []), task])
    }
    return map
  }, [tasks, showTasks])

  // Map events to date string (YYYY-MM-DD in local/UTC date)
  const eventsByDate = useMemo(() => {
    const map = new Map<string, ClubEventDto[]>()
    for (const evt of events) {
      const d = new Date(evt.startTimeUtc)
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const existing = map.get(dateStr) ?? []
      existing.push(evt)
      map.set(dateStr, existing)
    }
    return map
  }, [events])

  const totalMonthEvents = useMemo(() => {
    let count = 0
    for (const cell of calendarCells) {
      if (cell.isCurrentMonth) {
        count += (eventsByDate.get(cell.dateString) ?? []).length
      }
    }
    return count
  }, [calendarCells, eventsByDate])

  const totalWeekEvents = useMemo(
    () => days.reduce((count, day) => count + (eventsByDate.get(day.dateString) ?? []).length, 0),
    [days, eventsByDate],
  )

  function formatTime(isoString: string): string {
    const d = new Date(isoString)
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  }

  function handleEventClick(event: ClubEventDto, e: React.MouseEvent) {
    e.stopPropagation()
    setSelectedEvent(event)
    setIsEditingEvent(false)
    setEditFormError(null)
    setRsvpError(null)
    onSelectEvent?.(event)
  }

  async function handleToggleRsvp() {
    if (!clubId || !selectedEvent) return
    setIsRsvpSubmitting(true)
    setRsvpError(null)

    const nextIsAttending = !selectedEvent.isAttending

    try {
      const runner = rsvpEventFn || setEventRsvp
      const updated = await runner(clubId, selectedEvent.id, nextIsAttending, token)
      setSelectedEvent(updated)
      setSuccessBanner(
        nextIsAttending
          ? t('calendar.rsvp.successAttending', 'You are now attending this event!')
          : t('calendar.rsvp.successCancelled', 'You have cancelled your attendance.')
      )
      setTimeout(() => setSuccessBanner(null), 4000)
      onEventRsvp?.(updated)
      onEventUpdated?.(updated)
    } catch (err) {
      setRsvpError(err instanceof Error ? err.message : t('calendar.rsvp.error', 'Failed to update RSVP. Please try again.'))
    } finally {
      setIsRsvpSubmitting(false)
    }
  }

  function toDateTimeLocalValue(isoString: string): string {
    const d = new Date(isoString)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  function handleStartEdit() {
    if (!selectedEvent) return
    setEditTitle(selectedEvent.title)
    setEditDescription(selectedEvent.description || '')
    setEditLocation(selectedEvent.location || '')
    setEditMode(selectedEvent.mode ?? 'on_site')
    setEditLink(selectedEvent.onlineUrl || '')
    setEditStartTime(toDateTimeLocalValue(selectedEvent.startTimeUtc))
    setEditEndTime(toDateTimeLocalValue(selectedEvent.endTimeUtc))
    setEditFormError(null)
    setIsEditingEvent(true)
  }

  function handleCancelEdit() {
    setIsEditingEvent(false)
    setEditFormError(null)
  }

  async function handleEditEventSubmit(e: React.FormEvent) {
    e.preventDefault()
    setEditFormError(null)

    const trimmedTitle = editTitle.trim()
    if (!trimmedTitle) {
      setEditFormError(t('calendar.eventDetails.errors.titleRequired', 'Event title is required.'))
      return
    }

    if (trimmedTitle.length > 100) {
      setEditFormError(t('calendar.eventDetails.errors.titleTooLong', 'Event title cannot exceed 100 characters.'))
      return
    }

    if (!editStartTime || !editEndTime) {
      setEditFormError(t('calendar.eventDetails.errors.datesInvalid', 'End time must be after start time.'))
      return
    }

    const start = new Date(editStartTime)
    const end = new Date(editEndTime)

    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      setEditFormError(t('calendar.eventDetails.errors.datesInvalid', 'End time must be after start time.'))
      return
    }

    if (isOnline(editMode) && !isHttpsUrl(editLink)) {
      setEditFormError(editLink.trim() ? t('calendar.format.errors.linkInvalid') : t('calendar.format.errors.linkRequired'))
      return
    }

    if (!clubId || !selectedEvent) {
      setEditFormError('Missing club or event identifier.')
      return
    }

    setIsEditSubmitting(true)

    try {
      const runner = updateEventFn || updateClubEvent
      const updated = await runner(
        clubId,
        selectedEvent.id,
        {
          title: trimmedTitle,
          description: editDescription.trim() || undefined,
          location: editMode === 'online' ? undefined : editLocation.trim() || undefined,
          mode: editMode,
          onlineUrl: isOnline(editMode) ? editLink.trim() : undefined,
          startTimeUtc: start.toISOString(),
          endTimeUtc: end.toISOString(),
        },
        token,
      )

      setSelectedEvent(null)
      setIsEditingEvent(false)
      setSuccessBanner(t('calendar.eventDetails.editSuccessNotice', { title: updated.title, defaultValue: `Event details for "${updated.title}" updated successfully!` }))
      setTimeout(() => setSuccessBanner(null), 4000)
      onEventUpdated?.(updated)
    } catch (err) {
      setEditFormError(err instanceof Error ? err.message : t('calendar.eventDetails.errors.generic', 'Failed to update event details.'))
    } finally {
      setIsEditSubmitting(false)
    }
  }

  // One task item, used by the month and the week view (INC-76, INC-89, INC-91).
  function renderTaskChip(task: ClubTaskDto) {
    const mine = isAssignedTo(task, currentMemberId)
    const statusLabel = t(`tasks.columns.${task.status}`)
    return (
      <button
        key={task.id}
        type="button"
        data-testid={`calendar-task-${task.id}`}
        data-kind="task"
        data-status={task.status}
        data-highlighted={task.eventId && highlightEventId === task.eventId ? 'true' : undefined}
        {...highlightProps(task.eventId)}
        disabled={!onOpenTask}
        onClick={(e) => {
          e.stopPropagation()
          onOpenTask?.(task.id)
        }}
        title={t('calendar.taskItem', { title: task.title, status: statusLabel })}
        className={`flex w-full flex-col gap-0.5 rounded-md bg-aurora-surface px-1.5 py-1 text-left text-[11px] leading-tight font-medium text-aurora-task enabled:cursor-pointer enabled:hover:bg-aurora-task/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-task ${
          task.eventId && highlightEventId === task.eventId ? 'ring-2 ring-aurora-event' : 'ring-1 ring-aurora-task'
        }`}
      >
        <span className="flex w-full items-center gap-1">
        <TaskStatusIcon status={task.status} className="h-3 w-3 shrink-0 text-aurora-task" />
        <span className="sr-only">{statusLabel}:</span>
        {task.eventId && (
          <span
            data-testid="calendar-task-event-icon"
            title={t('calendar.linkedEvent', { title: task.eventTitle ?? '' })}
            className="shrink-0 text-aurora-event"
          >
            <EventLinkIcon className="h-3 w-3" />
            <span className="sr-only">{t('calendar.linkedEvent', { title: task.eventTitle ?? '' })}</span>
          </span>
        )}
        {mine && (
          <span
            data-testid="calendar-task-you"
            className="shrink-0 rounded-full bg-aurora-primary px-1 text-[9px] font-bold text-aurora-on-accent"
          >
            {t('tasks.assignees.you')}
          </span>
        )}
        </span>
        <span className="block w-full truncate">{task.title}</span>
      </button>
    )
  }

  // One event block in the week view (INC-90), with the same counter and highlight as the month view (INC-91).
  function renderWeekEvent(evt: ClubEventDto, style: React.CSSProperties) {
    const progress = eventProgress.get(evt.id)
    const highlighted = Boolean(progress) && highlightEventId === evt.id
    return (
      <button
        type="button"
        data-testid={`calendar-event-${evt.id}`}
        data-kind="event"
        data-highlighted={highlighted ? 'true' : undefined}
        {...(progress ? highlightProps(evt.id) : {})}
        onClick={(e) => handleEventClick(evt, e)}
        title={`${evt.title} (${formatTime(evt.startTimeUtc)}–${formatTime(evt.endTimeUtc)})`}
        style={style}
        className={`z-10 flex cursor-pointer flex-col overflow-hidden rounded-md border-l-[3px] border-aurora-event bg-aurora-surface bg-linear-to-r from-aurora-event/15 to-aurora-event/15 px-1.5 py-1 text-left text-[11px] leading-tight text-aurora-event transition-colors hover:from-aurora-event/25 hover:to-aurora-event/25 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-event ${
          highlighted ? 'ring-2 ring-aurora-text ring-offset-1 ring-offset-aurora-surface' : ''
        }`}
      >
        <span className="flex w-full items-center gap-1">
          <span className="min-w-0 truncate font-semibold">{evt.title}</span>
          {isOnline(evt.mode) && <OnlineIcon />}
          {evt.isAttending && (
            <span className="text-[10px] font-bold" title={t('calendar.rsvp.youAreAttending', "You're attending")}>
              ✓
            </span>
          )}
          {progress && (
            <span
              data-testid={`calendar-event-progress-${evt.id}`}
              aria-label={t('calendar.eventProgress', { done: progress.done, total: progress.total })}
              className="ml-auto shrink-0 rounded bg-aurora-task/10 px-1 text-[10px] font-bold tabular-nums text-aurora-task"
            >
              {progress.done}/{progress.total}
            </span>
          )}
        </span>
        <span className="tabular-nums opacity-90">
          {formatTime(evt.startTimeUtc)}–{formatTime(evt.endTimeUtc)}
        </span>
      </button>
    )
  }

  const weekdays = [
    t('calendar.weekdays.mon', 'Mon'),
    t('calendar.weekdays.tue', 'Tue'),
    t('calendar.weekdays.wed', 'Wed'),
    t('calendar.weekdays.thu', 'Thu'),
    t('calendar.weekdays.fri', 'Fri'),
    t('calendar.weekdays.sat', 'Sat'),
    t('calendar.weekdays.sun', 'Sun'),
  ]

  return (
    // Redesign: a filter panel on the left (it doubles as the legend), the calendar on the right.
    <section
      data-testid="club-calendar-section"
      aria-label={t('calendar.title', 'Club Calendar')}
      className="grid grid-cols-1 items-start gap-4 text-aurora-text lg:grid-cols-[220px_minmax(0,1fr)]"
    >
      <Card padding="md" className="lg:sticky lg:top-20">
          {/* INC-85: what to show; the checkboxes double as the legend (INC-91). */}
          <fieldset data-testid="calendar-filters" className="flex flex-col gap-2.5 text-sm text-aurora-text-secondary">
            <legend className="mb-2 text-xs font-medium text-aurora-text-secondary">{t('calendar.filters.show')}</legend>
            <label className="flex cursor-pointer items-center gap-2.5 text-aurora-text">
              <input
                type="checkbox"
                data-testid="calendar-filter-events"
                checked={filters.events}
                onChange={() => updateFilters({ ...filters, events: !filters.events })}
                className="h-4 w-4 accent-aurora-event"
              />
              <span aria-hidden="true" className="block h-3 w-4 rounded-sm border-l-[3px] border-aurora-event bg-aurora-event/15" />
              {t('calendar.filters.events')}
            </label>
            {tasks && (
              <label className="flex cursor-pointer items-center gap-2.5 text-aurora-text">
                <input
                  type="checkbox"
                  data-testid="calendar-filter-tasks"
                  checked={filters.tasks}
                  onChange={() => updateFilters({ ...filters, tasks: !filters.tasks })}
                  className="h-4 w-4 accent-aurora-task"
                />
                <TaskStatusIcon status="todo" className="h-3 w-3 text-aurora-task" />
                {t('calendar.filters.tasks')}
              </label>
            )}
            {tasks && filters.tasks && (
              <dl data-testid="calendar-legend" className="mt-1 flex flex-col gap-2 border-t border-aurora-border pt-3 text-xs">
                <div className="flex items-center gap-2">
                  <dt><TaskStatusIcon status="in_progress" className="h-3 w-3 text-aurora-task" /></dt>
                  <dd>{t('calendar.legend.inProgress')}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <dt><EventLinkIcon className="h-3 w-3 text-aurora-event" /></dt>
                  <dd>{t('calendar.legend.linked')}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <dt className="font-bold tabular-nums text-aurora-text">1/3</dt>
                  <dd>{t('calendar.legend.progress')}</dd>
                </div>
                <p className="text-aurora-text-muted">{t('calendar.legend.hint')}</p>
              </dl>
            )}
          </fieldset>
      </Card>

    <Card className="min-w-0 text-aurora-text">
      {/* Success Notification Banner */}
      {successBanner && (
        <Alert
          tone="success"
          data-testid="calendar-success-banner"
          onDismiss={() => setSuccessBanner(null)}
          className="mb-4"
        >
          {successBanner}
        </Alert>
      )}

      {/* Calendar Header with Controls */}
      <header className="flex flex-col gap-4 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center space-x-3">
            <h2
              data-testid="calendar-month-heading"
              className="text-xl font-bold tracking-tight text-aurora-text first-letter:uppercase"
            >
              {view === 'week' ? weekRange : monthName}
            </h2>
            <Badge tone="primary" data-testid="calendar-event-count">
              {view === 'week'
                ? t('calendar.week.eventCount', { count: totalWeekEvents })
                : totalMonthEvents === 1
                  ? t('calendar.eventCount_one', '1 event this month')
                  : t('calendar.eventCount_other', '{{count}} events this month', { count: totalMonthEvents })}
            </Badge>
          </div>
        </div>

        {/* Navigation & Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button size="sm" data-testid="calendar-new-event-btn" onClick={() => openCreateModal()}>
              {t('calendar.newEvent.button', 'New Event')}
            </Button>
          )}

          {/* INC-90: Month / Week */}
          <div role="group" aria-label={t('calendar.view.label')} className="inline-flex rounded-xl bg-aurora-elevated p-0.5 ring-1 ring-aurora-border">
            {(['month', 'week'] as const).map((option) => (
              <button
                key={option}
                type="button"
                data-testid={`calendar-view-${option}`}
                aria-pressed={view === option}
                onClick={() => changeView(option)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-primary ${
                  view === option ? 'bg-aurora-surface text-aurora-text shadow-aurora-1' : 'text-aurora-text-secondary hover:text-aurora-text'
                }`}
              >
                {t(`calendar.view.${option}`)}
              </button>
            ))}
          </div>


          <div className="inline-flex items-stretch rounded-xl bg-aurora-elevated p-0.5 ring-1 ring-aurora-border">
            <button
              type="button"
              data-testid="calendar-prev-btn"
              onClick={handlePrevMonth}
              aria-label={view === 'week' ? t('calendar.week.prev') : t('calendar.prevMonth', 'Previous Month')}
              className="btn-tactile rounded-lg p-1.5 text-aurora-text-secondary hover:text-aurora-text hover:bg-aurora-surface cursor-pointer transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              data-testid="calendar-today-btn"
              onClick={handleToday}
              className="cursor-pointer rounded-lg px-2.5 text-xs font-semibold text-aurora-text-secondary transition-colors hover:bg-aurora-surface hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-primary"
            >
              {t('calendar.today', 'Today')}
            </button>
            <button
              type="button"
              data-testid="calendar-next-btn"
              onClick={handleNextMonth}
              aria-label={view === 'week' ? t('calendar.week.next') : t('calendar.nextMonth', 'Next Month')}
              className="btn-tactile rounded-lg p-1.5 text-aurora-text-secondary hover:text-aurora-text hover:bg-aurora-surface cursor-pointer transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      </header>


      {nothingShown && (
        <Alert tone="info" data-testid="calendar-all-hidden" className="mt-3">
          <span>{t('calendar.filters.allHidden')}</span>{' '}
          <button
            type="button"
            data-testid="calendar-show-all"
            onClick={() => updateFilters({ events: true, tasks: true })}
            className="cursor-pointer font-semibold text-aurora-link underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
          >
            {t('calendar.filters.showAll')}
          </button>
        </Alert>
      )}

      {/* Loading & Error States */}
      {isLoading && (
        <div data-testid="calendar-loading-spinner" className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      )}

      {isError && (
        <div data-testid="calendar-error-banner" className="py-12 text-center">
          <p className="text-sm font-medium text-aurora-danger-bright">
            {errorMessage || t('calendar.errorMessage', 'Failed to retrieve club events.')}
          </p>
          {onRetry && (
            <Button data-testid="calendar-retry-btn" onClick={onRetry} className="mt-4">
              {t('common.retry', 'Retry')}
            </Button>
          )}
        </div>
      )}

      {!isLoading && !isError && view === 'week' && (
        <CalendarWeekView
          days={days}
          eventsByDate={eventsByDate}
          tasksByDate={tasksByDate}
          showEvents={filters.events}
          showTasks={showTasks}
          isAdmin={isAdmin}
          onSlotClick={(dateString, hour) => openCreateModal(dateString, hour)}
          renderEvent={renderWeekEvent}
          renderTask={renderTaskChip}
        />
      )}

      {!isLoading && !isError && view === 'month' && (
        <>
          {/* Weekday Column Headers */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 pt-4 pb-2 text-center">
            {weekdays.map((dayName, idx) => (
              <div
                key={idx}
                data-testid={`calendar-weekday-${idx}`}
                className="py-1 text-xs font-semibold text-aurora-text-secondary"
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Monthly Day Grid */}
          <div
            data-testid="calendar-grid"
            className="grid grid-cols-7 gap-1 sm:gap-2 auto-rows-fr"
          >
            {calendarCells.map((cell) => {
              const dayEvents = filters.events ? (eventsByDate.get(cell.dateString) ?? []) : []
              const dayTasks = tasksByDate.get(cell.dateString) ?? []
              // Events first, then tasks, together at most ITEMS_PER_DAY.
              const shownEvents = dayEvents.slice(0, ITEMS_PER_DAY)
              const shownTasks = dayTasks.slice(0, ITEMS_PER_DAY - shownEvents.length)
              const hiddenCount = dayEvents.length + dayTasks.length - shownEvents.length - shownTasks.length
              return (
                <div
                  key={cell.dateString}
                  data-testid={`calendar-day-${cell.dateString}`}
                  onClick={() => isAdmin && openCreateModal(cell.dateString)}
                  title={isAdmin ? t('calendar.newEvent.clickDatePrompt', 'Click date to schedule') : undefined}
                  className={`min-h-[85px] sm:min-h-[105px] flex flex-col justify-between rounded-xl p-2 transition-[background-color,box-shadow] duration-150 ring-1 ${
                    cell.isCurrentMonth
                      ? 'bg-aurora-surface text-aurora-text ring-aurora-border/80'
                      : 'bg-aurora-surface/30 text-aurora-text-muted opacity-40 ring-aurora-border/40'
                  } ${cell.isToday ? 'ring-2 ring-aurora-primary bg-aurora-primary/5' : ''} ${
                    isAdmin ? 'cursor-pointer hover:ring-aurora-primary/60 hover:bg-aurora-elevated/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold rounded-full h-6 w-6 flex items-center justify-center ${
                        cell.isToday
                          ? 'bg-aurora-primary text-aurora-on-accent font-bold'
                          : 'text-aurora-text'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                  </div>

                  {/* Events Container */}
                  <div className="mt-1 space-y-1 flex-1 overflow-hidden">
                    {shownEvents.map((evt) => {
                      const progress = eventProgress.get(evt.id)
                      const highlighted = Boolean(progress) && highlightEventId === evt.id
                      return (
                      <button
                        key={evt.id}
                        type="button"
                        data-testid={`calendar-event-${evt.id}`}
                        onClick={(e) => handleEventClick(evt, e)}
                        data-kind="event"
                        data-highlighted={highlighted ? 'true' : undefined}
                        {...(progress ? highlightProps(evt.id) : {})}
                        className={`btn-tactile flex w-full flex-col text-left rounded-md border-l-[3px] border-aurora-event bg-aurora-event/10 px-1.5 py-1 text-[11px] leading-tight font-medium text-aurora-event hover:bg-aurora-event/20 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-event ${
                          highlighted ? 'ring-2 ring-aurora-text ring-offset-1 ring-offset-aurora-surface' : ''
                        }`}
                        title={`${evt.title} (${formatTime(evt.startTimeUtc)})`}
                      >
                        <span className="flex w-full items-center gap-1">
                          <span className="font-bold tabular-nums">{formatTime(evt.startTimeUtc)}</span>
                          {isOnline(evt.mode) && <OnlineIcon />}
                          {evt.isAttending && (
                            <span
                              className="text-[10px] text-aurora-event font-bold"
                              title={t('calendar.rsvp.youAreAttending', "You're attending")}
                            >
                              ✓
                            </span>
                          )}
                          {progress && (
                            <span
                              data-testid={`calendar-event-progress-${evt.id}`}
                              aria-label={t('calendar.eventProgress', { done: progress.done, total: progress.total })}
                              className="ml-auto shrink-0 rounded bg-aurora-task/10 px-1 text-[10px] font-bold tabular-nums text-aurora-task"
                            >
                              {progress.done}/{progress.total}
                            </span>
                          )}
                        </span>
                        <span className="block w-full truncate">{evt.title}</span>
                      </button>
                      )
                    })}
                    {shownTasks.map((task) => renderTaskChip(task))}
                    {hiddenCount > 0 && (
                      <span data-testid={`calendar-day-more-${cell.dateString}`} className="text-[10px] font-semibold text-aurora-text-muted block pl-1">
                        {t('calendar.moreItems', { count: hiddenCount })}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Month Empty State Notice */}
          {totalMonthEvents === 0 && (
            <div
              data-testid="calendar-empty-notice"
              className="mt-6 rounded-xl border border-dashed border-aurora-border p-6 text-center text-xs text-aurora-text-secondary"
            >
              <p className="font-semibold text-aurora-text">{t('calendar.emptyTitle', 'No events scheduled')}</p>
              <p className="mt-1">{t('calendar.emptyDesc', 'No activities or gatherings are scheduled for this month.')}</p>
            </div>
          )}
        </>
      )}

      {/* Event Details / Edit Modal Dialog */}
      {selectedEvent && (
        <Modal
          data-testid="calendar-event-modal"
          labelledBy="event-dialog-title"
          size="lg"
          panelClassName={`text-aurora-text ${itemKindEdge('event')}`}
          onClose={isEditingEvent ? (isEditSubmitting ? undefined : handleCancelEdit) : () => setSelectedEvent(null)}
        >
            {isEditingEvent ? (
              <div>
                <div className="flex items-start justify-between pb-4 border-b border-aurora-border/60">
                  <div>
                    <h3
                      id="event-dialog-title"
                      data-testid="edit-event-modal-title"
                      className="text-lg font-bold tracking-tight text-aurora-text"
                    >
                      {t('calendar.eventDetails.editTitle', 'Edit Event Details')}
                    </h3>
                    <p className="text-xs text-aurora-text-secondary mt-0.5">
                      {t('calendar.eventDetails.editSubtitle', 'Update title, schedule, or location for this club activity.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="edit-event-modal-close-btn"
                    onClick={handleCancelEdit}
                    className="rounded-lg p-1 text-aurora-text-secondary hover:text-aurora-text cursor-pointer"
                    aria-label="Close"
                  >
                    ✕
                  </button>
                </div>

                {editFormError && (
                  <Alert tone="danger" data-testid="edit-event-error" className="mt-4">
                    {editFormError}
                  </Alert>
                )}

                <form onSubmit={handleEditEventSubmit} data-testid="edit-event-form" noValidate className="mt-5 space-y-4">
                  {/* Title */}
                  <div>
                    <label
                      htmlFor="edit-event-title-input"
                      className={LABEL_CLASS}
                    >
                      {t('calendar.newEvent.fields.title', 'Event Title')} *
                    </label>
                    <input
                      id="edit-event-title-input"
                      type="text"
                      data-testid="edit-event-title-input"
                      required
                      maxLength={100}
                      placeholder={t('calendar.newEvent.fields.titlePlaceholder', 'e.g. Weekly Strategy Meeting')}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>

                  {/* Date & Time Range */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="edit-event-start-time-input"
                        className={LABEL_CLASS}
                      >
                        {t('calendar.newEvent.fields.startTime', 'Start Date & Time')} *
                      </label>
                      <input
                        id="edit-event-start-time-input"
                        type="datetime-local"
                        data-testid="edit-event-start-time-input"
                        required
                        value={editStartTime}
                        onChange={(e) => setEditStartTime(e.target.value)}
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="edit-event-end-time-input"
                        className={LABEL_CLASS}
                      >
                        {t('calendar.newEvent.fields.endTime', 'End Date & Time')} *
                      </label>
                      <input
                        id="edit-event-end-time-input"
                        type="datetime-local"
                        data-testid="edit-event-end-time-input"
                        required
                        value={editEndTime}
                        onChange={(e) => setEditEndTime(e.target.value)}
                        className={FIELD_CLASS}
                      />
                    </div>
                  </div>

                  {/* INC-108: on site, online or both */}
                  <EventPlaceFields
                    prefix="edit-event"
                    mode={editMode}
                    onModeChange={setEditMode}
                    location={editLocation}
                    onLocationChange={setEditLocation}
                    link={editLink}
                    onLinkChange={setEditLink}
                    title={editTitle}
                    start={editStartTime ? new Date(editStartTime) : undefined}
                    end={editEndTime ? new Date(editEndTime) : undefined}
                    description={editDescription}
                    fieldClass={FIELD_CLASS}
                    labelClass={LABEL_CLASS}
                  />

                  {/* Description */}
                  <div>
                    <label
                      htmlFor="edit-event-description-input"
                      className={LABEL_CLASS}
                    >
                      {t('calendar.newEvent.fields.description', 'Description')}
                    </label>
                    <textarea
                      id="edit-event-description-input"
                      data-testid="edit-event-description-input"
                      rows={3}
                      maxLength={1000}
                      placeholder={t('calendar.newEvent.fields.descriptionPlaceholder', 'Optional details, agenda, or materials to bring...')}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className={`${FIELD_CLASS} resize-none`}
                    />
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end space-x-3 pt-4 border-t border-aurora-border/60">
                    <Button
                      variant="secondary"
                      data-testid="edit-event-cancel-btn"
                      onClick={handleCancelEdit}
                      disabled={isEditSubmitting}
                    >
                      {t('calendar.eventDetails.cancel', 'Cancel')}
                    </Button>
                    <Button type="submit" data-testid="edit-event-submit-btn" disabled={isEditSubmitting}>
                      {isEditSubmitting ? t('calendar.eventDetails.saving', 'Saving…') : t('calendar.eventDetails.save', 'Save Changes')}
                    </Button>
                  </div>
                </form>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between">
                  <div className="pr-4">
                    <ItemKindLabel kind="event" club={clubName} />
                    <h3
                      id="event-dialog-title"
                      data-testid="calendar-modal-title"
                      className="mt-2 text-xl font-bold tracking-tight text-aurora-text"
                    >
                      {selectedEvent.title}
                    </h3>
                  </div>
                  <div className="flex items-center space-x-2">
                    {isAdmin && (
                      <Button
                        variant="secondary"
                        size="sm"
                        data-testid="calendar-modal-edit-btn"
                        onClick={handleStartEdit}
                        title={t('calendar.eventDetails.edit', 'Edit Event')}
                      >
                        <span aria-hidden="true">✏️</span>
                        <span>{t('calendar.eventDetails.edit', 'Edit Event')}</span>
                      </Button>
                    )}
                    <button
                      type="button"
                      data-testid="calendar-modal-close-btn"
                      onClick={() => setSelectedEvent(null)}
                      className="rounded-lg p-1 text-aurora-text-secondary hover:text-aurora-text cursor-pointer"
                      aria-label={t('calendar.eventDetails.close', 'Close')}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex items-center space-x-2 text-aurora-text-secondary">
                    <svg className="h-4 w-4 text-aurora-link shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span data-testid="calendar-modal-time">
                      {new Date(selectedEvent.startTimeUtc).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} • {formatTime(selectedEvent.startTimeUtc)} – {formatTime(selectedEvent.endTimeUtc)}
                    </span>
                  </div>

                  {selectedEvent.location && (
                    <div className="flex items-center space-x-2 text-aurora-text-secondary">
                      <svg className="h-4 w-4 text-aurora-success-bright shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      <span data-testid="calendar-modal-location">{selectedEvent.location}</span>
                    </div>
                  )}

                  {/* INC-108: join an online event, with the name of the service. */}
                  {isOnline(selectedEvent.mode) && selectedEvent.onlineUrl && (
                    <a
                      href={selectedEvent.onlineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="calendar-modal-join"
                      className="inline-flex items-center gap-2 rounded-xl bg-aurora-primary px-3.5 py-2 text-sm font-semibold text-aurora-on-accent shadow-aurora-1 transition-colors hover:bg-aurora-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 10l4.5-2.5v9L15 14M4 7h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" />
                      </svg>
                      {t(`calendar.format.join.${meetingService(selectedEvent.onlineUrl)}`)}
                    </a>
                  )}

                  {/* INC-26: Attendance count and status badges */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Badge tone="primary" size="sm" data-testid="event-attendee-count-badge">
                      👥 {t('calendar.rsvp.attendeeCount', {
                        count: selectedEvent.attendeeCount ?? selectedEvent.attendees?.length ?? 0,
                        defaultValue: `${selectedEvent.attendeeCount ?? selectedEvent.attendees?.length ?? 0} attending`
                      })}
                    </Badge>
                    {selectedEvent.isAttending && (
                      <Badge tone="success" size="sm" data-testid="event-user-attending-badge">
                        ✓ {t('calendar.rsvp.youAreAttending', "You're attending")}
                      </Badge>
                    )}
                  </div>

                  {selectedEvent.description && (
                    <div className="pt-2 border-t border-aurora-border/60">
                      <p className="text-[11px] font-semibold text-aurora-text-muted uppercase tracking-wider mb-1">
                        {t('calendar.eventDetails.description', 'Description')}
                      </p>
                      <p data-testid="calendar-modal-description" className="text-aurora-text-secondary leading-relaxed">
                        {selectedEvent.description}
                      </p>
                    </div>
                  )}

                  {/* INC-109: files on the event (programme, route, poster). */}
                  {clubId && (
                    <AttachmentsSection
                      clubId={clubId}
                      target={{ kind: 'event', id: selectedEvent.id }}
                      token={token}
                      currentMemberId={currentMemberId}
                      isAdmin={isAdmin}
                      api={attachmentsApi}
                    />
                  )}

                  {/* INC-75: tasks that prepare this event */}
                  {tasks && (
                    <div data-testid="event-tasks-section" className="pt-2 border-t border-aurora-border/60">
                      <p className="mb-2 text-[11px] font-semibold text-aurora-text-muted">
                        {t('calendar.eventTasks.title')} ({tasks.filter((task) => task.eventId === selectedEvent.id).length})
                      </p>
                      {tasks.some((task) => task.eventId === selectedEvent.id) ? (
                        <ul data-testid="event-tasks-list" className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                          {tasks
                            .filter((task) => task.eventId === selectedEvent.id)
                            .map((task) => {
                              const names = taskAssignees(task).map((a) => a.displayName.trim()).filter(Boolean)
                              return (
                                <li key={task.id}>
                                  <button
                                    type="button"
                                    data-testid="event-task-item"
                                    disabled={!onOpenTask}
                                    onClick={() => {
                                      setSelectedEvent(null)
                                      onOpenTask?.(task.id)
                                    }}
                                    className="flex w-full items-center justify-between gap-2 rounded-lg bg-aurora-elevated px-2.5 py-1.5 text-left text-xs ring-1 ring-aurora-border enabled:cursor-pointer enabled:hover:ring-aurora-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                                  >
                                    <span className="min-w-0">
                                      <span className="block truncate font-medium text-aurora-text">{task.title}</span>
                                      <span data-testid="event-task-assignees" className="block truncate text-[11px] text-aurora-text-secondary">
                                        {names.length > 0 ? names.join(', ') : t('tasks.unassigned')}
                                      </span>
                                    </span>
                                    <Badge size="sm" tone={task.status === 'done' ? 'success' : task.status === 'in_progress' ? 'primary' : 'neutral'}>
                                      {t(`tasks.columns.${task.status}`)}
                                    </Badge>
                                  </button>
                                </li>
                              )
                            })}
                        </ul>
                      ) : (
                        <p data-testid="event-tasks-empty" className="text-[11px] italic text-aurora-text-muted">
                          {t('calendar.eventTasks.empty')}
                        </p>
                      )}
                      {isAdmin && onAddTaskForEvent && (
                        <Button
                          size="sm"
                          variant="secondary"
                          data-testid="event-add-task-btn"
                          className="mt-2"
                          onClick={() => {
                            const id = selectedEvent.id
                            setSelectedEvent(null)
                            onAddTaskForEvent(id)
                          }}
                        >
                          {t('calendar.eventTasks.add')}
                        </Button>
                      )}
                    </div>
                  )}

                  {/* INC-26: Attendees section */}
                  <div data-testid="event-attendees-section" className="pt-2 border-t border-aurora-border/60">
                    <p className="text-[11px] font-semibold text-aurora-text-muted uppercase tracking-wider mb-2">
                      {t('calendar.rsvp.attendeesTitle', 'Attendees')} ({selectedEvent.attendees?.length ?? selectedEvent.attendeeCount ?? 0})
                    </p>
                    {selectedEvent.attendees && selectedEvent.attendees.length > 0 ? (
                      <div data-testid="event-attendees-list" className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {selectedEvent.attendees.map((att) => (
                          <div
                            key={att.memberId}
                            data-testid={`event-attendee-${att.memberId}`}
                            className="flex items-center space-x-2 text-xs py-0.5"
                          >
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-aurora-elevated text-[10px] font-bold text-aurora-link ring-1 ring-aurora-border">
                              {((att.displayName?.trim() || att.email || 'M')[0] || 'M').toUpperCase()}
                            </span>
                            <span className="font-medium text-aurora-text">{att.displayName?.trim() || att.email}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-aurora-text-muted italic">
                        {t('calendar.rsvp.noAttendees', 'No attendees yet. Be the first to join!')}
                      </p>
                    )}
                  </div>

                  {rsvpError && (
                    <Alert tone="danger" data-testid="event-rsvp-error" className="mt-2">
                      {rsvpError}
                    </Alert>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-between">
                  <Button
                    variant={selectedEvent.isAttending ? 'secondary' : 'primary'}
                    data-testid="event-rsvp-btn"
                    onClick={handleToggleRsvp}
                    disabled={isRsvpSubmitting}
                  >
                    <span>{selectedEvent.isAttending ? '✕' : '✓'}</span>
                    <span>
                      {selectedEvent.isAttending
                        ? t('calendar.rsvp.cancel', 'Cancel RSVP')
                        : t('calendar.rsvp.attending', "I'm Attending")}
                    </span>
                  </Button>
                  <Button
                    variant="secondary"
                    data-testid="calendar-modal-footer-close-btn"
                    onClick={() => setSelectedEvent(null)}
                  >
                    {t('calendar.eventDetails.close', 'Close')}
                  </Button>
                </div>
              </div>
            )}
        </Modal>
      )}

      {/* INC-24: Schedule New Event Modal Dialog */}
      {isNewEventModalOpen && (
        <Modal
          data-testid="new-event-modal"
          labelledBy="new-event-title"
          size="lg"
          panelClassName="text-aurora-text sm:p-7"
          onClose={isSubmitting ? undefined : closeCreateModal}
        >
            <div className="flex items-start justify-between pb-4 border-b border-aurora-border/60">
              <div>
                <h3
                  id="new-event-title"
                  data-testid="new-event-modal-title"
                  className="text-lg font-bold tracking-tight text-aurora-text"
                >
                  {t('calendar.newEvent.title', 'Schedule New Event')}
                </h3>
                <p className="text-xs text-aurora-text-secondary mt-0.5">
                  {t('calendar.newEvent.subtitle', 'Add a new activity or gathering to the club calendar.')}
                </p>
              </div>
              <button
                type="button"
                data-testid="new-event-close-btn"
                onClick={closeCreateModal}
                className="rounded-lg p-1 text-aurora-text-secondary hover:text-aurora-text cursor-pointer"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {formError && (
              <Alert tone="danger" data-testid="new-event-error" className="mt-4">
                {formError}
              </Alert>
            )}

            <form onSubmit={handleCreateEventSubmit} noValidate className="mt-5 space-y-4">
              {/* Event Title */}
              <div>
                <label
                  htmlFor="new-event-title-input"
                  className={LABEL_CLASS}
                >
                  {t('calendar.newEvent.fields.title', 'Event Title')} *
                </label>
                <input
                  id="new-event-title-input"
                  type="text"
                  data-testid="new-event-title-input"
                  required
                  maxLength={100}
                  placeholder={t('calendar.newEvent.fields.titlePlaceholder', 'e.g. Weekly Strategy Meeting')}
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className={FIELD_CLASS}
                />
              </div>

              {/* Date & Time Range */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-event-start-time-input"
                    className={LABEL_CLASS}
                  >
                    {t('calendar.newEvent.fields.startTime', 'Start Date & Time')} *
                  </label>
                  <input
                    id="new-event-start-time-input"
                    type="datetime-local"
                    data-testid="new-event-start-time-input"
                    required
                    value={eventStartTime}
                    onChange={(e) => setEventStartTime(e.target.value)}
                    className={FIELD_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-event-end-time-input"
                    className={LABEL_CLASS}
                  >
                    {t('calendar.newEvent.fields.endTime', 'End Date & Time')} *
                  </label>
                  <input
                    id="new-event-end-time-input"
                    type="datetime-local"
                    data-testid="new-event-end-time-input"
                    required
                    value={eventEndTime}
                    onChange={(e) => setEventEndTime(e.target.value)}
                    className={FIELD_CLASS}
                  />
                </div>
              </div>

              {/* INC-108: on site, online or both */}
              <EventPlaceFields
                prefix="new-event"
                mode={eventMode}
                onModeChange={setEventMode}
                location={eventLocation}
                onLocationChange={setEventLocation}
                link={eventLink}
                onLinkChange={setEventLink}
                title={eventTitle}
                start={eventStartTime ? new Date(eventStartTime) : undefined}
                end={eventEndTime ? new Date(eventEndTime) : undefined}
                description={eventDescription}
                fieldClass={FIELD_CLASS}
                labelClass={LABEL_CLASS}
              />

              {/* Description */}
              <div>
                <label
                  htmlFor="new-event-description-input"
                  className={LABEL_CLASS}
                >
                  {t('calendar.newEvent.fields.description', 'Description')}
                </label>
                <textarea
                  id="new-event-description-input"
                  data-testid="new-event-description-input"
                  rows={3}
                  maxLength={1000}
                  placeholder={t('calendar.newEvent.fields.descriptionPlaceholder', 'Optional details, agenda, or materials to bring...')}
                  value={eventDescription}
                  onChange={(e) => setEventDescription(e.target.value)}
                  className={`${FIELD_CLASS} resize-none`}
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-aurora-border/60">
                <Button
                  variant="secondary"
                  data-testid="new-event-cancel-btn"
                  onClick={closeCreateModal}
                  disabled={isSubmitting}
                >
                  {t('calendar.newEvent.cancel', 'Cancel')}
                </Button>
                <Button type="submit" data-testid="new-event-submit-btn" disabled={isSubmitting}>
                  {isSubmitting ? t('calendar.newEvent.submitting', 'Scheduling…') : t('calendar.newEvent.submit', 'Schedule Event')}
                </Button>
              </div>
            </form>
        </Modal>
      )}
    </Card>
    </section>
  )
}
