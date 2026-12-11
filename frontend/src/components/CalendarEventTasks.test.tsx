import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import ClubCalendarGrid from './ClubCalendarGrid'
import { type ClubEventDto, type ClubTaskDto } from '../lib/api'
import '../i18n'

// INC-91: which tasks belong to which event, in the month view.

const demoDay: ClubEventDto = {
  id: 'evt-demo',
  clubId: 'club-a',
  title: 'Demo Day',
  description: null,
  location: null,
  startTimeUtc: new Date(2026, 10, 20, 14).toISOString(),
  endTimeUtc: new Date(2026, 10, 20, 16).toISOString(),
  createdByMemberId: 'm',
  createdAtUtc: '2026-11-01T10:00:00Z',
}
const party: ClubEventDto = { ...demoDay, id: 'evt-party', title: 'Party', startTimeUtc: new Date(2026, 10, 25, 18).toISOString() }

const task = (overrides: Partial<ClubTaskDto>): ClubTaskDto => ({
  id: 't',
  clubId: 'club-a',
  title: 'Task',
  description: null,
  status: 'todo',
  createdAtUtc: '2026-11-01T10:00:00Z',
  assignees: [],
  ...overrides,
})

const tasks = [
  task({ id: 't-posters', title: 'Print posters', dueDate: '2026-11-18', eventId: 'evt-demo', eventTitle: 'Demo Day' }),
  task({ id: 't-hall', title: 'Book the hall', status: 'in_progress', dueDate: '2026-11-19', eventId: 'evt-demo', eventTitle: 'Demo Day' }),
  task({ id: 't-done', title: 'Invite jury', status: 'done', dueDate: '2026-11-10', eventId: 'evt-demo', eventTitle: 'Demo Day' }),
  task({ id: 't-plain', title: 'Clean the lab', dueDate: '2026-11-18' }),
]

function renderCalendar() {
  render(
    <ClubCalendarGrid events={[demoDay, party]} clubName="Robotics" initialDate={new Date(2026, 10, 15)} tasks={tasks} onOpenTask={() => {}} />,
  )
}

describe('event and task links in the calendar (INC-91)', () => {
  afterEach(() => localStorage.clear())

  it('an event with linked tasks shows done of total; an event without shows nothing', () => {
    renderCalendar()

    const counter = screen.getByTestId('calendar-event-progress-evt-demo')
    expect(counter).toHaveTextContent('1/3')
    expect(counter).toHaveAccessibleName('1 of 3 tasks done')
    expect(screen.queryByTestId('calendar-event-progress-evt-party')).not.toBeInTheDocument()
  })

  it('a linked task shows an event icon that names the event', () => {
    renderCalendar()

    const icon = within(screen.getByTestId('calendar-task-t-posters')).getByTestId('calendar-task-event-icon')
    expect(icon).toHaveAttribute('title', 'For event: Demo Day')
    expect(within(screen.getByTestId('calendar-task-t-plain')).queryByTestId('calendar-task-event-icon')).not.toBeInTheDocument()
  })

  it('pointing at an event highlights its tasks, and pointing at a task highlights its event', () => {
    renderCalendar()

    fireEvent.mouseEnter(screen.getByTestId('calendar-event-evt-demo'))
    expect(screen.getByTestId('calendar-task-t-posters')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('calendar-task-t-hall')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('calendar-task-t-plain')).not.toHaveAttribute('data-highlighted')

    fireEvent.mouseLeave(screen.getByTestId('calendar-event-evt-demo'))
    expect(screen.getByTestId('calendar-task-t-posters')).not.toHaveAttribute('data-highlighted')

    // Keyboard focus does the same as pointing.
    fireEvent.focus(screen.getByTestId('calendar-task-t-hall'))
    expect(screen.getByTestId('calendar-event-evt-demo')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('calendar-event-evt-party')).not.toHaveAttribute('data-highlighted')
  })

  it('a legend explains the icons, and hides with the tasks', () => {
    renderCalendar()

    const legend = screen.getByTestId('calendar-legend')
    for (const text of ['Event', 'Task to do', 'Task in progress', 'Task for an event', 'Tasks done of total']) {
      expect(legend).toHaveTextContent(text)
    }

    fireEvent.click(screen.getByRole('switch', { name: 'Show tasks' }))
    expect(screen.queryByTestId('calendar-legend')).not.toBeInTheDocument()
  })
})
