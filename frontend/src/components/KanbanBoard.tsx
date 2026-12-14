import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { isAssignedTo, taskAssignees, type ClubMemberDto, type ClubTaskDto, type ClubTaskStatus } from '../lib/api'
import { AssigneeAvatars, AssigneeChecklist } from './TaskAssignees'
import { TaskMeta } from './TaskMeta'
import TaskStatusIcon from './TaskStatusIcon'
import { Badge, Button, Card, Spinner, cn } from './ui'

export interface KanbanBoardProps {
  tasks: ClubTaskDto[]
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  /** Club Admins can change assignees (INC-38). */
  canManage?: boolean
  /** Club members that can be picked as assignee. */
  members?: ClubMemberDto[]
  /** Saves the task's assignees (0 to 5, INC-89). Rejects when the change was not saved. */
  onAssign?: (taskId: string, assigneeMemberIds: string[]) => Promise<void>
  /**
   * Moves a task to another column (INC-35). Only the task's assignee and Club Admins may do this;
   * unassigned tasks only Club Admins (INC-103). Rejects when the change was not saved.
   */
  onStatusChange?: (taskId: string, status: ClubTaskStatus) => Promise<void>
  /** The logged-in member, so their own tasks can be moved (INC-103). */
  currentMemberId?: string
  /** Opens a task with its discussion (INC-39). */
  onOpenTask?: (taskId: string) => void
  /** Opens the event a task is linked to (INC-75). */
  onOpenEvent?: (eventId: string) => void
}

interface TaskCardProps {
  task: ClubTaskDto
  canManage: boolean
  members: ClubMemberDto[]
  onAssign?: (taskId: string, assigneeMemberIds: string[]) => Promise<void>
  /** The logged-in member, to mark the tasks they share (INC-89). */
  currentMemberId?: string
  /** Present when the member may change the status (dropdown and drag & drop). */
  onStatusSelect?: (status: ClubTaskStatus) => void
  isSavingStatus: boolean
  statusError: string | null
  isDragging: boolean
  onDragStart?: () => void
  onDragEnd?: () => void
  onOpen?: () => void
  onOpenEvent?: (eventId: string) => void
}

// Drag & drop data type, so drops of other things (files, text) are ignored.
const DRAG_TYPE = 'application/x-clubconnect-task'

// Board column order: To Do → In Progress → Done.
const COLUMNS: ClubTaskStatus[] = ['todo', 'in_progress', 'done']

