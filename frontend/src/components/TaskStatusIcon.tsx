import { type ClubTaskStatus } from '../lib/api'
import { cn } from './ui'

/**
 * The status of a task as a small icon, as in the redesign (and Linear): To do is an empty grey
 * circle, In progress a half-filled amber circle, Done a filled check in the primary colour.
 */
export default function TaskStatusIcon({ status, className }: { status: ClubTaskStatus; className?: string }) {
  if (status === 'done') {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className={cn('h-4 w-4 shrink-0 text-aurora-primary', className)}>
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <path d="M5 8.2l2 2 4-4.2" fill="none" stroke="var(--on-accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (status === 'in_progress') {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className={cn('h-4 w-4 shrink-0 text-aurora-progress', className)}>
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 3.5a4.5 4.5 0 0 1 0 9z" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn('h-4 w-4 shrink-0 text-aurora-text-muted', className)}>
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}
