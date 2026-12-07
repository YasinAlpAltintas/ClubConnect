import { useTranslation } from 'react-i18next'
import { type ClubEventDto } from '../lib/api'
import { Badge, Button, Card, Spinner } from './ui'

export interface NextEventsWidgetProps {
  events: ClubEventDto[]
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  /** Opens the club calendar at this event. */
  onOpenEvent: (event: ClubEventDto) => void
  onOpenCalendar: () => void
  /** The current time; only for tests. */
  now?: Date
}

/** Number of events the widget shows (INC-21). */
export const NEXT_EVENTS_LIMIT = 3

/**
 * Dashboard widget with the next events of the club (INC-21): events that have not ended yet,
 * soonest first, at most three. An event that is happening right now still counts as upcoming.
 */
export default function NextEventsWidget({
  events,
  isLoading = false,
  isError = false,
  onRetry,
  onOpenEvent,
  onOpenCalendar,
  now = new Date(),
}: NextEventsWidgetProps) {
  const { t, i18n } = useTranslation()

  const nextEvents = events
    .filter((event) => new Date(event.endTimeUtc).getTime() > now.getTime())
    .sort((a, b) => new Date(a.startTimeUtc).getTime() - new Date(b.startTimeUtc).getTime())
    .slice(0, NEXT_EVENTS_LIMIT)

  const dateFormat = new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric', month: 'short' })
  const timeFormat = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' })

  return (
    <Card as="section" padding="md" aria-labelledby="next-events-title" data-testid="next-events-widget" className="flex flex-col">
      <header className="mb-3">
        <h2 id="next-events-title" className="text-sm font-bold text-aurora-text">
          {t('widgets.nextEvents.title')}
        </h2>
      </header>

      {isLoading ? (
        <div role="status" data-testid="next-events-loading" className="flex items-center gap-2 py-4 text-xs text-aurora-text-secondary">
          <Spinner size="sm" />
          {t('widgets.nextEvents.loading')}
        </div>
      ) : isError ? (
        <div role="alert" data-testid="next-events-error" className="py-4 text-sm">
          <p className="font-medium text-aurora-danger-bright">{t('widgets.nextEvents.error')}</p>
          {onRetry && (
            <Button size="sm" className="mt-3" data-testid="next-events-retry" onClick={onRetry}>
              {t('tasks.retry')}
            </Button>
          )}
        </div>
      ) : nextEvents.length === 0 ? (
        <p data-testid="next-events-empty" className="py-4 text-sm text-aurora-text-muted">
          {t('widgets.nextEvents.empty')}
        </p>
      ) : (
        <ul className="space-y-2" data-testid="next-events-list">
          {nextEvents.map((event) => {
            const start = new Date(event.startTimeUtc)
            const end = new Date(event.endTimeUtc)
            return (
              <li key={event.id}>
                <button
                  type="button"
                  data-testid="next-events-item"
                  onClick={() => onOpenEvent(event)}
                  className="flex w-full cursor-pointer items-start gap-3 rounded-xl bg-aurora-elevated px-3 py-2 text-left ring-1 ring-aurora-border hover:ring-aurora-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                >
                  <span className="min-w-0 flex-1">
                    <span data-testid="next-events-title" className="block truncate text-sm font-medium text-aurora-text">
                      {event.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-aurora-text-secondary">
                      <time dateTime={event.startTimeUtc} data-testid="next-events-when">
                        {dateFormat.format(start)}, {timeFormat.format(start)}–{timeFormat.format(end)}
                      </time>
                      {event.location && <span data-testid="next-events-location"> · {event.location}</span>}
                    </span>
                  </span>
                  {event.isAttending && (
                    <Badge size="sm" tone="success" data-testid="next-events-attending">
                      {t('calendar.rsvp.youAreAttending')}
                    </Badge>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-auto pt-3">
        <Button variant="secondary" size="sm" data-testid="next-events-open-calendar" onClick={onOpenCalendar}>
          {t('widgets.nextEvents.openCalendar')}
        </Button>
      </div>
    </Card>
  )
}
