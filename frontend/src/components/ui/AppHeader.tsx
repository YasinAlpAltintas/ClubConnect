import Logo from './Logo'
import { type ReactNode } from 'react'

export interface AppHeaderProps {
  /** Shown after the logo, e.g. a back button or the club switcher. */
  start?: ReactNode
  /** Right-hand actions, e.g. theme/language toggles and logout. */
  end?: ReactNode
}

/** Sticky top bar with a glass surface, shared by all signed-in pages. */
export default function AppHeader({ start, end }: AppHeaderProps) {
  return (
    <header className="glass-surface sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-aurora-border px-4 py-3 shadow-aurora-1 sm:px-6 sm:py-4">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <Logo />
        {start}
      </div>
      {end && <div className="flex flex-wrap items-center gap-2 sm:gap-3">{end}</div>}
    </header>
  )
}
