import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Logo from './Logo'

/** One step of the location shown after the logo (INC-64), e.g. "My clubs › Robotics › Tasks". */
export interface AppHeaderCrumb {
  /** Plain text, or a custom control such as the club switcher. */
  label: ReactNode
  /** Makes the step a link back to that place. The last step is the current page and is never a link. */
  onClick?: () => void
  testId?: string
}

export interface AppHeaderProps {
  /** Where the user is (signed-in pages). Rendered as a breadcrumb after the logo. */
  location?: AppHeaderCrumb[]
  /** Shown after the logo when there is no location, e.g. on public pages. */
  start?: ReactNode
  /** Right-hand side: the avatar menu on signed-in pages, toggles and links on public pages. */
  end?: ReactNode
  /** Before the logo, e.g. the menu button that opens the sidebar drawer on small screens (INC-63). */
  leading?: ReactNode
}

/** Sticky top bar with a glass surface: logo and location on the left, one menu on the right (INC-64). */
export default function AppHeader({ location, start, end, leading }: AppHeaderProps) {
  const { t } = useTranslation()

  return (
    <header className="glass-surface sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-aurora-border px-4 py-3 shadow-aurora-1 sm:px-6">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        {leading}
        <Logo className="shrink-0" />
        {location && location.length > 0 ? (
          <nav aria-label={t('header.location')} className="min-w-0" data-testid="header-location">
            <ol className="flex min-w-0 items-center gap-1.5 text-sm">
              {location.map((crumb, i) => {
                const isLast = i === location.length - 1
                // On narrow screens only the last two steps are shown, so the bar stays on one line.
                const hideOnMobile = i < location.length - 2
                return (
                  <Fragment key={i}>
                    {i > 0 && (
                      <li aria-hidden="true" className={`shrink-0 text-aurora-text-muted ${i - 1 < location.length - 2 ? 'hidden sm:block' : ''}`}>
                        ›
                      </li>
                    )}
                    <li className={`${isLast ? 'max-w-[60%] shrink-0 sm:max-w-none' : 'min-w-0'} ${hideOnMobile ? 'hidden sm:block' : ''}`}>
                      {crumb.onClick && !isLast ? (
                        <button
                          type="button"
                          data-testid={crumb.testId}
                          onClick={crumb.onClick}
                          className="block max-w-full cursor-pointer truncate rounded font-medium text-aurora-text-secondary hover:text-aurora-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                        >
                          {crumb.label}
                        </button>
                      ) : (
                        <span
                          data-testid={crumb.testId}
                          aria-current={isLast ? 'page' : undefined}
                          className={`block truncate ${isLast ? 'font-semibold text-aurora-text' : 'text-aurora-text-secondary'}`}
                        >
                          {crumb.label}
                        </span>
                      )}
                    </li>
                  </Fragment>
                )
              })}
            </ol>
          </nav>
        ) : (
          start
        )}
      </div>
      {end && <div className="flex shrink-0 items-center gap-2 sm:gap-3">{end}</div>}
    </header>
  )
}
