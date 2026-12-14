import { useTranslation } from 'react-i18next'
import { isAssignedTo, taskAssignees, type ClubTaskDto, type ClubTaskStatus } from '../lib/api'
import { Badge, Button, Card, Spinner } from './ui'
import { KindChip } from './OverviewStats'
import TaskStatusIcon from './TaskStatusIcon'
import { formatDueDate } from './TaskMeta'

export interface MyTasksWidgetProps {
  tasks: ClubTaskDto[]
  memberId: string
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  onOpenTask: (taskId: string) => void
  onOpenBoard: () => void
}

// In Progress first: that is what the member is working on right now.
const STATUS_ORDER: Partial<Record<ClubTaskStatus, number>> = { in_progress: 0, todo: 1 }

/**
 * Dashboard widget with the open tasks of this club that are assigned to the member (INC-20).
 * Done tasks are left out; In Progress comes before To Do, and within a status the oldest task comes first.
 */
export default function MyTasksWidget({
  tasks,
  memberId,
  isLoading = false,
  isError = false,
  onRetry,
  onOpenTask,
  onOpenBoard,
}: MyTasksWidgetProps) {
  const { t, i18n } = useTranslation()

  const myTasks = tasks
    // Shared tasks count too (INC-89).
    .filter((task) => isAssignedTo(task, memberId) && task.status !== 'done')
    .sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
        a.createdAtUtc.localeCompare(b.createdAtUtc),
    )

  return (
    <Card as="section" padding="md" aria-labelledby="my-tasks-title" data-testid="my-tasks-widget" className="flex flex-col">
      {/* Redesign: icon, title and count, with the link to the board on the right. */}
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 id="my-tasks-title" className="flex items-center gap-2 text-[15px] font-semibold text-aurora-text">
          <KindChip kind="task" className="h-7 w-7" />
          {t('widgets.myTasks.title')}
          {!isLoading && !isError && myTasks.length > 0 && (
            <Badge size="sm" data-testid="my-tasks-count">
              {t('tasks.taskCount', { count: myTasks.length })}
            </Badge>
          )}
        </h2>
        <button
          type="button"
          data-testid="my-tasks-open-board"
          onClick={onOpenBoard}
          className="shrink-0 cursor-pointer rounded text-xs font-semibold text-aurora-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
        >
          {t('widgets.myTasks.openBoard')}
        </button>
      </header>

      {isLoading ? (
        <div role="status" data-testid="my-tasks-loading" className="flex items-center gap-2 py-4 text-xs text-aurora-text-secondary">
          <Spinner size="sm" />
          {t('widgets.myTasks.loading')}
        </div>
      ) : isError ? (
        <div role="alert" data-testid="my-tasks-error" className="py-4 text-sm">
          <p className="font-medium text-aurora-danger-bright">{t('widgets.myTasks.error')}</p>
          {onRetry && (
            <Button size="sm" className="mt-3" data-testid="my-tasks-retry" onClick={onRetry}>
              {t('tasks.retry')}
            </Button>
          )}
        </div>
      ) : myTasks.length === 0 ? (
        <p data-testid="my-tasks-empty" className="py-6 text-center text-sm text-aurora-text-secondary">
          {t('widgets.myTasks.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-aurora-border" data-testid="my-tasks-list">
          {myTasks.map((task) => (
            <li key={task.id}>
              <button
                type="button"
                data-testid="my-tasks-item"
                onClick={() => onOpenTask(task.id)}
                className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-aurora-elevated/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
              >
                <TaskStatusIcon status={task.status} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-aurora-text">{task.title}</span>
                  <span className="block truncate text-xs text-aurora-text-secondary">
                    <span data-testid="my-tasks-status">{t(`tasks.columns.${task.status}`)}</span>
                    {task.dueDate && <span>, {t('widgets.myTasks.due', { date: formatDueDate(task.dueDate, i18n.language) })}</span>}
                  </span>
                  {taskAssignees(task).length > 1 && (
                    <span data-testid="my-tasks-shared" className="block text-[11px] text-aurora-text-secondary">
                      {t('widgets.myTasks.sharedWith', { count: taskAssignees(task).length - 1 })}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
