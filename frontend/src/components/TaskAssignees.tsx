import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_TASK_ASSIGNEES, type ClubMemberDto, type ClubTaskAssigneeDto } from '../lib/api'
import { clubAvatarColour } from './ClubAvatar'
import { initialsOf } from './UserMenu'
import { cn } from './ui'

/** At most this many avatars are drawn; the rest is shown as "+N" (INC-89). */
const VISIBLE_AVATARS = 3

function nameOf(assignee: ClubTaskAssigneeDto, unknown: string): string {
  return assignee.displayName.trim() || unknown
}

export interface AssigneeAvatarsProps {
  assignees: ClubTaskAssigneeDto[]
  /** The logged-in member: their avatar gets a ring and a "You" label is shown (INC-89). */
  currentMemberId?: string
  className?: string
}

/**
 * Stacked avatars of a task's assignees (INC-89): at most 3, then "+N".
 * Hovering or focusing the stack shows every name.
 */
export function AssigneeAvatars({ assignees, currentMemberId, className }: AssigneeAvatarsProps) {
  const { t } = useTranslation()
  const tooltipId = useId()

  if (assignees.length === 0) {
    return (
      <span data-testid="kanban-task-assignee" className={cn('italic', className)}>
        {t('tasks.unassigned')}
      </span>
    )
  }

  const unknown = t('tasks.assignees.unknown')
  const names = assignees.map((a) => (a.memberId === currentMemberId ? t('tasks.assignees.youName', { name: nameOf(a, unknown) }) : nameOf(a, unknown)))
  const isMine = Boolean(currentMemberId) && assignees.some((a) => a.memberId === currentMemberId)
  // My own avatar comes first, so the ring is always visible even when the stack is cut off.
  const ordered = isMine
    ? [...assignees.filter((a) => a.memberId === currentMemberId), ...assignees.filter((a) => a.memberId !== currentMemberId)]
    : assignees
  const visible = ordered.slice(0, VISIBLE_AVATARS)
  const hidden = ordered.length - visible.length

  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <span
        data-testid="assignee-avatars"
        tabIndex={0}
        aria-label={t('tasks.assignees.label', { names: names.join(', ') })}
        aria-describedby={tooltipId}
        className="group relative flex shrink-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
      >
        {visible.map((a, index) => {
          const mine = a.memberId === currentMemberId
          return (
            <span
              key={a.memberId}
              data-testid="assignee-avatar"
              data-mine={mine ? 'true' : undefined}
              aria-hidden="true"
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-aurora-on-accent ring-2',
                clubAvatarColour(a.memberId),
                index > 0 && '-ml-1.5',
                mine ? 'z-10 ring-aurora-primary' : 'ring-aurora-elevated',
              )}
            >
              {initialsOf(a.displayName, '?')}
            </span>
          )
        })}
        {hidden > 0 && (
          <span
            data-testid="assignee-avatars-more"
            aria-hidden="true"
            className="-ml-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-aurora-surface px-1 text-[10px] font-bold text-aurora-text-secondary ring-2 ring-aurora-elevated"
          >
            +{hidden}
          </span>
        )}
        <span
          id={tooltipId}
          role="tooltip"
          data-testid="assignee-names"
          className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 hidden w-max max-w-56 rounded-lg bg-aurora-surface px-3 py-2 text-xs text-aurora-text shadow-aurora-2 ring-1 ring-aurora-border group-hover:block group-focus-visible:block"
        >
          {names.map((name) => (
            <span key={name} className="block truncate">
              {name}
            </span>
          ))}
        </span>
      </span>
      {isMine ? (
        <span
          data-testid="assignee-you"
          className="shrink-0 rounded-full bg-aurora-primary/15 px-2 py-0.5 text-[10px] font-bold text-aurora-link"
        >
          {t('tasks.assignees.you')}
        </span>
      ) : (
        <span data-testid="kanban-task-assignee" className="min-w-0 truncate font-medium text-aurora-text-secondary">
          {assignees.length === 1 ? names[0] : t('tasks.assignees.count', { count: assignees.length })}
        </span>
      )}
    </span>
  )
}

export interface AssigneeChecklistProps {
  members: ClubMemberDto[]
  selected: string[]
  onChange: (next: string[]) => void
  disabled?: boolean
  /** Prefix for test ids: `<prefix>-option-<memberId>` and `<prefix>-limit`. */
  testIdPrefix: string
  legend: string
}

/**
 * Checkboxes to pick 0 to 5 assignees (INC-89). Once 5 are picked the other boxes are disabled
 * and a message says why, so a 6th assignee cannot be added.
 */
export function AssigneeChecklist({ members, selected, onChange, disabled = false, testIdPrefix, legend }: AssigneeChecklistProps) {
  const { t } = useTranslation()
  const atLimit = selected.length >= MAX_TASK_ASSIGNEES
  const limitId = useId()

  function toggle(memberId: string) {
    if (selected.includes(memberId)) onChange(selected.filter((id) => id !== memberId))
    else if (!atLimit) onChange([...selected, memberId])
  }

  return (
    <fieldset data-testid={`${testIdPrefix}-list`} aria-describedby={limitId} disabled={disabled} className="min-w-0">
      <legend className="mb-1 text-xs font-semibold text-aurora-text">
        {legend}{' '}
        <span className="font-normal text-aurora-text-secondary">
          {t('tasks.assignees.picked', { count: selected.length, max: MAX_TASK_ASSIGNEES })}
        </span>
      </legend>
      {members.length === 0 ? (
        <p className="text-xs text-aurora-text-secondary">{t('tasks.assignees.noMembers')}</p>
      ) : (
        <ul className="max-h-48 space-y-0.5 overflow-y-auto">
          {members.map((m) => {
            const checked = selected.includes(m.memberId)
            const blocked = !checked && atLimit
            return (
              <li key={m.memberId}>
                <label
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-aurora-text',
                    blocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-aurora-elevated',
                  )}
                >
                  <input
                    type="checkbox"
                    data-testid={`${testIdPrefix}-option-${m.memberId}`}
                    checked={checked}
                    disabled={blocked}
                    onChange={() => toggle(m.memberId)}
                    className="h-4 w-4 accent-aurora-primary"
                  />
                  <span className="min-w-0 truncate">{m.displayName?.trim() || m.email}</span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
      <p
        id={limitId}
        data-testid={`${testIdPrefix}-limit`}
        role="status"
        className={cn('mt-1 text-xs', atLimit ? 'font-medium text-aurora-warning-bright' : 'sr-only')}
      >
        {atLimit ? t('tasks.assignees.limit', { max: MAX_TASK_ASSIGNEES }) : ''}
      </p>
    </fieldset>
  )
}
