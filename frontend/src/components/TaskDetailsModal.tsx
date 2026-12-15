import { type FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { type ClubTaskDto, type TaskCommentDto, addTaskComment, getTaskComments, taskAssignees } from '../lib/api'
import { AssigneeAvatars } from './TaskAssignees'
import { TaskMeta } from './TaskMeta'
import AttachmentsSection, { type AttachmentsSectionProps } from './AttachmentsSection'
import { Alert, Badge, Button, ItemKindLabel, Modal, Spinner, itemKindEdge } from './ui'

/** Same limit as the server (INC-40). */
export const MAX_COMMENT_LENGTH = 1000

export interface TaskDetailsModalProps {
  clubId: string
  task: ClubTaskDto
  /** Shown in the label at the top (INC-88). */
  clubName?: string
  token?: string
  /** The logged-in member, to mark the task as theirs (INC-89). */
  currentMemberId?: string
  /** Shown to Club Admins: opens the task's edit form (INC-75). */
  onEdit?: () => void
  /** Opens the event the task is linked to (INC-75). */
  onOpenEvent?: (eventId: string) => void
  onClose: () => void
  /** Club Admins can remove every file (INC-109). */
  isAdmin?: boolean
  /** For tests: replace the attachment API calls. */
  attachmentsApi?: AttachmentsSectionProps['api']
  getCommentsFn?: typeof getTaskComments
  addCommentFn?: typeof addTaskComment
}

/**
 * Opens a task with its discussion (INC-39): the comments with their author and time, oldest first.
 * Shows an empty state when nobody has commented yet, and an error with a retry when loading fails.
 */
export default function TaskDetailsModal({
  clubId,
  task,
  clubName,
  token,
  currentMemberId,
  onEdit,
  onOpenEvent,
  onClose,
  isAdmin = false,
  attachmentsApi,
  getCommentsFn = getTaskComments,
  addCommentFn = addTaskComment,
}: TaskDetailsModalProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const queryKey = ['task-comments', clubId, task.id]
  const [draft, setDraft] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (isSubmitting) return
    const body = draft.trim()
    if (!body) {
      setSubmitError(t('tasks.details.commentRequired'))
      return
    }
    if (body.length > MAX_COMMENT_LENGTH) {
      setSubmitError(t('tasks.details.commentTooLong', { max: MAX_COMMENT_LENGTH }))
      return
    }
    setSubmitError(null)
    setIsSubmitting(true)
    try {
      const saved = await addCommentFn(clubId, task.id, body, token)
      // Only a comment the server saved is shown; the text is cleared after that.
      queryClient.setQueryData<TaskCommentDto[]>(queryKey, (old = []) => [...old, saved])
      setDraft('')
    } catch {
      // Keep the typed text so the member can try again.
      setSubmitError(t('tasks.details.commentError'))
    } finally {
      setIsSubmitting(false)
    }
  }
  const {
    data: comments = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey,
    queryFn: () => getCommentsFn(clubId, task.id, token),
  })

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

  return (
    <Modal onClose={onClose} labelledBy="task-details-title" size="lg" closeOnBackdropClick data-testid="task-details" panelClassName={itemKindEdge('task')}>
      <div className="flex max-h-[80vh] flex-col">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <ItemKindLabel kind="task" club={clubName} className="mb-2" />
            <h2 id="task-details-title" data-testid="task-details-title" className="text-lg font-bold break-words text-aurora-text">
              {task.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-aurora-text-secondary">
              <Badge size="sm">{t(`tasks.columns.${task.status}`)}</Badge>
              <AssigneeAvatars assignees={taskAssignees(task)} currentMemberId={currentMemberId} />
            </div>
            <TaskMeta task={task} onOpenEvent={onOpenEvent} className="mt-2" />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onEdit && (
              <Button variant="secondary" size="sm" data-testid="task-details-edit" onClick={onEdit}>
                {t('tasks.details.edit')}
              </Button>
            )}
            <Button variant="secondary" size="sm" data-testid="task-details-close" onClick={onClose}>
              {t('tasks.details.close')}
            </Button>
          </div>
        </header>

        {task.description && (
          <p data-testid="task-details-description" className="mt-4 text-sm whitespace-pre-line break-words text-aurora-text-secondary">
            {task.description}
          </p>
        )}

        {/* INC-109: files on the task. */}
        <div className="mt-5">
          <AttachmentsSection
            clubId={clubId}
            target={{ kind: 'task', id: task.id }}
            token={token}
            currentMemberId={currentMemberId}
            isAdmin={isAdmin}
            api={attachmentsApi}
          />
        </div>

        <section aria-labelledby="task-discussion-title" className="mt-6 min-h-0 flex-1 overflow-y-auto">
          <h3 id="task-discussion-title" className="text-sm font-semibold text-aurora-text">
            {t('tasks.details.discussion')}
          </h3>

          {isLoading ? (
            <div data-testid="task-comments-loading" role="status" className="flex items-center gap-2 py-6 text-xs text-aurora-text-secondary">
              <Spinner size="sm" />
              {t('tasks.details.loading')}
            </div>
          ) : isError ? (
            <div data-testid="task-comments-error" role="alert" className="py-6 text-sm">
              <p className="font-medium text-aurora-danger-bright">{t('tasks.details.error')}</p>
              <Button size="sm" className="mt-3" data-testid="task-comments-retry" loading={isFetching} onClick={() => void refetch()}>
                {t('tasks.details.retry')}
              </Button>
            </div>
          ) : comments.length === 0 ? (
            <p data-testid="task-comments-empty" className="py-6 text-sm text-aurora-text-muted">
              {t('tasks.details.empty')}
            </p>
          ) : (
            <ol data-testid="task-comments" className="mt-3 space-y-3">
              {comments.map((comment) => (
                <li key={comment.id} data-testid="task-comment" className="rounded-xl bg-aurora-elevated px-3.5 py-2.5 ring-1 ring-aurora-border">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
                    <span data-testid="task-comment-author" className="font-semibold text-aurora-text">
                      {comment.authorDisplayName}
                    </span>
                    <time dateTime={comment.createdAtUtc} className="text-aurora-text-muted">
                      {formatTime(comment.createdAtUtc)}
                    </time>
                  </p>
                  <p data-testid="task-comment-body" className="mt-1 text-sm whitespace-pre-line break-words text-aurora-text-secondary">
                    {comment.body}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 border-t border-aurora-border pt-4" data-testid="task-comment-form">
          <label htmlFor="task-comment-input" className="block text-xs font-semibold text-aurora-text">
            {t('tasks.details.addComment')}
          </label>
          <textarea
            id="task-comment-input"
            data-testid="task-comment-input"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (submitError) setSubmitError(null)
            }}
            onKeyDown={(e) => {
              // Ctrl/Cmd + Enter sends, like most chat and comment boxes.
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void handleSubmit(e)
            }}
            rows={3}
            maxLength={MAX_COMMENT_LENGTH}
            placeholder={t('tasks.details.commentPlaceholder')}
            aria-invalid={submitError ? true : undefined}
            aria-describedby="task-comment-hint"
            className="mt-1 w-full resize-y rounded-xl bg-aurora-elevated px-3.5 py-2 text-sm text-aurora-text ring-1 ring-aurora-border placeholder:text-aurora-text-muted focus:ring-2 focus:ring-aurora-primary focus:outline-hidden"
          />
          {submitError && (
            <Alert tone="danger" className="mt-2" data-testid="task-comment-error">
              {submitError}
            </Alert>
          )}
          <div className="mt-2 flex items-center justify-between gap-3">
            <span id="task-comment-hint" className="text-[11px] text-aurora-text-muted">
              {t('tasks.details.commentCount', { count: draft.trim().length, max: MAX_COMMENT_LENGTH })}
            </span>
            <Button type="submit" size="sm" data-testid="task-comment-submit" loading={isSubmitting}>
              {t('tasks.details.send')}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
