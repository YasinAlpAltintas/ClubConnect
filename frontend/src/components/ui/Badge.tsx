import { type HTMLAttributes } from 'react'
import { cn } from './cn'

export type BadgeTone = 'neutral' | 'muted' | 'primary' | 'success' | 'warning' | 'danger'
export type BadgeSize = 'sm' | 'md'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
  size?: BadgeSize
}

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-aurora-elevated text-aurora-text-secondary ring-aurora-border',
  muted: 'bg-aurora-elevated text-aurora-text-muted ring-aurora-border',
  primary: 'bg-aurora-primary/10 text-aurora-primary ring-aurora-primary/20',
  success: 'bg-aurora-success/10 text-aurora-success-bright ring-aurora-success/20',
  warning: 'bg-aurora-warning/10 text-aurora-warning-soft ring-aurora-warning/20',
  danger: 'bg-aurora-danger/10 text-aurora-danger-bright ring-aurora-danger/20',
}

const SIZES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[10px]',
  md: 'px-2.5 py-0.5 text-xs',
}

export default function Badge({ tone = 'neutral', size = 'md', className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full font-semibold ring-1 ring-inset',
        TONES[tone],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  )
}
