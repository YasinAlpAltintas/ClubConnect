import { type ReactNode } from 'react'

export interface PageHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  /** Small element next to the title, e.g. a count badge. */
  badge?: ReactNode
  /** Optional "← back" link above the title. */
  back?: { label: ReactNode; onClick: () => void; testId?: string }
  /** Right-aligned actions, e.g. a primary button. */
  actions?: ReactNode
  titleTestId?: string
  subtitleTestId?: string
}

/** Title block at the top of a page: optional back link, heading, badge, subtitle and actions. */
export default function PageHeader({
  title,
  subtitle,
  badge,
  back,
  actions,
  titleTestId,
  subtitleTestId,
}: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {back && (
          <button
            type="button"
            data-testid={back.testId}
            onClick={back.onClick}
            className="inline-flex cursor-pointer items-center text-xs font-semibold text-aurora-link transition-colors hover:text-aurora-muted"
          >
            ← {back.label}
          </button>
        )}
        <div className={back ? 'mt-2 flex items-center gap-3' : 'flex items-center gap-3'}>
          <h1 data-testid={titleTestId} className="text-2xl font-bold tracking-tight text-aurora-text sm:text-[28px] sm:leading-tight">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p data-testid={subtitleTestId} className="mt-1.5 text-[15px] text-aurora-text-secondary">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-3">{actions}</div>}
    </div>
  )
}
