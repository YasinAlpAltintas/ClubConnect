import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { type ClubTaskDto, getTaskComments } from '../lib/api'
import { Badge, Button, Modal, Spinner } from './ui'

export interface TaskDetailsModalProps {
  clubId: string
  task: ClubTaskDto
  token?: string
  onClose: () => void
  getCommentsFn?: typeof getTaskComments
}

/**
 * Opens a task with its discussion (INC-39): the comments with their author and time, oldest first.
 * Shows an empty state when nobody has commented yet, and an error with a retry when loading fails.
 */
export default function TaskDetailsModal({
  clubId,
  task,
  token,
  onClose,
  getCommentsFn = getTaskComments,
}: TaskDetailsModalProps) {
  const { t, i18n } = useTranslation()
  const {
    data: comments = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['task-comments', clubId, task.id],
    queryFn: () => getCommentsFn(clubId, task.id, token),
  })

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

  return (
    <Modal onClose={onClose} labelledBy="task-details-title" size="lg" closeOnBackdropClick data-testid="task-details">
      <div className="flex max-h-[80vh] flex-col">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="task-details-title" data-testid="task-details-title" className="text-lg font-bold break-words text-aurora-text">
              {task.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-aurora-text-secondary">
              <Badge size="sm">{t(`tasks.columns.${task.status}`)}</Badge>
              <span>{task.assigneeDisplayName?.trim() || t('tasks.unassigned')}</span>
            </div>
          </div>
          <Button variant="secondary" size="sm" data-testid="task-details-close" onClick={onClose}>
            {t('tasks.details.close')}
          </Button>
        </header>

        {task.description && (
          <p data-testid="task-details-description" className="mt-4 text-sm whitespace-pre-line break-words text-aurora-text-secondary">
            {task.description}
          </p>
        )}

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
      </div>
    </Modal>
  )
}
