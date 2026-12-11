import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ClubCalendarGrid, { calendarFiltersKey } from './ClubCalendarGrid'
import { type ClubEventDto, type ClubTaskDto } from '../lib/api'
import '../i18n'

// INC-76: task due dates in the calendar.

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
  task({ id: 't-todo', title: 'Print posters', dueDate: '2026-11-18' }),
  task({ id: 't-doing', title: 'Book the hall', status: 'in_progress', dueDate: '2026-11-18', assignees: [{ memberId: 'me', displayName: 'Me' }] }),
  task({ id: 't-done', title: 'Finished', status: 'done', dueDate: '2026-11-18' }),
  task({ id: 't-nodate', title: 'Someday' }),
]

const event = (id: string, day: number): ClubEventDto => ({
  id,
  clubId: 'club-a',
  title: `Event ${id}`,
  description: null,
  location: null,
  startTimeUtc: new Date(2026, 10, day, 14).toISOString(),
  endTimeUtc: new Date(2026, 10, day, 16).toISOString(),
  createdByMemberId: 'm',
  createdAtUtc: '2026-11-01T10:00:00Z',
})

function renderCalendar(props: Partial<Parameters<typeof ClubCalendarGrid>[0]> = {}) {
  const onOpenTask = vi.fn()
  render(
    <ClubCalendarGrid
      events={[]}
      clubName="Robotics"
      initialDate={new Date(2026, 10, 15)}
      tasks={tasks}
      currentMemberId="me"
      onOpenTask={onOpenTask}
      {...props}
    />,
  )
  return { onOpenTask }
}

describe('tasks in the calendar (INC-76)', () => {
  afterEach(() => localStorage.clear())

  it('shows open tasks on their due day, not done tasks or tasks without a date', () => {
    renderCalendar()

    const day = screen.getByTestId('calendar-day-2026-11-18')
    expect(within(day).getByTestId('calendar-task-t-todo')).toHaveTextContent('Print posters')
    expect(within(day).getByTestId('calendar-task-t-doing')).toHaveTextContent('Book the hall')
    expect(screen.queryByTestId('calendar-task-t-done')).not.toBeInTheDocument()
    expect(screen.queryByTestId('calendar-task-t-nodate')).not.toBeInTheDocument()
  })

  it('marks tasks as tasks with their status, and my own with "You"', () => {
    renderCalendar()

    const doing = screen.getByTestId('calendar-task-t-doing')
    expect(doing).toHaveAttribute('data-kind', 'task')
    expect(doing).toHaveAttribute('data-status', 'in_progress')
    expect(doing).toHaveTextContent('In Progress')
    expect(within(doing).getByTestId('calendar-task-you')).toHaveTextContent('You')
    expect(within(screen.getByTestId('calendar-task-t-todo')).queryByTestId('calendar-task-you')).not.toBeInTheDocument()
  })

  it('opens the task when clicked', () => {
    const { onOpenTask } = renderCalendar()

    fireEvent.click(screen.getByTestId('calendar-task-t-todo'))

    expect(onOpenTask).toHaveBeenCalledWith('t-todo')
  })

  it('the Tasks checkbox hides them, and the choice is remembered (INC-85)', () => {
    renderCalendar()

    const toggle = screen.getByRole('checkbox', { name: 'Tasks' })
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)

    expect(toggle).not.toBeChecked()
    expect(screen.queryByTestId('calendar-task-t-todo')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(calendarFiltersKey('me'))!)).toEqual({ events: true, tasks: false })
  })

  it('starts hidden when that was the last choice, also from the old INC-76 switch', () => {
    localStorage.setItem('clubconnect_calendar_show_tasks', 'false')
    renderCalendar()

    expect(screen.getByRole('checkbox', { name: 'Tasks' })).not.toBeChecked()
    expect(screen.queryByTestId('calendar-task-t-todo')).not.toBeInTheDocument()
  })

  it('lists at most 3 items per day, events first, and counts the rest', () => {
    renderCalendar({ events: [event('e1', 18), event('e2', 18)] })

    const day = screen.getByTestId('calendar-day-2026-11-18')
    expect(within(day).getAllByRole('button')).toHaveLength(3)
    expect(within(day).getByTestId('calendar-task-t-todo')).toBeInTheDocument()
    expect(within(day).getByTestId('calendar-day-more-2026-11-18')).toHaveTextContent('+1 more')
  })

  it('shows no Tasks checkbox when the calendar gets no tasks', () => {
    renderCalendar({ tasks: undefined })

    expect(screen.queryByRole('checkbox', { name: 'Tasks' })).not.toBeInTheDocument()
  })
})
