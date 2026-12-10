import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import ClubCalendarGrid from './ClubCalendarGrid'
import CreateTaskModal from './CreateTaskModal'
import KanbanBoard from './KanbanBoard'
import TaskDetailsModal from './TaskDetailsModal'
import { localDateOf, type ClubEventDto, type ClubTaskDto } from '../lib/api'
import '../i18n'

// INC-75: link a task to an event.

const demoDay: ClubEventDto = {
  id: 'evt-demo',
  clubId: 'club-a',
  title: 'Demo Day',
  description: null,
  location: null,
  startTimeUtc: '2026-11-18T14:00:00Z',
  endTimeUtc: '2026-11-18T16:00:00Z',
  createdByMemberId: 'm-admin',
  createdAtUtc: '2026-11-01T10:00:00Z',
}
const party: ClubEventDto = { ...demoDay, id: 'evt-party', title: 'Party', startTimeUtc: '2026-11-25T18:00:00Z', endTimeUtc: '2026-11-25T21:00:00Z' }

const task = (overrides: Partial<ClubTaskDto> = {}): ClubTaskDto => ({
  id: 't-1',
  clubId: 'club-a',
  title: 'Print posters',
  description: null,
  status: 'todo',
  createdAtUtc: '2026-11-01T10:00:00Z',
  assignees: [],
  ...overrides,
})

describe('the task form (INC-75)', () => {
  function renderForm(props: Partial<Parameters<typeof CreateTaskModal>[0]> = {}) {
    const createTaskFn = vi.fn().mockResolvedValue(task())
    const updateTaskFn = vi.fn().mockResolvedValue(task())
    const onCreated = vi.fn()
    render(
      <CreateTaskModal
        clubId="club-a"
        token="tok"
        members={[]}
        events={[party, demoDay]}
        onClose={vi.fn()}
        onCreated={onCreated}
        createTaskFn={createTaskFn}
        updateTaskFn={updateTaskFn}
        {...props}
      />,
    )
    return { createTaskFn, updateTaskFn, onCreated }
  }

  it('lists the club events by date; picking one fills an empty due date with its day', () => {
    renderForm()

    const select = screen.getByTestId('new-task-event-select') as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['', 'evt-demo', 'evt-party'])

    fireEvent.change(select, { target: { value: 'evt-demo' } })
    expect(screen.getByTestId('new-task-due-date-input')).toHaveValue(localDateOf(demoDay.startTimeUtc))
  })

  it('keeps a due date the member already chose, and it can still be changed', async () => {
    const { createTaskFn } = renderForm()

    fireEvent.change(screen.getByTestId('new-task-title-input'), { target: { value: 'Print posters' } })
    fireEvent.change(screen.getByTestId('new-task-due-date-input'), { target: { value: '2026-11-10' } })
    fireEvent.change(screen.getByTestId('new-task-event-select'), { target: { value: 'evt-demo' } })
    expect(screen.getByTestId('new-task-due-date-input')).toHaveValue('2026-11-10')

    fireEvent.click(screen.getByTestId('new-task-submit-btn'))
    await waitFor(() => expect(createTaskFn).toHaveBeenCalled())
    expect(createTaskFn.mock.calls[0][1]).toMatchObject({ title: 'Print posters', eventId: 'evt-demo', dueDate: '2026-11-10' })
  })

  it('starts on the event when opened from it', () => {
    renderForm({ initialEventId: 'evt-demo' })

    expect(screen.getByTestId('new-task-event-select')).toHaveValue('evt-demo')
    expect(screen.getByTestId('new-task-due-date-input')).toHaveValue(localDateOf(demoDay.startTimeUtc))
  })

  it('edits a task: prefilled, saves every field, and can remove the event link', async () => {
    const { updateTaskFn, createTaskFn } = renderForm({
      task: task({ description: 'A3', dueDate: '2026-11-17', eventId: 'evt-demo', eventTitle: 'Demo Day' }),
    })

    expect(screen.getByTestId('edit-task-modal')).toBeInTheDocument()
    expect(screen.getByTestId('new-task-title-input')).toHaveValue('Print posters')
    expect(screen.queryByTestId('new-task-assignee-list')).not.toBeInTheDocument()

    fireEvent.change(screen.getByTestId('new-task-event-select'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('new-task-submit-btn'))

    await waitFor(() => expect(updateTaskFn).toHaveBeenCalledWith(
      'club-a', 't-1', { title: 'Print posters', description: 'A3', dueDate: '2026-11-17', eventId: null }, 'tok'))
    expect(createTaskFn).not.toHaveBeenCalled()
  })
})

