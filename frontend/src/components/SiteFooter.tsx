import { useTranslation } from 'react-i18next'
import Logo from './ui/Logo'

/** Pages behind the footer links (INC-67). They are placeholders until the real texts exist. */
export const INFO_PAGES = ['privacy', 'terms', 'contact'] as const
export type InfoPageKind = (typeof INFO_PAGES)[number]

export interface SiteFooterProps {
  /**
   * `public`: login, register, landing and info pages: logo, © year and the Privacy, Terms and Contact links.
   * `app`: signed-in pages: © and the app version on the left, the Privacy, Terms and Contact links on the right (redesign).
   */
  variant?: 'public' | 'app'
}

const linkClass =
  'rounded text-aurora-text-secondary hover:text-aurora-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary'

/** Footer shown at the bottom of every page, also on short pages (INC-67). */
export default function SiteFooter({ variant = 'public' }: SiteFooterProps) {
  const { t } = useTranslation()
  const year = new Date().getFullYear()

  if (variant === 'app') {
    return (
      <footer data-testid="app-footer" className="mx-auto mt-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-aurora-border py-5 text-xs text-aurora-text-muted">
          <p className="flex gap-1.5">
            <span>{t('footer.rights', { year })}</span>
            <span data-testid="app-version">{t('footer.version', { version: __APP_VERSION__ })}</span>
          </p>
          <nav aria-label={t('footer.linksLabel')}>
            <ul className="flex flex-wrap items-center gap-4">
              {INFO_PAGES.map((page) => (
                <li key={page}>
                  <a href={`#${page}`} data-testid={`app-footer-link-${page}`} className={linkClass}>
                    {t(`footer.links.${page}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
    )
  }

  return (
    <footer data-testid="site-footer" className="mt-auto border-t border-aurora-border [view-transition-name:site-footer]">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-6 text-xs text-aurora-text-muted sm:px-6">
        <div className="flex items-center gap-3">
          <Logo size="sm" data-testid="footer-logo" />
          <span>{t('footer.rights', { year })}</span>
        </div>
        <nav aria-label={t('footer.linksLabel')}>
          <ul className="flex flex-wrap items-center gap-4">
            {INFO_PAGES.map((page) => (
              <li key={page}>
                <a href={`#${page}`} data-testid={`footer-link-${page}`} className={linkClass}>
                  {t(`footer.links.${page}`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  )
}
