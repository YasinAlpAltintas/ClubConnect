import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import ClubCalendarGrid, { calendarFiltersKey } from './ClubCalendarGrid'
import { type ClubEventDto, type ClubTaskDto } from '../lib/api'
import '../i18n'

// INC-85: show or hide events and tasks in the calendar.

const event: ClubEventDto = {
  id: 'evt-1',
  clubId: 'club-a',
  title: 'Workshop',
  description: null,
  location: null,
  startTimeUtc: new Date(2026, 10, 18, 14).toISOString(),
  endTimeUtc: new Date(2026, 10, 18, 16).toISOString(),
  createdByMemberId: 'm',
  createdAtUtc: '2026-11-01T10:00:00Z',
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

function renderCalendar(memberId = 'alice') {
  return render(
    <ClubCalendarGrid events={[event]} tasks={[task]} currentMemberId={memberId} clubName="Robotics" initialDate={new Date(2026, 10, 15)} />,
  )
}

describe('calendar filters (INC-85)', () => {
  afterEach(() => localStorage.clear())

  it('Events and Tasks checkboxes hide and show their items right away', () => {
    renderCalendar()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Events' }))
    expect(screen.queryByTestId('calendar-event-evt-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('calendar-task-t-1')).toBeInTheDocument()
    // The month's event count still counts hidden events.
    expect(screen.getByTestId('calendar-event-count')).toHaveTextContent('1 event this month')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Events' }))
    expect(screen.getByTestId('calendar-event-evt-1')).toBeInTheDocument()
  })

  it('each checkbox carries the look of its items, so it doubles as the legend', () => {
    renderCalendar()

    const events = screen.getByRole('checkbox', { name: 'Events' }).closest('label')!
    expect(events.querySelector('.border-aurora-event')).not.toBeNull()
    const tasks = screen.getByRole('checkbox', { name: 'Tasks' }).closest('label')!
    expect(tasks.querySelector('svg.text-aurora-task')).not.toBeNull()
  })

  it('remembers the choice per member', () => {
    const { unmount } = renderCalendar('alice')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Events' }))
    unmount()

    renderCalendar('bob').unmount()
    expect(localStorage.getItem(calendarFiltersKey('bob'))).toBeNull()

    renderCalendar('alice')
    expect(screen.getByRole('checkbox', { name: 'Events' })).not.toBeChecked()
  })

  it('says so when everything is hidden, and offers to show all again', () => {
    renderCalendar()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Events' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tasks' }))
    expect(screen.getByTestId('calendar-all-hidden')).toHaveTextContent('Everything is hidden.')

    fireEvent.click(screen.getByTestId('calendar-show-all'))
    expect(screen.queryByTestId('calendar-all-hidden')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Events' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Tasks' })).toBeChecked()
    expect(screen.getByTestId('calendar-event-evt-1')).toBeInTheDocument()
  })
})
