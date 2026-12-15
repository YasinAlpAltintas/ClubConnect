import { useTranslation } from 'react-i18next'
import { type ClubEventDto } from '../lib/api'
import { Badge, Button, Card, Spinner } from './ui'
import { KindChip } from './OverviewStats'
import { isOnline } from '../lib/meetingLinks'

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

  const monthFormat = new Intl.DateTimeFormat(i18n.language, { month: 'short' })
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' })
  const timeFormat = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

  return (
    <Card as="section" padding="md" aria-labelledby="next-events-title" data-testid="next-events-widget" className="flex flex-col">
      {/* Redesign: icon, title and the link to the calendar on one line. */}
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 id="next-events-title" className="flex items-center gap-2 text-[15px] font-semibold text-aurora-text">
          <KindChip kind="event" className="h-7 w-7" />
          {t('widgets.nextEvents.title')}
        </h2>
        <button
          type="button"
          data-testid="next-events-open-calendar"
          onClick={onOpenCalendar}
          className="cursor-pointer rounded text-xs font-semibold text-aurora-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
        >
          {t('widgets.nextEvents.openCalendar')}
        </button>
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
        <p data-testid="next-events-empty" className="py-6 text-center text-sm text-aurora-text-secondary">
          {t('widgets.nextEvents.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-aurora-border" data-testid="next-events-list">
          {nextEvents.map((event) => {
            const start = new Date(event.startTimeUtc)
            const end = new Date(event.endTimeUtc)
            return (
              <li key={event.id}>
                <button
                  type="button"
                  data-testid="next-events-item"
                  onClick={() => onOpenEvent(event)}
                  className="-mx-2 grid w-[calc(100%+1rem)] cursor-pointer grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-4 rounded-lg px-2 py-3 text-left transition-colors hover:bg-aurora-elevated/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                >
                  {/* Date tile in the event colour. */}
                  <span aria-hidden="true" className="rounded-lg bg-aurora-event/10 py-1.5 text-center">
                    <span className="block text-xs font-semibold text-aurora-event">{monthFormat.format(start)}</span>
                    <span className="block text-lg font-bold leading-tight text-aurora-text">{start.getDate()}</span>
                  </span>
                  <span className="min-w-0">
                    <span data-testid="next-events-title" className="block truncate text-sm font-semibold text-aurora-text">
                      {event.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-aurora-text-secondary">
                      <time dateTime={event.startTimeUtc} data-testid="next-events-when">
                        {/* The date tile is hidden from screen readers, so they hear the date here. */}
                        <span className="sr-only">{dateFormat.format(start)}, </span>
                        {t('widgets.nextEvents.when', { from: timeFormat.format(start), to: timeFormat.format(end) })}
                      </time>
                      {event.location && <span data-testid="next-events-location">, {event.location}</span>}
                      {isOnline(event.mode) && <span data-testid="next-events-online">, {t('calendar.format.online_badge')}</span>}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    {Boolean(event.attendeeCount) && (
                      <span className="text-xs text-aurora-text-secondary tabular-nums">
                        {t('widgets.nextEvents.going', { count: event.attendeeCount })}
                      </span>
                    )}
                    {event.isAttending && (
                      <Badge size="sm" tone="success" data-testid="next-events-attending">
                        {t('calendar.rsvp.youAreAttending')}
                      </Badge>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
