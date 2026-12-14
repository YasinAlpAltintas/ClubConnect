import { useTranslation } from 'react-i18next'
import { type ClubTaskDto } from '../lib/api'
import { cn } from './ui'

/** A yyyy-mm-dd due date as a short local day, e.g. "20 Dec". */
// eslint-disable-next-line react-refresh/only-export-components -- a small helper shared with the overview
export function formatDueDate(dueDate: string, language: string): string {
  const [y, m, d] = dueDate.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(language, { day: 'numeric', month: 'short' })
}

export interface TaskMetaProps {
  task: ClubTaskDto
  /** Opens the linked event in the calendar (INC-75). Without it the event is plain text. */
  onOpenEvent?: (eventId: string) => void
  className?: string
}

/** The due date and the linked event of a task (INC-75); renders nothing when it has neither. */
export function TaskMeta({ task, onOpenEvent, className }: TaskMetaProps) {
  const { t, i18n } = useTranslation()
  if (!task.dueDate && !task.eventId) return null

  const eventLabel = task.eventTitle?.trim() || t('tasks.meta.event')
  const chip = 'inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium'

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {task.dueDate && (
        <span data-testid="task-due-date" className={cn(chip, 'bg-aurora-surface text-aurora-text-secondary ring-1 ring-aurora-border')}>
          {t('tasks.meta.due', { date: formatDueDate(task.dueDate, i18n.language) })}
        </span>
      )}
      {task.eventId &&
        (onOpenEvent ? (
          <button
            type="button"
            data-testid="task-event-link"
            onClick={() => onOpenEvent(task.eventId!)}
            title={t('tasks.meta.openEvent', { title: eventLabel })}
            className={cn(
              chip,
              'cursor-pointer bg-aurora-event/15 text-aurora-text hover:bg-aurora-event/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary',
            )}
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-aurora-event" />
            <span className="truncate">{eventLabel}</span>
          </button>
        ) : (
          <span data-testid="task-event-link" className={cn(chip, 'bg-aurora-event/15 text-aurora-text')}>
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-aurora-event" />
            <span className="truncate">{eventLabel}</span>
          </span>
        ))}
    </div>
  )
}
