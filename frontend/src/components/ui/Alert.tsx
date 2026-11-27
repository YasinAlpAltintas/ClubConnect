import { type HTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from './cn'

export type AlertTone = 'success' | 'danger' | 'warning' | 'info'

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone
  /** Shows a close button when provided. */
  onDismiss?: () => void
}

const TONES: Record<AlertTone, string> = {
  success: 'bg-aurora-success/10 text-aurora-success-soft ring-aurora-success/20',
  danger: 'bg-aurora-danger/10 text-aurora-danger-soft ring-aurora-danger/20',
  warning: 'bg-aurora-warning/10 text-aurora-warning-soft ring-aurora-warning/20',
  info: 'bg-aurora-primary/10 text-aurora-muted ring-aurora-primary/20',
}

export default function Alert({ tone = 'info', onDismiss, className, children, role, ...rest }: AlertProps) {
  const { t } = useTranslation()

  return (
    <div
      role={role ?? (tone === 'danger' ? 'alert' : 'status')}
      className={cn('flex items-center justify-between gap-3 rounded-xl p-4 text-xs font-medium ring-1', TONES[tone], className)}
      {...rest}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('common.dismiss', 'Dismiss')}
          className="shrink-0 cursor-pointer text-xs opacity-75 hover:opacity-100"
        >
          ✕
        </button>
      )}
    </div>
  )
}
