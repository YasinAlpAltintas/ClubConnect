import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type ClubEventDto,
  type ClubMemberDto,
  type ClubTaskDto,
  createClubTask,
  localDateOf,
  updateClubTask,
} from '../lib/api'
import { AssigneeChecklist } from './TaskAssignees'
import { Alert, Button, Modal } from './ui'

const FIELD_CLASS =
  'w-full rounded-xl bg-aurora-elevated px-3.5 py-2 text-xs text-aurora-text ring-1 ring-aurora-border placeholder:text-aurora-text-muted focus:ring-2 focus:ring-aurora-primary focus:outline-hidden'
const LABEL_CLASS = 'block text-xs font-semibold text-aurora-text mb-1'

export const MAX_TASK_TITLE_LENGTH = 100
export const MAX_TASK_DESCRIPTION_LENGTH = 1000

export interface CreateTaskModalProps {
  clubId: string
  token?: string
  /** Club members that can be picked as assignee. */
  members: ClubMemberDto[]
  /** Events of the club a task can be linked to (INC-75). */
  events?: ClubEventDto[]
  /** Pre-selects an event, e.g. "Add a task for this event" (INC-75). */
  initialEventId?: string
  /** When given, the dialog edits this task instead of creating one (INC-75). */
  task?: ClubTaskDto
  onClose: () => void
  /** Called with the created or the edited task. */
  onCreated: (task: ClubTaskDto) => void
  createTaskFn?: typeof createClubTask
  updateTaskFn?: typeof updateClubTask
}

/**
 * Dialog for Club Admins to create a task on the board (INC-37).
 * The title is required; description and assignee are optional. The task starts in To Do.
 * On a failed save the dialog stays open with the typed values, so nothing is lost and no false task appears.
 */
