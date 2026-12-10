import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import MyTasksWidget from './MyTasksWidget'
import { type ClubTaskDto } from '../lib/api'

const ME = 'm-me'

const task = (overrides: Partial<ClubTaskDto>): ClubTaskDto => ({
  id: 'task-id',
  clubId: 'club-a',
  title: 'Task',
  description: null,
  status: 'todo',
  assigneeMemberId: ME,
  assigneeDisplayName: 'Me',
  createdAtUtc: '2026-11-01T10:00:00Z',
  ...overrides,
})

const tasks: ClubTaskDto[] = [
  task({ id: 't1', title: 'Old to do', status: 'todo', createdAtUtc: '2026-11-01T10:00:00Z' }),
  task({ id: 't2', title: 'Someone else', status: 'in_progress', assigneeMemberId: 'm-other' }),
  task({ id: 't3', title: 'Finished', status: 'done' }),
  task({ id: 't4', title: 'Working on it', status: 'in_progress', createdAtUtc: '2026-11-05T10:00:00Z' }),
  task({ id: 't5', title: 'Nobody', status: 'todo', assigneeMemberId: null, assigneeDisplayName: null }),
  task({ id: 't6', title: 'New to do', status: 'todo', createdAtUtc: '2026-11-09T10:00:00Z' }),
]

function setup(props: Partial<Parameters<typeof MyTasksWidget>[0]> = {}) {
  const onOpenTask = vi.fn()
  const onOpenBoard = vi.fn()
  const onRetry = vi.fn()
  render(
    <MyTasksWidget
      tasks={tasks}
      memberId={ME}
      onOpenTask={onOpenTask}
      onOpenBoard={onOpenBoard}
      onRetry={onRetry}
      {...props}
    />,
  )
  return { onOpenTask, onOpenBoard, onRetry }
}

describe('MyTasksWidget (INC-20)', () => {
  it('shows only my open tasks, In Progress first, then To Do from oldest to newest (TC-20-01, TC-20-02)', () => {
    setup()

    expect(screen.getAllByTestId('my-tasks-item').map((el) => el.textContent)).toEqual([
      'Working on itIn Progress',
      'Old to doTo Do',
      'New to doTo Do',
    ])
    expect(screen.getByTestId('my-tasks-count')).toHaveTextContent('3 tasks')
  })

  it('includes tasks I share with others, and says how many others (INC-89)', () => {
    setup({
      tasks: [
        task({
          id: 'shared',
          title: 'Shared work',
          assigneeMemberId: 'm-other',
          assignees: [
            { memberId: 'm-other', displayName: 'Other' },
            { memberId: ME, displayName: 'Me' },
            { memberId: 'm-third', displayName: 'Third' },
          ],
        }),
      ],
    })

    expect(screen.getByTestId('my-tasks-item')).toHaveTextContent('Shared work')
    expect(screen.getByTestId('my-tasks-shared')).toHaveTextContent('Shared with 2 others')
  })

  it('opens a task when it is clicked (TC-20-03)', () => {
    const { onOpenTask } = setup()

    fireEvent.click(screen.getByRole('button', { name: /Working on it/ }))

    expect(onOpenTask).toHaveBeenCalledWith('t4')
  })

  it('opens the task board (TC-20-04)', () => {
    const { onOpenBoard } = setup()

    fireEvent.click(screen.getByTestId('my-tasks-open-board'))

    expect(onOpenBoard).toHaveBeenCalledTimes(1)
  })

  it('shows an empty state when I have no open tasks (TC-20-05)', () => {
    setup({ tasks: [task({ status: 'done' }), task({ id: 'x', assigneeMemberId: 'm-other' })] })

    expect(screen.getByTestId('my-tasks-empty')).toHaveTextContent('No open tasks for you.')
    expect(screen.queryByTestId('my-tasks-count')).not.toBeInTheDocument()
  })

  it('shows a loading state', () => {
    setup({ isLoading: true })

    expect(screen.getByTestId('my-tasks-loading')).toBeInTheDocument()
  })

  it('shows an error with retry when loading fails (TC-20-06)', () => {
    const { onRetry } = setup({ isError: true })

    expect(screen.getByTestId('my-tasks-error')).toHaveTextContent('could not be loaded')
    fireEvent.click(screen.getByTestId('my-tasks-retry'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