describe('a linked task on the board and in its window (INC-75)', () => {
  const linked = task({ dueDate: '2026-11-17', eventId: 'evt-demo', eventTitle: 'Demo Day' })

  it('the card shows the due date and the event; clicking the event opens it', () => {
    const onOpenEvent = vi.fn()
    render(<KanbanBoard tasks={[linked, task({ id: 't-2', title: 'Plain' })]} onOpenEvent={onOpenEvent} />)

    const card = screen.getByTestId('kanban-task-t-1')
    expect(within(card).getByTestId('task-due-date')).toHaveTextContent(/Due (17 Nov|Nov 17)/)
    fireEvent.click(within(card).getByTestId('task-event-link'))
    expect(onOpenEvent).toHaveBeenCalledWith('evt-demo')
    expect(within(screen.getByTestId('kanban-task-t-2')).queryByTestId('task-event-link')).not.toBeInTheDocument()
  })

  it('the task window shows the event and an Edit button for admins', () => {
    const onEdit = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TaskDetailsModal clubId="club-a" task={linked} onClose={vi.fn()} onEdit={onEdit} getCommentsFn={vi.fn().mockResolvedValue([])} />
      </QueryClientProvider>,
    )

    expect(screen.getByTestId('task-event-link')).toHaveTextContent('Demo Day')
    fireEvent.click(screen.getByTestId('task-details-edit'))
    expect(onEdit).toHaveBeenCalled()
  })
})

describe('the event window lists its tasks (INC-75)', () => {
  const tasks = [
    task({ id: 't-1', title: 'Print posters', status: 'in_progress', eventId: 'evt-demo', assignees: [{ memberId: 'm-1', displayName: 'Sara' }] }),
    task({ id: 't-2', title: 'Book the hall', eventId: 'evt-demo' }),
    task({ id: 't-3', title: 'Other event', eventId: 'evt-party' }),
  ]

  function renderCalendar(isAdmin: boolean) {
    const onOpenTask = vi.fn()
    const onAddTaskForEvent = vi.fn()
    render(
      <ClubCalendarGrid
        events={[demoDay, party]}
        clubName="Robotics"
        initialDate={new Date(2026, 10, 15)}
        initialEventId="evt-demo"
        isAdmin={isAdmin}
        tasks={tasks}
        onOpenTask={onOpenTask}
        onAddTaskForEvent={onAddTaskForEvent}
      />,
    )
    return { onOpenTask, onAddTaskForEvent }
  }

  it('opens the given event with its linked tasks, status and assignees', () => {
    const { onOpenTask } = renderCalendar(false)

    const items = within(screen.getByTestId('event-tasks-list')).getAllByTestId('event-task-item')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Print posters')
    expect(items[0]).toHaveTextContent('In Progress')
    expect(items[0]).toHaveTextContent('Sara')
    expect(items[1]).toHaveTextContent('Unassigned')
    expect(screen.queryByTestId('event-add-task-btn')).not.toBeInTheDocument()

    fireEvent.click(items[0])
    expect(onOpenTask).toHaveBeenCalledWith('t-1')
  })

  it('lets an admin add a task for this event', () => {
    const { onAddTaskForEvent } = renderCalendar(true)

    fireEvent.click(screen.getByTestId('event-add-task-btn'))

    expect(onAddTaskForEvent).toHaveBeenCalledWith('evt-demo')
  })
})
