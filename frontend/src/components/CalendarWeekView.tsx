import React from 'react'
import { useTranslation } from 'react-i18next'
import { type ClubEventDto, type ClubTaskDto } from '../lib/api'

// INC-90: the week view of the club calendar. Monday to Sunday, 08:00 to 23:00; events are blocks
// at their start time with a height matching their duration, overlapping events side by side.

export const WEEK_START_HOUR = 8
export const WEEK_END_HOUR = 23
/** Height of one hour in pixels. */
export const HOUR_HEIGHT = 48
/** Short events still get a block this tall, so their title stays readable. */
const MIN_MINUTES = 30

const DAY_START = WEEK_START_HOUR * 60
const DAY_END = WEEK_END_HOUR * 60

export interface WeekDay {
  date: Date
  dateString: string
  isToday: boolean
}

export interface EventBlockLayout {
  event: ClubEventDto
  /** Pixels from the 08:00 line. */
  top: number
  height: number
  /** Column within its group of overlapping events, and how many columns that group has. */
  column: number
  columns: number
}

/** The Monday of the week that holds `date`, at midnight. */
export function startOfWeek(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return monday
}

export function toDateString(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function weekDays(date: Date, today: Date = new Date()): WeekDay[] {
  const monday = startOfWeek(date)
  const todayString = toDateString(today)
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
    const dateString = toDateString(day)
    return { date: day, dateString, isToday: dateString === todayString }
  })
}

/**
 * Places one day's events: times are clipped to 08:00–23:00, and events that overlap in time
 * share the width of the day side by side.
 */
export function layoutDayEvents(events: ClubEventDto[], dateString: string): EventBlockLayout[] {
  const items = events
    .map((event) => {
      const start = new Date(event.startTimeUtc)
      const end = new Date(event.endTimeUtc)
      const startMinutes = start.getHours() * 60 + start.getMinutes()
      // An event that runs past midnight ends at the bottom of its first day.
      const endMinutes = toDateString(end) === dateString ? end.getHours() * 60 + end.getMinutes() : DAY_END
      const from = Math.min(Math.max(startMinutes, DAY_START), DAY_END - MIN_MINUTES)
      const to = Math.min(Math.max(endMinutes, from + MIN_MINUTES), DAY_END)
      return { event, from, to }
    })
    .sort((a, b) => a.from - b.from || b.to - a.to)

  const result: EventBlockLayout[] = []
  let group: Array<{ item: (typeof items)[number]; column: number }> = []
  let columnEnds: number[] = []
  let groupEnd = -1

  const closeGroup = () => {
    for (const { item, column } of group) {
      result.push({
        event: item.event,
        top: ((item.from - DAY_START) / 60) * HOUR_HEIGHT,
        height: ((item.to - item.from) / 60) * HOUR_HEIGHT,
        column,
        columns: columnEnds.length,
      })
    }
    group = []
    columnEnds = []
  }

  for (const item of items) {
    if (item.from >= groupEnd) closeGroup()
    let column = columnEnds.findIndex((end) => end <= item.from)
    if (column === -1) {
      column = columnEnds.length
      columnEnds.push(item.to)
    } else {
      columnEnds[column] = item.to
    }
    group.push({ item, column })
    groupEnd = Math.max(groupEnd, item.to)
  }
  closeGroup()
  return result
}

export interface CalendarWeekViewProps {
  days: WeekDay[]
  eventsByDate: Map<string, ClubEventDto[]>
  tasksByDate: Map<string, ClubTaskDto[]>
  showEvents: boolean
  showTasks: boolean
  isAdmin: boolean
  /** Admins: an empty hour was clicked. */
  onSlotClick: (dateString: string, hour: number) => void
  renderEvent: (event: ClubEventDto, style: React.CSSProperties) => React.ReactNode
  renderTask: (task: ClubTaskDto) => React.ReactNode
}

