import { cn } from './cn'

export type SpinnerSize = 'sm' | 'md' | 'lg'
export type SpinnerTone = 'primary' | 'on-accent'

export interface SpinnerProps {
  size?: SpinnerSize
  /** Use 'on-accent' inside solid buttons. */
  tone?: SpinnerTone
  className?: string
  'data-testid'?: string
}

const SIZES: Record<SpinnerSize, string> = {
  sm: 'h-3.5 w-3.5 border-2',
  md: 'h-5 w-5 border-2',
  lg: 'h-8 w-8 border-4',
}

const TONES: Record<SpinnerTone, string> = {
  primary: 'border-aurora-primary',
  'on-accent': 'border-aurora-on-accent',
}

export default function Spinner({ size = 'md', tone = 'primary', className, 'data-testid': testId }: SpinnerProps) {
  return (
    <span
      aria-hidden="true"
      data-testid={testId}
      className={cn(
        'inline-block shrink-0 animate-spin rounded-full border-r-transparent',
        SIZES[size],
        TONES[tone],
        className,
      )}
    />
  )
}
