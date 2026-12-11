import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import ClubCalendarGrid, { calendarViewKey } from './ClubCalendarGrid'
import { HOUR_HEIGHT, layoutDayEvents, startOfWeek, weekDays } from './CalendarWeekView'
import { type ClubEventDto, type ClubTaskDto } from '../lib/api'
import '../i18n'

// INC-90: a week view in the calendar.

function event(id: string, day: number, from: [number, number], to: [number, number], title = id): ClubEventDto {
  return {
    id,
    clubId: 'club-a',
    title,
    description: null,
    location: null,
    startTimeUtc: new Date(2026, 10, day, from[0], from[1]).toISOString(),
    endTimeUtc: new Date(2026, 10, day, to[0], to[1]).toISOString(),
    createdByMemberId: 'm',
    createdAtUtc: '2026-11-01T10:00:00Z',
  }
}

const task: ClubTaskDto = {
  id: 't-1',
  clubId: 'club-a',
  title: 'Print posters',
  description: null,
  status: 'todo',
  dueDate: '2026-11-19',
  createdAtUtc: '2026-11-01T10:00:00Z',
  assignees: [],
}

// Wednesday 18 November 2026: the week runs Monday 16 to Sunday 22 November.
const WEDNESDAY = new Date(2026, 10, 18)

function renderCalendar(props: Partial<React.ComponentProps<typeof ClubCalendarGrid>> = {}) {
  return render(
    <ClubCalendarGrid
      events={[event('workshop', 18, [14, 0], [16, 0], 'Workshop'), event('late', 25, [20, 0], [21, 0])]}
      tasks={[task]}
      currentMemberId="alice"
      clubName="Robotics"
      initialDate={WEDNESDAY}
      {...props}
    />,
  )
}

describe('week layout (INC-90)', () => {
  it('weeks run Monday to Sunday', () => {
    expect(startOfWeek(new Date(2026, 10, 22)).getDate()).toBe(16)
    expect(weekDays(WEDNESDAY).map((d) => d.dateString)).toEqual([
      '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22',
    ])
  })

  it('places an event at its start time with a height matching its duration', () => {
    const [block] = layoutDayEvents([event('a', 18, [14, 0], [16, 0])], '2026-11-18')
    expect(block.top).toBe(6 * HOUR_HEIGHT)
    expect(block.height).toBe(2 * HOUR_HEIGHT)
    expect(block.columns).toBe(1)
  })

  it('puts events at the same time side by side, and later ones back at full width', () => {
    const blocks = layoutDayEvents(
      [event('a', 18, [10, 0], [12, 0]), event('b', 18, [11, 0], [13, 0]), event('c', 18, [15, 0], [16, 0])],
      '2026-11-18',
    )
    const byId = Object.fromEntries(blocks.map((b) => [b.event.id, b]))
    expect([byId.a.column, byId.a.columns]).toEqual([0, 2])
    expect([byId.b.column, byId.b.columns]).toEqual([1, 2])
    expect([byId.c.column, byId.c.columns]).toEqual([0, 1])
  })

  it('keeps early, late and very short events inside 08:00–23:00', () => {
    const [early] = layoutDayEvents([event('e', 18, [6, 0], [9, 0])], '2026-11-18')
    expect(early.top).toBe(0)
    expect(early.height).toBe(HOUR_HEIGHT)
    const [overnight] = layoutDayEvents([event('o', 18, [22, 0], [22, 0])], '2026-11-18')
    expect(overnight.top + overnight.height).toBeLessThanOrEqual(15 * HOUR_HEIGHT)
    expect(overnight.height).toBe(HOUR_HEIGHT / 2)
  })
})

describe('calendar week view (INC-90)', () => {
  afterEach(() => localStorage.clear())

  it('switches between Month and Week, and remembers the choice per member', () => {
    const { unmount } = renderCalendar()
    expect(screen.getByTestId('calendar-grid')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('calendar-view-week'))
    expect(screen.getByTestId('calendar-view-week')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('calendar-week')).toBeInTheDocument()
    expect(screen.queryByTestId('calendar-grid')).not.toBeInTheDocument()
    expect(localStorage.getItem(calendarViewKey('alice'))).toBe('week')
    unmount()

    renderCalendar()
    expect(screen.getByTestId('calendar-week')).toBeInTheDocument()
  })

  it('shows Monday to Sunday with the event in its day and hour, and tasks due above the hours', () => {
    localStorage.setItem(calendarViewKey('alice'), 'week')
    renderCalendar()

    expect(screen.getByTestId('calendar-month-heading')).toHaveTextContent('16 – 22 Nov 2026')
    expect(screen.getByTestId('calendar-event-count')).toHaveTextContent('1 event this week')
    const column = screen.getByTestId('calendar-week-column-2026-11-18')
    const block = within(column).getByTestId('calendar-event-workshop')
    expect(block).toHaveTextContent('Workshop')
    expect(block).toHaveStyle({ top: `${6 * HOUR_HEIGHT}px`, height: `${2 * HOUR_HEIGHT}px` })
    expect(within(screen.getByTestId('calendar-week-tasks-2026-11-19')).getByTestId('calendar-task-t-1')).toBeInTheDocument()
  })

  it('Previous, Next and Today move one week', () => {
    localStorage.setItem(calendarViewKey('alice'), 'week')
    renderCalendar()

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByTestId('calendar-month-heading')).toHaveTextContent('23 – 29 Nov 2026')
    expect(screen.getByTestId('calendar-event-late')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    expect(screen.getByTestId('calendar-month-heading')).toHaveTextContent('9 – 15 Nov 2026')
    fireEvent.click(screen.getByTestId('calendar-today-btn'))
    expect(screen.getByTestId(`calendar-week-day-${weekDays(new Date()).find((d) => d.isToday)!.dateString}`)).toHaveAttribute('aria-current', 'date')
  })

  it('admins click an empty hour to add an event with that date and time filled in', () => {
    localStorage.setItem(calendarViewKey('alice'), 'week')
    renderCalendar({ isAdmin: true })

    fireEvent.click(screen.getByTestId('calendar-week-slot-2026-11-20-15'))

    expect(screen.getByTestId('new-event-start-time-input')).toHaveValue('2026-11-20T15:00')
    expect(screen.getByTestId('new-event-end-time-input')).toHaveValue('2026-11-20T16:00')
  })

  it('members see no add buttons in the hours', () => {
    localStorage.setItem(calendarViewKey('alice'), 'week')
    renderCalendar()
    expect(screen.queryByTestId('calendar-week-slot-2026-11-20-15')).not.toBeInTheDocument()
  })

  it('the Events and Tasks filters also work in the week view', () => {
    localStorage.setItem(calendarViewKey('alice'), 'week')
    renderCalendar()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Events' }))
    expect(screen.queryByTestId('calendar-event-workshop')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tasks' }))
    expect(screen.queryByTestId('calendar-week-tasks-row')).not.toBeInTheDocument()
    expect(screen.getByTestId('calendar-all-hidden')).toBeInTheDocument()
  })
})
