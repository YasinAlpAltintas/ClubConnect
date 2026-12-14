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
  // Redesign: the event as a small tag in the event colour; the due date as plain text.
  const chip = 'inline-flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold'

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {task.dueDate && (
        <span data-testid="task-due-date" className="text-xs text-aurora-text-secondary">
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
              'cursor-pointer bg-aurora-event/10 text-aurora-event hover:bg-aurora-event/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary',
            )}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M7 3v3M17 3v3M3.5 9h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5z" /></svg>
            <span className="truncate">{eventLabel}</span>
          </button>
        ) : (
          <span data-testid="task-event-link" className={cn(chip, 'bg-aurora-event/10 text-aurora-event')}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M7 3v3M17 3v3M3.5 9h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5z" /></svg>
            <span className="truncate">{eventLabel}</span>
          </span>
        ))}
    </div>
  )
}
