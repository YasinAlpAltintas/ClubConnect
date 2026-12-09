import { useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { type ClubMemberDto, type ClubTaskDto, type ClubTaskStatus } from '../lib/api'
import { Badge, Button, Card, Spinner } from './ui'

export interface KanbanBoardProps {
  tasks: ClubTaskDto[]
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  /** Club Admins can change assignees (INC-38). */
  canManage?: boolean
  /** Club members that can be picked as assignee. */
  members?: ClubMemberDto[]
  /** Saves a new assignee (null = unassigned). Rejects when the change was not saved. */
  onAssign?: (taskId: string, assigneeMemberId: string | null) => Promise<void>
  /**
   * Moves a task to another column (INC-35). Only the task's assignee and Club Admins may do this;
   * unassigned tasks only Club Admins (INC-103). Rejects when the change was not saved.
   */
  onStatusChange?: (taskId: string, status: ClubTaskStatus) => Promise<void>
  /** The logged-in member, so their own tasks can be moved (INC-103). */
  currentMemberId?: string
  /** Opens a task with its discussion (INC-39). */
  onOpenTask?: (taskId: string) => void
}

interface TaskCardProps {
  task: ClubTaskDto
  canManage: boolean
  members: ClubMemberDto[]
  onAssign?: (taskId: string, assigneeMemberId: string | null) => Promise<void>
  /** Present when the member may change the status (dropdown and drag & drop). */
  onStatusSelect?: (status: ClubTaskStatus) => void
  isSavingStatus: boolean
  statusError: string | null
  isDragging: boolean
  onDragStart?: () => void
  onDragEnd?: () => void
  onOpen?: () => void
}

// Drag & drop data type, so drops of other things (files, text) are ignored.
const DRAG_TYPE = 'application/x-clubconnect-task'

// Board column order: To Do → In Progress → Done.
const COLUMNS: ClubTaskStatus[] = ['todo', 'in_progress', 'done']

const COLUMN_ACCENTS: Record<ClubTaskStatus, string> = {
  todo: 'bg-aurora-text-muted',
  in_progress: 'bg-aurora-primary',
  done: 'bg-aurora-secondary',
}

function TaskCard({
  task,
  canManage,
  members,
  onAssign,
  onStatusSelect,
  isSavingStatus,
  statusError,
  isDragging,
  onDragStart,
  onDragEnd,
  onOpen,
}: TaskCardProps) {
  const { t } = useTranslation()
  const assignee = task.assigneeDisplayName?.trim()
  const [isSaving, setIsSaving] = useState(false)
  const [assignError, setAssignError] = useState<string | null>(null)
  const canDrag = Boolean(onStatusSelect) && !isSavingStatus

  async function handleAssign(value: string) {
    if (!onAssign || isSaving) return
    setAssignError(null)
    setIsSaving(true)
    try {
      await onAssign(task.id, value || null)
    } catch {
      // The select is controlled by the saved task, so it falls back to the previous assignee.
      setAssignError(t('tasks.assignError'))
    } finally {
      setIsSaving(false)
    }
  }

  // Keep the current assignee selectable even if the member list has not loaded it (yet).
  const assigneeOptions =
    task.assigneeMemberId && !members.some((m) => m.memberId === task.assigneeMemberId)
      ? [...members, { memberId: task.assigneeMemberId, displayName: assignee ?? '', email: '', role: '', joinedAtUtc: '' }]
      : members

  return (
    <Card
      as="li"
      nested
      padding="sm"
      data-testid={`kanban-task-${task.id}`}
      draggable={canDrag}
      aria-roledescription={onStatusSelect ? t('tasks.dragCard') : undefined}
      onDragStart={
        canDrag
          ? (e: DragEvent<HTMLElement>) => {
              e.dataTransfer.setData(DRAG_TYPE, task.id)
              e.dataTransfer.effectAllowed = 'move'
              onDragStart?.()
            }
          : undefined
      }
      onDragEnd={canDrag ? () => onDragEnd?.() : undefined}
      className={`shadow-aurora-1 transition-opacity ${canDrag ? 'cursor-grab active:cursor-grabbing' : ''} ${
        isDragging || isSavingStatus ? 'opacity-50' : ''
      }`}
    >
      <h4 data-testid="kanban-task-title" className="text-sm font-semibold text-aurora-text break-words">
        {onOpen ? (
          <button
            type="button"
            data-testid="kanban-task-open"
            onClick={onOpen}
            className="cursor-pointer rounded text-left hover:text-aurora-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
          >
            {task.title}
          </button>
        ) : (
          task.title
        )}
      </h4>
      {task.description && (
        <p
          data-testid="kanban-task-description"
          className="mt-1 text-xs text-aurora-text-secondary leading-relaxed line-clamp-3 break-words"
          title={task.description}
        >
          {task.description}
        </p>
      )}
      {onStatusSelect && (
        <div className="mt-3 flex items-center gap-1.5">
          <label htmlFor={`kanban-task-status-select-${task.id}`} className="sr-only">
            {t('tasks.statusLabel', { title: task.title })}
          </label>
          <select
            id={`kanban-task-status-select-${task.id}`}
            data-testid="kanban-task-status-select"
            value={task.status}
            disabled={isSavingStatus}
            onChange={(e) => onStatusSelect(e.target.value as ClubTaskStatus)}
            className="cursor-pointer rounded-lg bg-aurora-elevated px-2 py-1 text-[11px] font-semibold text-aurora-text ring-1 ring-aurora-border hover:ring-aurora-primary/40 focus:ring-2 focus:ring-aurora-primary focus:outline-hidden disabled:cursor-wait disabled:opacity-60"
          >
            {COLUMNS.map((status) => (
              <option key={status} value={status}>
                {t(`tasks.columns.${status}`)}
              </option>
            ))}
          </select>
          {isSavingStatus && <Spinner size="sm" />}
        </div>
      )}
      {statusError && (
        <p data-testid="kanban-task-status-error" role="alert" className="mt-1 text-[11px] font-medium text-aurora-danger-bright">
          {statusError}
        </p>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-aurora-text-muted">
        <span className="sr-only">{t('tasks.assignee')}:</span>
        <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        {canManage && onAssign ? (
          <>
            <label htmlFor={`kanban-task-assignee-select-${task.id}`} className="sr-only">
              {t('tasks.assignLabel', { title: task.title })}
            </label>
            <select
              id={`kanban-task-assignee-select-${task.id}`}
              data-testid="kanban-task-assignee-select"
              value={task.assigneeMemberId ?? ''}
              disabled={isSaving}
              onChange={(e) => void handleAssign(e.target.value)}
              className="min-w-0 flex-1 cursor-pointer truncate rounded-lg bg-transparent py-0.5 font-medium text-aurora-text-secondary ring-1 ring-transparent hover:ring-aurora-border focus:ring-2 focus:ring-aurora-primary focus:outline-hidden disabled:cursor-wait disabled:opacity-60"
            >
              <option value="">{t('tasks.unassigned')}</option>
              {assigneeOptions.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.displayName?.trim() || m.email}
                </option>
              ))}
            </select>
            {isSaving && <Spinner size="sm" />}
          </>
        ) : (
          <span
            data-testid="kanban-task-assignee"
            className={assignee ? 'font-medium text-aurora-text-secondary' : 'italic'}
          >
            {assignee || t('tasks.unassigned')}
          </span>
        )}
      </p>
      {assignError && (
        <p data-testid="kanban-task-assign-error" role="alert" className="mt-1 text-[11px] font-medium text-aurora-danger-bright">
          {assignError}
        </p>
      )}
    </Card>
  )
}

