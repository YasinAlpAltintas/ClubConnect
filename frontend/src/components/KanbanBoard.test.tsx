import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import KanbanBoard from './KanbanBoard'
import { type ClubMemberDto, type ClubTaskDto } from '../lib/api'

const task = (overrides: Partial<ClubTaskDto>): ClubTaskDto => ({
  id: 'task-id',
  clubId: 'club-a',
  title: 'Task',
  description: null,
  status: 'todo',
  assigneeMemberId: null,
  assigneeDisplayName: null,
  createdAtUtc: '2026-11-01T10:00:00Z',
  ...overrides,
})

const sampleTasks: ClubTaskDto[] = [
  task({
    id: 'a-t1',
    title: 'Book the hall',
    description: 'Reserve the main hall for Friday',
    status: 'todo',
    assigneeMemberId: 'm-1',
    assigneeDisplayName: 'Alice Admin',
  }),
  task({ id: 'a-t2', title: 'Order new boards', status: 'in_progress' }),
  task({ id: 'a-t3', title: 'Send newsletter', status: 'done', assigneeMemberId: 'm-2', assigneeDisplayName: 'Bob' }),
]

describe('KanbanBoard', () => {
  it('renders To Do, In Progress and Done columns in that order (TC-27-01)', () => {
    render(<KanbanBoard tasks={sampleTasks} />)

    const headings = within(screen.getByTestId('kanban-board'))
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent)
    expect(headings).toEqual(['To Do', 'In Progress', 'Done'])
  })

  it('groups each task in the column matching its saved status (TC-27-02)', () => {
    render(<KanbanBoard tasks={sampleTasks} />)

    expect(within(screen.getByTestId('kanban-column-todo')).getByText('Book the hall')).toBeInTheDocument()
    expect(within(screen.getByTestId('kanban-column-in_progress')).getByText('Order new boards')).toBeInTheDocument()
    expect(within(screen.getByTestId('kanban-column-done')).getByText('Send newsletter')).toBeInTheDocument()
    expect(within(screen.getByTestId('kanban-column-todo')).queryByText('Send newsletter')).not.toBeInTheDocument()
    expect(screen.getByTestId('kanban-column-count-todo')).toHaveTextContent('1 task')
  })

  it('shows title, description and assignee name on a card (TC-27-03)', () => {
    render(<KanbanBoard tasks={sampleTasks} />)

    const card = screen.getByTestId('kanban-task-a-t1')
    expect(within(card).getByTestId('kanban-task-title')).toHaveTextContent('Book the hall')
    expect(within(card).getByTestId('kanban-task-description')).toHaveTextContent('Reserve the main hall for Friday')
    expect(within(card).getByTestId('kanban-task-assignee')).toHaveTextContent('Alice Admin')
  })

  it('shows Unassigned when a task has no assignee (TC-27-04)', () => {
    render(<KanbanBoard tasks={sampleTasks} />)

    const card = screen.getByTestId('kanban-task-a-t2')
    expect(within(card).getByTestId('kanban-task-assignee')).toHaveTextContent('Unassigned')
    expect(within(card).queryByTestId('kanban-task-description')).not.toBeInTheDocument()
  })

  it('keeps an empty column visible with a placeholder (TC-27-05)', () => {
    render(<KanbanBoard tasks={sampleTasks.filter((t) => t.status !== 'done')} />)

    expect(screen.getByTestId('kanban-column-done')).toBeInTheDocument()
    expect(screen.getByTestId('kanban-column-empty-done')).toHaveTextContent('No tasks here')
    expect(screen.queryByTestId('kanban-empty-board')).not.toBeInTheDocument()
  })

  it('shows all columns plus an empty-board state when there are no tasks (TC-27-06)', () => {
    render(<KanbanBoard tasks={[]} />)

    expect(screen.getByTestId('kanban-empty-board')).toHaveTextContent('No tasks yet')
    expect(screen.getByTestId('kanban-column-todo')).toBeInTheDocument()
    expect(screen.getByTestId('kanban-column-in_progress')).toBeInTheDocument()
    expect(screen.getByTestId('kanban-column-done')).toBeInTheDocument()
    expect(screen.queryByTestId('kanban-error')).not.toBeInTheDocument()
  })

  it('shows a loading state instead of a false empty board (TC-27-07)', () => {
    render(<KanbanBoard tasks={[]} isLoading />)

    expect(screen.getByTestId('kanban-loading')).toBeInTheDocument()
    expect(screen.queryByTestId('kanban-empty-board')).not.toBeInTheDocument()
    expect(screen.queryByTestId('kanban-board')).not.toBeInTheDocument()
  })

  it('shows an error with retry instead of stale or empty content (TC-27-08)', () => {
    const onRetry = vi.fn()
    render(<KanbanBoard tasks={sampleTasks} isError onRetry={onRetry} />)

    expect(screen.getByTestId('kanban-error')).toHaveTextContent('Failed to load the task board')
    expect(screen.queryByTestId('kanban-board')).not.toBeInTheDocument()
    expect(screen.queryByTestId('kanban-empty-board')).not.toBeInTheDocument()
    expect(screen.queryByText('Book the hall')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('kanban-retry-btn'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  describe('assigning tasks (INC-38)', () => {
    const members: ClubMemberDto[] = [
      { memberId: 'm-1', displayName: 'Alice Admin', email: 'alice@example.com', role: 'Club Admin', joinedAtUtc: '2026-09-01T10:00:00Z' },
      { memberId: 'm-3', displayName: 'Carla', email: 'carla@example.com', role: 'Club Member', joinedAtUtc: '2026-09-02T10:00:00Z' },
    ]

    function selectFor(taskId: string) {
      return within(screen.getByTestId(`kanban-task-${taskId}`)).getByTestId('kanban-task-assignee-select') as HTMLSelectElement
    }

    it('shows plain text, not a picker, to members who cannot manage tasks', () => {
      render(<KanbanBoard tasks={sampleTasks} members={members} onAssign={vi.fn()} />)

      expect(screen.queryByTestId('kanban-task-assignee-select')).not.toBeInTheDocument()
      expect(screen.getAllByTestId('kanban-task-assignee')[0]).toHaveTextContent('Alice Admin')
    })

    it('lets an admin pick a club member, and shows the current assignee as selected (TC-38-01, TC-38-02)', async () => {
      const onAssign = vi.fn().mockResolvedValue(undefined)
      render(<KanbanBoard tasks={sampleTasks} canManage members={members} onAssign={onAssign} />)

      const select = selectFor('a-t1')
      expect(select.value).toBe('m-1')
      expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['Unassigned', 'Alice Admin', 'Carla'])

      fireEvent.change(select, { target: { value: 'm-3' } })

      await waitFor(() => expect(onAssign).toHaveBeenCalledWith('a-t1', 'm-3'))
    })

    it('sends null when the admin picks Unassigned (TC-38-04)', async () => {
      const onAssign = vi.fn().mockResolvedValue(undefined)
      render(<KanbanBoard tasks={sampleTasks} canManage members={members} onAssign={onAssign} />)

      fireEvent.change(selectFor('a-t1'), { target: { value: '' } })

      await waitFor(() => expect(onAssign).toHaveBeenCalledWith('a-t1', null))
    })

    it('shows an error and keeps the previous assignee when saving fails (TC-38-05)', async () => {
      const onAssign = vi.fn().mockRejectedValue(new Error('The selected assignee is not a member of this club.'))
      render(<KanbanBoard tasks={sampleTasks} canManage members={members} onAssign={onAssign} />)

      fireEvent.change(selectFor('a-t1'), { target: { value: 'm-3' } })

      expect(await screen.findByTestId('kanban-task-assign-error')).toHaveTextContent('could not be changed')
      expect(selectFor('a-t1').value).toBe('m-1')
    })
  })

  describe('changing the status with the dropdown (INC-35)', () => {
    function statusSelectFor(taskId: string) {
      return within(screen.getByTestId(`kanban-task-${taskId}`)).getByTestId('kanban-task-status-select') as HTMLSelectElement
    }

    it('shows the saved status of each card, with the three columns as options, keyboard-operable as a native select', () => {
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={vi.fn()} />)

      const select = statusSelectFor('a-t2')
      expect(select.value).toBe('in_progress')
      expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['To Do', 'In Progress', 'Done'])
      expect(screen.getByLabelText('Status of Order new boards')).toBe(select)
    })

    it('saves any transition, including reopening a done task (TC-35-01, TC-35-03)', async () => {
      const onStatusChange = vi.fn().mockResolvedValue(undefined)
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={onStatusChange} />)

      fireEvent.change(statusSelectFor('a-t1'), { target: { value: 'in_progress' } })
      await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith('a-t1', 'in_progress'))

      fireEvent.change(statusSelectFor('a-t3'), { target: { value: 'todo' } })
      await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith('a-t3', 'todo'))
    })

    it('does nothing when the current status is chosen again (TC-35-05)', () => {
      const onStatusChange = vi.fn()
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={onStatusChange} />)

      fireEvent.change(statusSelectFor('a-t1'), { target: { value: 'todo' } })

      expect(onStatusChange).not.toHaveBeenCalled()
    })

    it('shows an error and keeps the saved status when saving fails (TC-35-08)', async () => {
      const onStatusChange = vi.fn().mockRejectedValue(new Error('boom'))
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={onStatusChange} />)

      fireEvent.change(statusSelectFor('a-t1'), { target: { value: 'done' } })

      expect(await screen.findByTestId('kanban-task-status-error')).toHaveTextContent('could not be changed')
      expect(statusSelectFor('a-t1').value).toBe('todo')
      expect(within(screen.getByTestId('kanban-column-todo')).getByText('Book the hall')).toBeInTheDocument()
    })
  })

  describe('dragging a task to another column (INC-36)', () => {
    // A minimal DataTransfer, since jsdom does not provide one.
    function makeDataTransfer() {
      const data: Record<string, string> = {}
      return {
        get types() {
          return Object.keys(data)
        },
        setData: (type: string, value: string) => {
          data[type] = value
        },
        getData: (type: string) => data[type] ?? '',
        effectAllowed: 'all',
        dropEffect: 'none',
      }
    }

    function drag(taskId: string, toStatus: string) {
      const dataTransfer = makeDataTransfer()
      const card = screen.getByTestId(`kanban-task-${taskId}`)
      const column = screen.getByTestId(`kanban-column-${toStatus}`)
      fireEvent.dragStart(card, { dataTransfer })
      fireEvent.dragOver(column, { dataTransfer })
      return { card, column, drop: () => fireEvent.drop(column, { dataTransfer }), dataTransfer }
    }

    it('makes cards draggable only when the status may be changed', () => {
      const { unmount } = render(<KanbanBoard tasks={sampleTasks} />)
      expect(screen.getByTestId('kanban-task-a-t1')).not.toHaveAttribute('draggable', 'true')
      unmount()

      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={vi.fn()} />)
      expect(screen.getByTestId('kanban-task-a-t1')).toHaveAttribute('draggable', 'true')
    })

    it('marks the other columns as drop targets while dragging, and the hovered one as active (TC-36-01)', () => {
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={vi.fn()} />)

      drag('a-t1', 'done')

      expect(screen.getByTestId('kanban-column-todo')).not.toHaveAttribute('data-drop-target')
      expect(screen.getByTestId('kanban-column-in_progress')).toHaveAttribute('data-drop-target', 'available')
      expect(screen.getByTestId('kanban-column-done')).toHaveAttribute('data-drop-target', 'active')

      fireEvent.dragEnd(screen.getByTestId('kanban-task-a-t1'))
      expect(screen.getByTestId('kanban-column-done')).not.toHaveAttribute('data-drop-target')
    })

    it('saves the new status on drop, with the same call as the dropdown, including reopening (TC-36-02, TC-36-03)', async () => {
      const onStatusChange = vi.fn().mockResolvedValue(undefined)
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={onStatusChange} />)

      drag('a-t1', 'in_progress').drop()
      await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith('a-t1', 'in_progress'))

      drag('a-t3', 'todo').drop()
      await waitFor(() => expect(onStatusChange).toHaveBeenCalledWith('a-t3', 'todo'))
      expect(onStatusChange).toHaveBeenCalledTimes(2)
    })

    it('ignores drops on the column the task is already in', () => {
      const onStatusChange = vi.fn()
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={onStatusChange} />)

      drag('a-t1', 'todo').drop()

      expect(onStatusChange).not.toHaveBeenCalled()
    })

    it('ignores drops of something that is not a task', () => {
      const onStatusChange = vi.fn()
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={onStatusChange} />)

      const dataTransfer = makeDataTransfer()
      dataTransfer.setData('text/plain', 'a-t1')
      fireEvent.drop(screen.getByTestId('kanban-column-done'), { dataTransfer })

      expect(onStatusChange).not.toHaveBeenCalled()
    })

    it('shows an error and keeps the card in its saved column when saving fails (TC-36-05)', async () => {
      const onStatusChange = vi.fn().mockRejectedValue(new Error('boom'))
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={onStatusChange} />)

      drag('a-t1', 'done').drop()

      expect(await screen.findByTestId('kanban-task-status-error')).toHaveTextContent('could not be changed')
      expect(within(screen.getByTestId('kanban-column-todo')).getByText('Book the hall')).toBeInTheDocument()
      expect(
        (within(screen.getByTestId('kanban-task-a-t1')).getByTestId('kanban-task-status-select') as HTMLSelectElement).value,
      ).toBe('todo')
    })

    it('keeps the dropdown as the accessible alternative (TC-36-06)', () => {
      render(<KanbanBoard tasks={sampleTasks} canManage onStatusChange={vi.fn()} />)

      expect(screen.getByLabelText('Status of Book the hall')).toBeInTheDocument()
    })
  })

  describe('who may change the status (INC-103)', () => {
    // Members see Alice's task (a-t1), an unassigned task (a-t2) and Bob's task (a-t3); Bob is "m-2".
    function renderAsBob(onStatusChange = vi.fn()) {
      render(<KanbanBoard tasks={sampleTasks} currentMemberId="m-2" onStatusChange={onStatusChange} />)
      return onStatusChange
    }

    it('lets a member move only the task assigned to them', () => {
      renderAsBob()

      expect(screen.getByTestId('kanban-task-a-t3')).toHaveAttribute('draggable', 'true')
      expect(within(screen.getByTestId('kanban-task-a-t3')).getByTestId('kanban-task-status-select')).toBeInTheDocument()

      for (const id of ['a-t1', 'a-t2']) {
        expect(screen.getByTestId(`kanban-task-${id}`)).not.toHaveAttribute('draggable', 'true')
        expect(within(screen.getByTestId(`kanban-task-${id}`)).queryByTestId('kanban-task-status-select')).toBeNull()
      }
      expect(screen.getByTestId('kanban-move-hint')).toHaveTextContent('tasks assigned to you')
    })

    it("ignores a drop of someone else's task by a member", () => {
      const onStatusChange = renderAsBob()
      const dataTransfer = {
        types: ['application/x-clubconnect-task'],
        getData: () => 'a-t1',
        setData: () => {},
        dropEffect: 'none',
        effectAllowed: 'all',
      }

      fireEvent.drop(screen.getByTestId('kanban-column-done'), { dataTransfer })

      expect(onStatusChange).not.toHaveBeenCalled()
    })

    it('lets an admin move every task, including unassigned ones, without the member hint', () => {
      render(<KanbanBoard tasks={sampleTasks} canManage currentMemberId="m-1" onStatusChange={vi.fn()} />)

      for (const id of ['a-t1', 'a-t2', 'a-t3']) {
        expect(screen.getByTestId(`kanban-task-${id}`)).toHaveAttribute('draggable', 'true')
      }
      expect(screen.queryByTestId('kanban-move-hint')).toBeNull()
    })
  })

  describe('opening a task (INC-39)', () => {
    it('opens the task when its title is clicked', () => {
      const onOpenTask = vi.fn()
      render(<KanbanBoard tasks={sampleTasks} onOpenTask={onOpenTask} />)

      fireEvent.click(within(screen.getByTestId('kanban-task-a-t2')).getByRole('button', { name: 'Order new boards' }))

      expect(onOpenTask).toHaveBeenCalledWith('a-t2')
    })

    it('shows the title as plain text when tasks cannot be opened', () => {
      render(<KanbanBoard tasks={sampleTasks} />)

      expect(screen.queryByTestId('kanban-task-open')).not.toBeInTheDocument()
      expect(within(screen.getByTestId('kanban-task-a-t2')).getByTestId('kanban-task-title')).toHaveTextContent('Order new boards')
    })
  })
})