export default function CalendarWeekView({
  days,
  eventsByDate,
  tasksByDate,
  showEvents,
  showTasks,
  isAdmin,
  onSlotClick,
  renderEvent,
  renderTask,
}: CalendarWeekViewProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'nl' || i18n.language === 'nl-BE' ? 'nl-BE' : 'en-GB'
  const hours = Array.from({ length: WEEK_END_HOUR - WEEK_START_HOUR }, (_, i) => WEEK_START_HOUR + i)
  const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`
  const columns = 'grid grid-cols-[3rem_repeat(7,minmax(0,1fr))]'

  return (
    <div className="overflow-x-auto pt-4" data-testid="calendar-week">
      <div className="min-w-[640px] pb-2">
        {/* Day headers */}
        <div className={`${columns} gap-x-1 pb-2`}>
          <span aria-hidden="true" />
          {days.map((day) => (
            <div
              key={day.dateString}
              data-testid={`calendar-week-day-${day.dateString}`}
              aria-current={day.isToday ? 'date' : undefined}
              className="flex flex-col items-center gap-0.5 text-center"
            >
              <span className="text-xs font-semibold text-aurora-text-secondary">
                {day.date.toLocaleDateString(locale, { weekday: 'short' })}
              </span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                  day.isToday ? 'bg-aurora-primary text-aurora-on-accent' : 'text-aurora-text'
                }`}
              >
                {day.date.getDate()}
              </span>
            </div>
          ))}
        </div>

        {/* Tasks due that day, above the hours */}
        {showTasks && (
          <div className={`${columns} gap-x-1 border-y border-aurora-border/60 py-1.5`} data-testid="calendar-week-tasks-row">
            <span className="self-center pr-1 text-right text-[10px] font-semibold leading-tight text-aurora-text-secondary">
              {t('calendar.week.tasksDue')}
            </span>
            {days.map((day) => (
              <div key={day.dateString} data-testid={`calendar-week-tasks-${day.dateString}`} className="min-w-0 space-y-1">
                {(tasksByDate.get(day.dateString) ?? []).map((task) => (
                  <React.Fragment key={task.id}>{renderTask(task)}</React.Fragment>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Hours */}
        <div className={`${columns} gap-x-1 pt-2`}>
          {/* Each label sits centred on its hour line; the last line is 23:00. */}
          <div aria-hidden="true" data-testid="calendar-week-hours" className="relative" style={{ height: hours.length * HOUR_HEIGHT }}>
            {[...hours, WEEK_END_HOUR].map((hour, i) => (
              <span
                key={hour}
                style={{ top: i * HOUR_HEIGHT }}
                className="absolute right-1 -translate-y-1/2 text-[10px] tabular-nums text-aurora-text-muted"
              >
                {hourLabel(hour)}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const dayLabel = day.date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })
            return (
              <div
                key={day.dateString}
                data-testid={`calendar-week-column-${day.dateString}`}
                className={`relative border-b border-aurora-border/50 ${day.isToday ? 'bg-aurora-primary/5' : ''}`}
                style={{ height: hours.length * HOUR_HEIGHT }}
              >
                {hours.map((hour) =>
                  isAdmin ? (
                    <button
                      key={hour}
                      type="button"
                      data-testid={`calendar-week-slot-${day.dateString}-${String(hour).padStart(2, '0')}`}
                      aria-label={t('calendar.week.addAt', { day: dayLabel, time: hourLabel(hour) })}
                      title={t('calendar.week.addAt', { day: dayLabel, time: hourLabel(hour) })}
                      onClick={() => onSlotClick(day.dateString, hour)}
                      style={{ height: HOUR_HEIGHT }}
                      className="block w-full cursor-pointer border-t border-aurora-border/50 transition-colors hover:bg-aurora-elevated/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aurora-primary"
                    />
                  ) : (
                    <div key={hour} style={{ height: HOUR_HEIGHT }} className="border-t border-aurora-border/50" />
                  ),
                )}
                {showEvents &&
                  layoutDayEvents(eventsByDate.get(day.dateString) ?? [], day.dateString).map((block) => (
                    <React.Fragment key={block.event.id}>
                      {renderEvent(block.event, {
                        position: 'absolute',
                        top: block.top,
                        height: block.height,
                        left: `calc(${(block.column / block.columns) * 100}% + 1px)`,
                        width: `calc(${100 / block.columns}% - 2px)`,
                      })}
                    </React.Fragment>
                  ))}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
