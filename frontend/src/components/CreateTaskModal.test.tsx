import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CreateTaskModal from './CreateTaskModal'
import { type ClubMemberDto, type ClubTaskDto } from '../lib/api'

const members: ClubMemberDto[] = [
  { memberId: 'm-1', displayName: 'Sara Peeters', email: 'sara@example.com', role: 'Club Admin', joinedAtUtc: '2026-09-01T10:00:00Z' },
  { memberId: 'm-2', displayName: '', email: 'tom@example.com', role: 'Club Member', joinedAtUtc: '2026-10-01T10:00:00Z' },
]

const createdTask = (overrides: Partial<ClubTaskDto> = {}): ClubTaskDto => ({
  id: 'task-1',
  clubId: 'club-a',
  title: 'Prepare weekly meeting',
  description: null,
  status: 'todo',
  assigneeMemberId: null,
  assigneeDisplayName: null,
  createdAtUtc: '2026-12-04T10:00:00Z',
  ...overrides,
})

function setup(createTaskFn = vi.fn().mockResolvedValue(createdTask())) {
  const onCreated = vi.fn()
  const onClose = vi.fn()
  render(
    <CreateTaskModal
      clubId="club-a"
      token="token-123"
      members={members}
      onClose={onClose}
      onCreated={onCreated}
      createTaskFn={createTaskFn}
    />,
  )
  return { createTaskFn, onCreated, onClose }
}

describe('CreateTaskModal (INC-37)', () => {
  it('lists every club member as a checkbox, using the e-mail when there is no name, none picked', () => {
    setup()

    const list = screen.getByTestId('new-task-assignee-list')
    expect(Array.from(list.querySelectorAll('label')).map((l) => l.textContent)).toEqual(['Sara Peeters', 'tom@example.com'])
    expect(list.querySelectorAll('input:checked')).toHaveLength(0)
  })

  it('sends a trimmed title and description, without assignee when none is picked (TC-37-01, TC-37-02, TC-37-03)', async () => {
    const { createTaskFn, onCreated } = setup()

    fireEvent.change(screen.getByTestId('new-task-title-input'), { target: { value: '  Prepare weekly meeting  ' } })
    fireEvent.change(screen.getByTestId('new-task-description-input'), { target: { value: ' Set up room and materials ' } })
    fireEvent.click(screen.getByTestId('new-task-submit-btn'))

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1))
    expect(createTaskFn).toHaveBeenCalledWith(
      'club-a',
      { title: 'Prepare weekly meeting', description: 'Set up room and materials', assigneeMemberIds: undefined },
      'token-123',
    )
  })

  it('sends every chosen assignee (INC-89)', async () => {
    const { createTaskFn } = setup()

    fireEvent.change(screen.getByTestId('new-task-title-input'), { target: { value: 'Order servos' } })
    fireEvent.click(screen.getByTestId('new-task-assignee-option-m-2'))
    fireEvent.click(screen.getByTestId('new-task-assignee-option-m-1'))
    fireEvent.click(screen.getByTestId('new-task-submit-btn'))

    await waitFor(() => expect(createTaskFn).toHaveBeenCalled())
    expect(createTaskFn.mock.calls[0][1]).toMatchObject({ title: 'Order servos', assigneeMemberIds: ['m-2', 'm-1'] })
  })

  it.each([
    ['an empty title', ''],
    ['a title with only spaces', '   '],
  ])('blocks %s and does not call the API (TC-37-04, TC-37-05)', async (_label, value) => {
    const { createTaskFn, onCreated } = setup()

    fireEvent.change(screen.getByTestId('new-task-title-input'), { target: { value } })
    fireEvent.click(screen.getByTestId('new-task-submit-btn'))

    expect(await screen.findByTestId('new-task-error')).toHaveTextContent('Task title is required.')
    expect(createTaskFn).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('shows the server error, keeps the typed values and does not report a created task (TC-37-08)', async () => {
    const createTaskFn = vi.fn().mockRejectedValue(new Error('Only Club Admins can create tasks.'))
    const { onCreated } = setup(createTaskFn)

    fireEvent.change(screen.getByTestId('new-task-title-input'), { target: { value: 'Prepare weekly meeting' } })
    fireEvent.click(screen.getByTestId('new-task-submit-btn'))

    expect(await screen.findByTestId('new-task-error')).toHaveTextContent('Only Club Admins can create tasks.')
    expect(onCreated).not.toHaveBeenCalled()
    expect(screen.getByTestId('new-task-title-input')).toHaveValue('Prepare weekly meeting')
  })

  it('closes with the Cancel button', () => {
    const { onClose } = setup()

    fireEvent.click(screen.getByTestId('new-task-cancel-btn'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