export default function CreateTaskModal({
  clubId,
  token,
  members,
  events = [],
  initialEventId,
  task,
  onClose,
  onCreated,
  createTaskFn = createClubTask,
  updateTaskFn = updateClubTask,
}: CreateTaskModalProps) {
  const { t } = useTranslation()
  const isEdit = Boolean(task)
  const initialEvent = events.find((e) => e.id === initialEventId)
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [assigneeIds, setAssigneeIds] = useState<string[]>([])
  const [eventId, setEventId] = useState(task?.eventId ?? initialEvent?.id ?? '')
  const [dueDate, setDueDate] = useState(task?.dueDate ?? (initialEvent ? localDateOf(initialEvent.startTimeUtc) : ''))

  // Events in date order; a linked event that is not loaded (yet) stays selectable by its title.
  const eventOptions = [...events].sort((a, b) => a.startTimeUtc.localeCompare(b.startTimeUtc))
  const missingLinked = task?.eventId && !events.some((e) => e.id === task.eventId)

  function handleEventChange(nextId: string) {
    setEventId(nextId)
    // INC-75: without a due date yet, the event's day becomes the due date; it can still be changed.
    const picked = events.find((e) => e.id === nextId)
    if (picked && !dueDate) setDueDate(localDateOf(picked.startTimeUtc))
  }
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isSubmitting) return
    setError(null)

    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError(t('tasks.newTask.errors.titleRequired'))
      return
    }
    if (trimmedTitle.length > MAX_TASK_TITLE_LENGTH) {
      setError(t('tasks.newTask.errors.titleTooLong', { max: MAX_TASK_TITLE_LENGTH }))
      return
    }
    if (description.trim().length > MAX_TASK_DESCRIPTION_LENGTH) {
      setError(t('tasks.newTask.errors.descriptionTooLong', { max: MAX_TASK_DESCRIPTION_LENGTH }))
      return
    }

    setIsSubmitting(true)
    try {
      const saved = task
        ? await updateTaskFn(
            clubId,
            task.id,
            { title: trimmedTitle, description: description.trim() || null, dueDate: dueDate || null, eventId: eventId || null },
            token,
          )
        : await createTaskFn(
            clubId,
            {
              title: trimmedTitle,
              description: description.trim() || undefined,
              assigneeMemberIds: assigneeIds.length > 0 ? assigneeIds : undefined,
              dueDate: dueDate || undefined,
              eventId: eventId || undefined,
            },
            token,
          )
      onCreated(saved)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('tasks.newTask.errors.generic'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      data-testid={isEdit ? 'edit-task-modal' : 'new-task-modal'}
      labelledBy="new-task-heading"
      size="lg"
      panelClassName="text-aurora-text sm:p-7"
      onClose={isSubmitting ? undefined : onClose}
    >
      <div className="flex items-start justify-between border-b border-aurora-border/60 pb-4">
        <div>
          <h3 id="new-task-heading" className="text-lg font-bold tracking-tight text-aurora-text">
            {isEdit ? t('tasks.editTask.title') : t('tasks.newTask.title')}
          </h3>
          <p className="mt-0.5 text-xs text-aurora-text-secondary">
            {isEdit ? t('tasks.editTask.subtitle') : t('tasks.newTask.subtitle')}
          </p>
        </div>
        <button
          type="button"
          data-testid="new-task-close-btn"
          onClick={onClose}
          disabled={isSubmitting}
          className="cursor-pointer rounded-lg p-1 text-aurora-text-secondary hover:text-aurora-text"
          aria-label={t('tasks.newTask.close')}
        >
          ✕
        </button>
      </div>

      {error && (
        <Alert tone="danger" data-testid="new-task-error" className="mt-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4" data-testid="new-task-form">
        <div>
          <label htmlFor="new-task-title-input" className={LABEL_CLASS}>
            {t('tasks.newTask.fields.title')} *
          </label>
          <input
            id="new-task-title-input"
            data-testid="new-task-title-input"
            type="text"
            autoFocus
            required
            maxLength={MAX_TASK_TITLE_LENGTH}
            placeholder={t('tasks.newTask.fields.titlePlaceholder')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={FIELD_CLASS}
          />
        </div>

        <div>
          <label htmlFor="new-task-description-input" className={LABEL_CLASS}>
            {t('tasks.newTask.fields.description')}
          </label>
          <textarea
            id="new-task-description-input"
            data-testid="new-task-description-input"
            rows={3}
            maxLength={MAX_TASK_DESCRIPTION_LENGTH}
            placeholder={t('tasks.newTask.fields.descriptionPlaceholder')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={`${FIELD_CLASS} resize-y`}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="new-task-event-select" className={LABEL_CLASS}>
              {t('tasks.newTask.fields.event')}
            </label>
            <select
              id="new-task-event-select"
              data-testid="new-task-event-select"
              value={eventId}
              onChange={(e) => handleEventChange(e.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">{t('tasks.newTask.fields.noEvent')}</option>
              {missingLinked && <option value={task!.eventId!}>{task!.eventTitle ?? ''}</option>}
              {eventOptions.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title} ({localDateOf(e.startTimeUtc)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-task-due-date-input" className={LABEL_CLASS}>
              {t('tasks.newTask.fields.dueDate')}
            </label>
            <input
              id="new-task-due-date-input"
              data-testid="new-task-due-date-input"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={FIELD_CLASS}
            />
          </div>
        </div>

        {/* Assignees of an existing task are changed on its card (INC-89). */}
        {!isEdit && (
          <AssigneeChecklist
            members={members}
            selected={assigneeIds}
            onChange={setAssigneeIds}
            disabled={isSubmitting}
            testIdPrefix="new-task-assignee"
            legend={t('tasks.newTask.fields.assignees')}
          />
        )}

        <div className="flex items-center justify-end gap-3 border-t border-aurora-border/60 pt-4">
          <Button variant="secondary" data-testid="new-task-cancel-btn" onClick={onClose} disabled={isSubmitting}>
            {t('tasks.newTask.cancel')}
          </Button>
          <Button type="submit" data-testid="new-task-submit-btn" loading={isSubmitting}>
            {isSubmitting
              ? t('tasks.newTask.submitting')
              : isEdit
                ? t('tasks.editTask.submit')
                : t('tasks.newTask.submit')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
