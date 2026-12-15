import { useTranslation } from 'react-i18next'
import { cn } from './ui'

/** A small camera mark for online and hybrid events (INC-108), with its meaning for screen readers. */
export default function OnlineIcon({ className }: { className?: string }) {
  const { t } = useTranslation()
  const label = t('calendar.format.online_badge')
  return (
    <span data-testid="event-online-icon" title={label} className={cn('inline-flex shrink-0', className)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 10l4.5-2.5v9L15 14M4 7h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  )
}
