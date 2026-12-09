import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import TaskDetailsModal from './TaskDetailsModal'
import { type ClubTaskDto, type TaskCommentDto, type addTaskComment, type getTaskComments } from '../lib/api'

const task: ClubTaskDto = {
  id: 't-1',
  clubId: 'c-1',
  title: 'Book the hall',
  description: 'Reserve the main hall for Friday',
  status: 'in_progress',
  assigneeMemberId: 'm-1',
  assigneeDisplayName: 'Sara Peeters',
  createdAtUtc: '2026-11-01T10:00:00Z',
}

const comment = (id: string, author: string, body: string, createdAtUtc: string): TaskCommentDto => ({
  id,
  taskId: 't-1',
  authorMemberId: `m-${id}`,
  authorDisplayName: author,
  body,
  createdAtUtc,
})

type GetComments = typeof getTaskComments
type AddComment = typeof addTaskComment

function renderModal(getCommentsFn: GetComments, onClose = vi.fn(), addCommentFn: AddComment = vi.fn<AddComment>()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <TaskDetailsModal
        clubId="c-1"
        task={task}
        clubName="Robotics Club"
        token="tok"
        onClose={onClose}
        getCommentsFn={getCommentsFn}
        addCommentFn={addCommentFn}
      />
    </QueryClientProvider>,
  )
  return { onClose }
}

describe('TaskDetailsModal (INC-39)', () => {
  it('says at the top that it is a task of the club, with the task colour edge (INC-88)', () => {
    renderModal(vi.fn<GetComments>().mockResolvedValue([]))
    const label = screen.getByTestId('item-kind-label')
    expect(label).toHaveAttribute('data-kind', 'task')
    expect(label).toHaveTextContent('Task')
    expect(label).toHaveTextContent('Robotics Club')
    expect(screen.getByTestId('task-details').firstElementChild).toHaveClass('border-t-aurora-task')
  })

  it('shows the task and its comments with author and content, in the order the API returns them (TC-39-01)', async () => {
    const getCommentsFn = vi.fn<GetComments>().mockResolvedValue([
      comment('1', 'Alex Janssens', 'Who can call the hall?', '2026-12-01T09:00:00Z'),
      comment('2', 'Sara Peeters', 'Booked for Friday.', '2026-12-01T10:00:00Z'),
    ])
    renderModal(getCommentsFn)

    expect(screen.getByRole('dialog', { name: 'Book the hall' })).toBeInTheDocument()
    expect(screen.getByTestId('task-details-description')).toHaveTextContent('Reserve the main hall for Friday')

    const items = await screen.findAllByTestId('task-comment')
    expect(items.map((li) => within(li).getByTestId('task-comment-author').textContent)).toEqual(['Alex Janssens', 'Sara Peeters'])
    expect(items.map((li) => within(li).getByTestId('task-comment-body').textContent)).toEqual([
      'Who can call the hall?',
      'Booked for Friday.',
    ])
    expect(within(items[0]).getByText((_, el) => el?.tagName === 'TIME')).toHaveAttribute('datetime', '2026-12-01T09:00:00Z')
    expect(getCommentsFn).toHaveBeenCalledWith('c-1', 't-1', 'tok')
  })

  it('shows an empty state when there are no comments (TC-39-02)', async () => {
    renderModal(vi.fn<GetComments>().mockResolvedValue([]))

    expect(await screen.findByTestId('task-comments-empty')).toHaveTextContent('No comments yet.')
  })

  it('shows an error and loads again with Try again (TC-39-03)', async () => {
    const getCommentsFn = vi
      .fn<GetComments>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce([comment('1', 'Alex Janssens', 'Second try works', '2026-12-01T09:00:00Z')])
    renderModal(getCommentsFn)

    expect(await screen.findByTestId('task-comments-error')).toHaveTextContent('could not be loaded')
    fireEvent.click(screen.getByTestId('task-comments-retry'))

    expect(await screen.findByText('Second try works')).toBeInTheDocument()
    expect(getCommentsFn).toHaveBeenCalledTimes(2)
  })

  it('closes with the Close button and with Escape', async () => {
    const { onClose } = renderModal(vi.fn<GetComments>().mockResolvedValue([]))

    fireEvent.click(screen.getByTestId('task-details-close'))
    fireEvent.keyDown(document, { key: 'Escape' })

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2))
  })

  describe('adding a comment (INC-40)', () => {
    const input = () => screen.getByLabelText('Add a comment') as HTMLTextAreaElement

    it('sends the trimmed text, then shows the saved comment and clears the field (TC-40-01, TC-40-02)', async () => {
      const addCommentFn = vi
        .fn<AddComment>()
        .mockResolvedValue(comment('9', 'Tom Member', 'I can call the hall.', '2026-12-07T09:00:00Z'))
      renderModal(vi.fn<GetComments>().mockResolvedValue([]), vi.fn(), addCommentFn)
      await screen.findByTestId('task-comments-empty')

      fireEvent.change(input(), { target: { value: '  I can call the hall.  ' } })
      fireEvent.click(screen.getByTestId('task-comment-submit'))

      expect(await screen.findByText('I can call the hall.')).toBeInTheDocument()
      expect(screen.getByTestId('task-comment-author')).toHaveTextContent('Tom Member')
      expect(addCommentFn).toHaveBeenCalledWith('c-1', 't-1', 'I can call the hall.', 'tok')
      expect(input().value).toBe('')
    })

    it('does not send a blank comment (TC-40-03)', async () => {
      const addCommentFn = vi.fn<AddComment>()
      renderModal(vi.fn<GetComments>().mockResolvedValue([]), vi.fn(), addCommentFn)

      fireEvent.change(input(), { target: { value: '    ' } })
      fireEvent.click(screen.getByTestId('task-comment-submit'))

      expect(await screen.findByTestId('task-comment-error')).toHaveTextContent('Write a comment first.')
      expect(addCommentFn).not.toHaveBeenCalled()
    })

    it('keeps the text and shows no comment when saving fails (TC-40-05)', async () => {
      const addCommentFn = vi.fn<AddComment>().mockRejectedValue(new Error('boom'))
      renderModal(vi.fn<GetComments>().mockResolvedValue([]), vi.fn(), addCommentFn)
      await screen.findByTestId('task-comments-empty')

      fireEvent.change(input(), { target: { value: 'Will this be saved?' } })
      fireEvent.click(screen.getByTestId('task-comment-submit'))

      expect(await screen.findByTestId('task-comment-error')).toHaveTextContent('could not be saved')
      expect(input().value).toBe('Will this be saved?')
      expect(screen.queryByTestId('task-comment')).not.toBeInTheDocument()
      expect(screen.getByTestId('task-comments-empty')).toBeInTheDocument()
    })

    it('sends with Ctrl+Enter', async () => {
      const addCommentFn = vi
        .fn<AddComment>()
        .mockResolvedValue(comment('9', 'Tom Member', 'Quick update', '2026-12-07T09:00:00Z'))
      renderModal(vi.fn<GetComments>().mockResolvedValue([]), vi.fn(), addCommentFn)

      fireEvent.change(input(), { target: { value: 'Quick update' } })
      fireEvent.keyDown(input(), { key: 'Enter', ctrlKey: true })

      await waitFor(() => expect(addCommentFn).toHaveBeenCalledWith('c-1', 't-1', 'Quick update', 'tok'))
    })

    it('limits the text to 1000 characters', () => {
      renderModal(vi.fn<GetComments>().mockResolvedValue([]))

      expect(input()).toHaveAttribute('maxLength', '1000')
    })
  })
})