function TaskCard({
  task,
  canManage,
  members,
  onAssign,
  currentMemberId,
  onStatusSelect,
  isSavingStatus,
  statusError,
  isDragging,
  onDragStart,
  onDragEnd,
  onOpen,
  onOpenEvent,
}: TaskCardProps) {
  const { t } = useTranslation()
  const assignees = taskAssignees(task)
  const isMine = isAssignedTo(task, currentMemberId)
  const [isSaving, setIsSaving] = useState(false)
  const [assignError, setAssignError] = useState<string | null>(null)
  const [isPicking, setIsPicking] = useState(false)
  // The choice being saved, shown right away; null shows the saved assignees again.
  const [pendingIds, setPendingIds] = useState<string[] | null>(null)
  const pickerRef = useRef<HTMLDivElement>(null)
  const canDrag = Boolean(onStatusSelect) && !isSavingStatus

  // Close the picker with Escape or a click outside it.
  useEffect(() => {
    if (!isPicking) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsPicking(false)
    const onDown = (e: PointerEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setIsPicking(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [isPicking])

  async function handleAssign(next: string[]) {
    if (!onAssign || isSaving) return
    setAssignError(null)
    setIsSaving(true)
    setPendingIds(next)
    try {
      await onAssign(task.id, next)
    } catch {
      // Dropping the pending choice puts the previous assignees back.
      setAssignError(t('tasks.assignError'))
    } finally {
      setPendingIds(null)
      setIsSaving(false)
    }
  }

  // Keep current assignees pickable even if the member list has not loaded them (yet).
  const assigneeOptions = [
    ...members,
    ...assignees
      .filter((a) => !members.some((m) => m.memberId === a.memberId))
      .map((a) => ({ memberId: a.memberId, displayName: a.displayName, email: '', role: '', joinedAtUtc: '' })),
  ]

  return (
    <Card
      as="li"
      padding="none"
      data-testid={`kanban-task-${task.id}`}
      data-mine={isMine ? 'true' : undefined}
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
      className={cn(
        // Redesign: a white card on the tinted column that lifts a little on hover.
        'rounded-xl px-4 py-3 shadow-aurora-1 transition-[opacity,box-shadow,translate] hover:-translate-y-0.5 hover:shadow-aurora-2 motion-reduce:hover:translate-y-0',
        // INC-89: an accent edge marks the tasks I am (one of the) assignees of.
        isMine && 'border-l-[3px] border-l-aurora-primary',
        canDrag && 'cursor-grab active:cursor-grabbing',
        (isDragging || isSavingStatus) && 'opacity-50',
      )}
    >
      <h4 data-testid="kanban-task-title" className="text-[13px] font-semibold text-aurora-text break-words">
        {onOpen ? (
          <button
            type="button"
            data-testid="kanban-task-open"
            onClick={onOpen}
            className="cursor-pointer rounded text-left hover:text-aurora-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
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
          className="mt-0.5 text-xs text-aurora-text-secondary leading-relaxed line-clamp-3 break-words"
          title={task.description}
        >
          {task.description}
        </p>
      )}
      <TaskMeta task={task} onOpenEvent={onOpenEvent} className="mt-2" />
      {onStatusSelect && (
        <div className="mt-3 flex items-center gap-1.5">
          <TaskStatusIcon status={task.status} className="h-3.5 w-3.5" />
          <label htmlFor={`kanban-task-status-select-${task.id}`} className="sr-only">
            {t('tasks.statusLabel', { title: task.title })}
          </label>
          <select
            id={`kanban-task-status-select-${task.id}`}
            data-testid="kanban-task-status-select"
            value={task.status}
            disabled={isSavingStatus}
            onChange={(e) => onStatusSelect(e.target.value as ClubTaskStatus)}
            className="cursor-pointer rounded-md bg-transparent py-0.5 pr-1 text-xs font-medium text-aurora-text-secondary hover:text-aurora-text focus:ring-2 focus:ring-aurora-primary focus:outline-hidden disabled:cursor-wait disabled:opacity-60"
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
      <div className="relative mt-2 flex items-center justify-end gap-1.5 text-xs text-aurora-text-secondary" ref={pickerRef}>
        <span className="sr-only">{t('tasks.assignee')}:</span>
        <AssigneeAvatars assignees={assignees} currentMemberId={currentMemberId} className="min-w-0" />
        {canManage && onAssign && (
          <>
            <button
              type="button"
              data-testid="kanban-task-assignee-edit"
              aria-expanded={isPicking}
              aria-label={t('tasks.assignLabel', { title: task.title })}
              disabled={isSaving}
              onClick={() => setIsPicking((open) => !open)}
              className="shrink-0 cursor-pointer rounded-lg px-1.5 py-0.5 text-xs font-semibold text-aurora-link hover:bg-aurora-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary disabled:cursor-wait disabled:opacity-60"
            >
              {t('tasks.assignees.edit')}
            </button>
            {isSaving && <Spinner size="sm" />}
            {isPicking && (
              <div
                data-testid="assignee-picker"
                className="absolute top-full right-0 z-30 mt-1 w-64 rounded-xl bg-aurora-surface p-3 shadow-aurora-2 ring-1 ring-aurora-border"
              >
                <AssigneeChecklist
                  members={assigneeOptions}
                  selected={pendingIds ?? assignees.map((a) => a.memberId)}
                  onChange={(next) => void handleAssign(next)}
                  disabled={isSaving}
                  testIdPrefix="kanban-task-assignee"
                  legend={t('tasks.assignees.legend')}
                />
              </div>
            )}
          </>
        )}
      </div>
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
  onOpenEvent,
  currentMemberId,
}: KanbanBoardProps) {
  const { t } = useTranslation()
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set())
  const [statusErrors, setStatusErrors] = useState<Record<string, string>>({})
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState<ClubTaskStatus | null>(null)

  const [onlyMine, setOnlyMine] = useState(false)

  // Every assignee and Club Admins may move a task; unassigned tasks only Club Admins (INC-103, INC-89).
  const canMoveTask = (task: ClubTaskDto) =>
    Boolean(onStatusChange) && (canManage || isAssignedTo(task, currentMemberId))

  // "Assigned to me" also keeps the tasks I share with others (INC-89).
  const visibleTasks = onlyMine ? tasks.filter((task) => isAssignedTo(task, currentMemberId)) : tasks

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

      {/* Redesign: "All tasks / Assigned to me" on the left, how to move a card on the right. */}
      {!isBoardEmpty && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {currentMemberId ? (
            <div role="group" aria-label={t('tasks.filterLabel')} className="inline-flex rounded-lg border border-aurora-border bg-aurora-elevated p-0.5">
              {([false, true] as const).map((mine) => (
                <button
                  key={String(mine)}
                  type="button"
                  data-testid={mine ? 'kanban-filter-mine' : 'kanban-filter-all'}
                  aria-pressed={onlyMine === mine}
                  onClick={() => setOnlyMine(mine)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-primary',
                    onlyMine === mine ? 'bg-aurora-surface text-aurora-text shadow-aurora-1' : 'text-aurora-text-secondary hover:text-aurora-text',
                  )}
                >
                  {mine ? t('tasks.assignees.filterMine') : t('tasks.filterAll')}
                </button>
              ))}
            </div>
          ) : (
            <span />
          )}
          {onStatusChange && (
            <p data-testid={canManage ? 'kanban-hint' : 'kanban-move-hint'} className="text-xs text-aurora-text-secondary">
              {canManage ? t('tasks.moveHint') : t('tasks.moveOwnOnly')}
            </p>
          )}
        </div>
      )}

      <div
        data-testid="kanban-board"
        aria-label={t('tasks.boardLabel')}
        className="grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        {COLUMNS.map((status) => {
          const columnTasks = visibleTasks.filter((task) => task.status === status)
          // While a card is dragged, every other column is a drop target.
          const isDropTarget = Boolean(draggingTask) && draggingTask?.status !== status
          const isDropHover = isDropTarget && dragOver === status
          return (
            <section
              key={status}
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
              className={`flex min-h-60 flex-col rounded-2xl border border-aurora-border bg-aurora-elevated p-4 transition-colors ${
                isDropHover
                  ? 'bg-aurora-primary/10 outline-2 -outline-offset-4 outline-dashed outline-aurora-primary'
                  : isDropTarget
                    ? 'outline-2 -outline-offset-4 outline-dashed outline-aurora-primary/50'
                    : ''
              }`}
            >
              <header className="mb-3 flex items-center justify-between">
                <h3
                  id={`kanban-column-heading-${status}`}
                  className="flex items-center gap-2 text-[13px] font-semibold text-aurora-text"
                >
                  <TaskStatusIcon status={status} />
                  {t(`tasks.columns.${status}`)}
                </h3>
                <Badge size="sm" data-testid={`kanban-column-count-${status}`} aria-label={t('tasks.taskCount', { count: columnTasks.length })} className="tabular-nums">
                  {columnTasks.length}
                </Badge>
              </header>

              {columnTasks.length === 0 ? (
                <p
                  data-testid={`kanban-column-empty-${status}`}
                  className="rounded-xl border border-dashed border-aurora-border py-6 text-center text-xs text-aurora-text-secondary"
                >
                  {t('tasks.emptyColumn')}
                </p>
              ) : (
                <ul className="space-y-3">
                  {columnTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      canManage={canManage}
                      members={members}
                      onAssign={onAssign}
                      currentMemberId={currentMemberId}
                      onStatusSelect={canMoveTask(task) ? (value) => void changeStatus(task, value) : undefined}
                      isSavingStatus={savingIds.has(task.id)}
                      statusError={statusErrors[task.id] ?? null}
                      isDragging={draggingId === task.id}
                      onDragStart={() => setDraggingId(task.id)}
                      onDragEnd={endDrag}
                      onOpen={onOpenTask ? () => onOpenTask(task.id) : undefined}
                      onOpenEvent={onOpenEvent}
                    />
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
