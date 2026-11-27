import { type ButtonHTMLAttributes, type Ref } from 'react'
import { cn } from './cn'
import Spinner from './Spinner'

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'subtle'
  | 'ghost'
  | 'danger'
  | 'warning'
  | 'primary-soft'
  | 'warning-soft'
  | 'danger-soft'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  /** Shows a spinner and disables the button. */
  loading?: boolean
  ref?: Ref<HTMLButtonElement>
}

const BASE =
  'btn-tactile inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold cursor-pointer ' +
  'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-aurora-primary text-aurora-on-accent shadow-aurora-1 hover:bg-aurora-primary-hover',
  secondary: 'bg-aurora-elevated text-aurora-text ring-1 ring-aurora-border hover:bg-aurora-border',
  outline:
    'bg-transparent text-aurora-text-secondary ring-1 ring-aurora-border hover:bg-aurora-elevated hover:text-aurora-text',
  subtle: 'bg-transparent text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text',
  ghost: 'bg-transparent text-aurora-primary hover:bg-aurora-primary/10',
  danger: 'bg-aurora-danger text-aurora-on-accent shadow-aurora-1 hover:bg-aurora-danger-strong',
  warning: 'bg-aurora-warning text-aurora-on-accent shadow-aurora-1 hover:bg-aurora-warning-strong',
  // Tinted variants for compact inline actions, e.g. table row buttons.
  'primary-soft': 'bg-aurora-primary/10 text-aurora-primary ring-1 ring-aurora-primary/20 hover:bg-aurora-primary/20',
  'warning-soft': 'bg-aurora-warning/10 text-aurora-warning-bright ring-1 ring-aurora-warning/20 hover:bg-aurora-warning/20',
  'danger-soft': 'bg-aurora-danger/10 text-aurora-danger-bright ring-1 ring-aurora-danger/20 hover:bg-aurora-danger/20',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-xs',
  lg: 'px-5 py-2.5 text-sm',
}

const SOLID_VARIANTS: ButtonVariant[] = ['primary', 'danger', 'warning']

export default function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  type = 'button',
  disabled,
  className,
  children,
  ref,
  ...rest
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && 'w-full', className)}
      {...rest}
    >
      {loading && <Spinner size="sm" tone={SOLID_VARIANTS.includes(variant) ? 'on-accent' : 'primary'} />}
      {children}
    </button>
  )
}
