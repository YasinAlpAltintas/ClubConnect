import { useTranslation } from 'react-i18next'
import { cn } from './cn'

/**
 * The ClubConnect logo mark (INC-66): two people side by side on a rounded tile.
 * Colours come from the theme tokens, so it fits every theme on light and dark backgrounds.
 * Vector, so it stays sharp on high-resolution screens; the shapes stay readable at 16px.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={cn('h-8 w-8 shrink-0', className)}>
      <rect width="32" height="32" rx="9" className="fill-aurora-primary" />
      <circle cx="11" cy="12" r="3.6" className="fill-aurora-on-accent" />
      <circle cx="21" cy="12" r="3.6" className="fill-aurora-on-accent" fillOpacity="0.75" />
      <path
        d="M6.5 23.5c1.4-3.2 4.3-5 7.5-5 1.2 0 2.3.2 3.3.7M15 23.5c1.4-3.2 4.3-5 7.5-5 .9 0 1.8.1 2.6.4"
        className="stroke-aurora-on-accent"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}

export interface LogoProps {
  /** Size of the mark; the wordmark scales with it. */
  size?: 'sm' | 'md'
  className?: string
  'data-testid'?: string
}

/** The logo mark with the wordmark "ClubConnect" (INC-66). */
export default function Logo({ size = 'md', className, 'data-testid': testId = 'app-logo' }: LogoProps) {
  const { t } = useTranslation()

  return (
    <span data-testid={testId} className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className={size === 'sm' ? 'h-6 w-6' : 'h-8 w-8'} />
      <span className={cn('font-bold tracking-tight text-aurora-text', size === 'sm' ? 'text-sm' : 'text-lg')}>
        {t('app.name')}
      </span>
    </span>
  )
}