export default function KanbanBoard({
  tasks,
  isLoading = false,
  isError = false,
  onRetry,
  canManage = false,
  members = [],
  onAssign,
  onStatusChange,
  onOpenTask,
  currentMemberId,
}: KanbanBoardProps) {
  const { t } = useTranslation()
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set())
  const [statusErrors, setStatusErrors] = useState<Record<string, string>>({})
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState<ClubTaskStatus | null>(null)

  // Assignees and Club Admins may move a task; unassigned tasks only Club Admins (INC-103).
  const canMoveTask = (task: ClubTaskDto) =>
    Boolean(onStatusChange) &&
    (canManage || (Boolean(currentMemberId) && task.assigneeMemberId === currentMemberId))

  // One save path for the dropdown (INC-35) and drag & drop (INC-36).
  // The board shows the saved tasks, so a failed save leaves the card where it was.
  async function changeStatus(task: ClubTaskDto, status: ClubTaskStatus) {
    if (!onStatusChange || !canMoveTask(task) || savingIds.has(task.id) || status === task.status) return
    setStatusErrors((prev) => {
      const next = { ...prev }
      delete next[task.id]
      return next
    })
    setSavingIds((prev) => new Set(prev).add(task.id))
    try {
      await onStatusChange(task.id, status)
    } catch {
      setStatusErrors((prev) => ({ ...prev, [task.id]: t('tasks.statusError') }))
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev)
        next.delete(task.id)
        return next
      })
    }
  }

  const draggingTask = draggingId ? tasks.find((task) => task.id === draggingId) : undefined

  function endDrag() {
    setDraggingId(null)
    setDragOver(null)
  }

  if (isLoading) {
    return (
      <div
        data-testid="kanban-loading"
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-3 py-20"
      >
        <Spinner size="lg" />
        <span className="text-xs text-aurora-text-secondary">{t('tasks.loading')}</span>
      </div>
    )
  }

  if (isError) {
    return (
      <Card data-testid="kanban-error" role="alert" padding="none" className="py-12 text-center">
        <p className="text-sm font-medium text-aurora-danger-bright">{t('tasks.errorMessage')}</p>
        {onRetry && (
          <Button data-testid="kanban-retry-btn" onClick={onRetry} className="mt-4">
            {t('tasks.retry')}
          </Button>
        )}
      </Card>
    )
  }

  const isBoardEmpty = tasks.length === 0

  return (
    <div className="space-y-4">
      {isBoardEmpty && (
        <Card data-testid="kanban-empty-board" padding="none" className="px-6 py-5 text-center">
          <p className="text-sm font-semibold text-aurora-text">{t('tasks.emptyBoardTitle')}</p>
          <p className="mt-1 text-xs text-aurora-text-secondary">{t('tasks.emptyBoardDesc')}</p>
        </Card>
      )}

      {onStatusChange && !canManage && (
        <p data-testid="kanban-move-hint" className="text-xs text-aurora-text-secondary">
          {t('tasks.moveOwnOnly')}
        </p>
      )}

      <div
        data-testid="kanban-board"
        aria-label={t('tasks.boardLabel')}
        className="grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        {COLUMNS.map((status) => {
          const columnTasks = tasks.filter((task) => task.status === status)
          // While a card is dragged, every other column is a drop target.
          const isDropTarget = Boolean(draggingTask) && draggingTask?.status !== status
          const isDropHover = isDropTarget && dragOver === status
          return (
            <Card
              as="section"
              key={status}
              padding="md"
              data-testid={`kanban-column-${status}`}
              data-drop-target={isDropTarget ? (isDropHover ? 'active' : 'available') : undefined}
              aria-labelledby={`kanban-column-heading-${status}`}
              onDragOver={
                onStatusChange
                  ? (e: DragEvent<HTMLElement>) => {
                      if (!isDropTarget || !e.dataTransfer.types.includes(DRAG_TYPE)) return
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (dragOver !== status) setDragOver(status)
                    }
                  : undefined
              }
              onDragLeave={
                onStatusChange
                  ? (e: DragEvent<HTMLElement>) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dragOver === status) setDragOver(null)
                    }
                  : undefined
              }
              onDrop={
                onStatusChange
                  ? (e: DragEvent<HTMLElement>) => {
                      e.preventDefault()
                      const task = tasks.find((x) => x.id === e.dataTransfer.getData(DRAG_TYPE))
                      endDrag()
                      if (task) void changeStatus(task, status)
                    }
                  : undefined
              }
              className={`flex flex-col transition-shadow ${
                isDropHover
                  ? 'ring-2 ring-aurora-primary'
                  : isDropTarget
                    ? 'outline-2 outline-offset-2 outline-dashed outline-aurora-primary/50'
                    : ''
              }`}
            >
              <header className="mb-3 flex items-center justify-between">
                <h3
                  id={`kanban-column-heading-${status}`}
                  className="flex items-center gap-2 text-sm font-bold text-aurora-text"
                >
                  <span className={`h-2 w-2 rounded-full ${COLUMN_ACCENTS[status]}`} aria-hidden="true" />
                  {t(`tasks.columns.${status}`)}
                </h3>
                <Badge size="sm" data-testid={`kanban-column-count-${status}`}>
                  {t('tasks.taskCount', { count: columnTasks.length })}
                </Badge>
              </header>

              {columnTasks.length === 0 ? (
                <p
                  data-testid={`kanban-column-empty-${status}`}
                  className="rounded-xl border border-dashed border-aurora-border py-6 text-center text-xs text-aurora-text-muted"
                >
                  {t('tasks.emptyColumn')}
                </p>
              ) : (
                <ul className="space-y-2">
                  {columnTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      canManage={canManage}
                      members={members}
                      onAssign={onAssign}
                      onStatusSelect={canMoveTask(task) ? (value) => void changeStatus(task, value) : undefined}
                      isSavingStatus={savingIds.has(task.id)}
                      statusError={statusErrors[task.id] ?? null}
                      isDragging={draggingId === task.id}
                      onDragStart={() => setDraggingId(task.id)}
                      onDragEnd={endDrag}
                      onOpen={onOpenTask ? () => onOpenTask(task.id) : undefined}
                    />
                  ))}
                </ul>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
