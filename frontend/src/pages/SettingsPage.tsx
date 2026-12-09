import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AppHeader, Card } from '../components/ui'
import SiteFooter from '../components/SiteFooter'
import UserMenu from '../components/UserMenu'
import type { SupportedLanguage } from '../i18n'
import { THEME_CHOICES, useTheme } from '../lib/useTheme'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import type { AuthenticatedMember } from './LobbyPage'

const SETTINGS_SECTIONS = ['appearance', 'motion', 'language', 'account'] as const
type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export interface SettingsPageProps {
  member: AuthenticatedMember
  onLogout: () => void
  /** Back to the page the user came from. */
  onBack: () => void
}

const LANGUAGES: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'nl-BE', label: 'Nederlands' },
]

const optionClass =
  'flex cursor-pointer items-center gap-3 rounded-xl border border-aurora-border px-3.5 py-2.5 text-sm text-aurora-text hover:bg-aurora-elevated has-[:checked]:border-aurora-primary has-[:checked]:bg-aurora-elevated has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-aurora-primary'

/** Settings (INC-54): one page with Appearance, Motion & accessibility, Language and Profile & account. */
export default function SettingsPage({ member, onLogout, onBack }: SettingsPageProps) {
  const { t, i18n } = useTranslation()
  const { choice, setChoice } = useTheme()
  useDocumentTitle(t('settings.documentTitle'))

  return (
    <div className="flex min-h-screen flex-col bg-aurora-bg text-aurora-text" data-testid="settings-page">
      <AppHeader
        location={[{ label: t('settings.title'), testId: 'header-settings-crumb' }]}
        end={
          <UserMenu
            displayName={member.displayName}
            email={member.email}
            onLogout={onLogout}
            logoutTestId="header-logout-btn"
          />
        }
      />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <button
          type="button"
          data-testid="settings-back"
          onClick={onBack}
          className="cursor-pointer rounded text-xs font-medium text-aurora-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
        >
          ← {t('settings.back')}
        </button>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{t('settings.title')}</h1>
        <p className="mt-1 text-sm text-aurora-text-secondary">{t('settings.subtitle')}</p>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
          {/* Section links: a sticky list on desktop, a scrollable row on small screens. */}
          <nav aria-label={t('settings.sectionsLabel')} className="lg:sticky lg:top-24 lg:self-start">
            <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
              {SETTINGS_SECTIONS.map((section) => (
                <li key={section} className="shrink-0">
                  <a
                    href={`#settings`}
                    data-testid={`settings-nav-${section}`}
                    onClick={(e) => {
                      e.preventDefault()
                      document.getElementById(`settings-${section}`)?.scrollIntoView({ block: 'start' })
                      document.getElementById(`settings-${section}-title`)?.focus({ preventScroll: true })
                    }}
                    className="block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                  >
                    {t(`settings.sections.${section}.title`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="space-y-6">
            <SettingsSectionCard section="appearance">
              <fieldset>
                <legend className="text-sm font-semibold text-aurora-text">{t('header.theme')}</legend>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {THEME_CHOICES.map((option) => (
                    <label key={option} className={optionClass} data-testid={`settings-theme-${option}`}>
                      <input
                        type="radio"
                        name="theme"
                        value={option}
                        checked={choice === option}
                        onChange={() => setChoice(option)}
                        className="h-4 w-4 accent-aurora-primary"
                      />
                      {t(`theme.names.${option}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            </SettingsSectionCard>

            <SettingsSectionCard section="motion">
              <p className="text-sm text-aurora-text-secondary" data-testid="settings-motion-soon">
                {t('settings.comingSoon')}
              </p>
            </SettingsSectionCard>

            <SettingsSectionCard section="language">
              <fieldset>
                <legend className="sr-only">{t('header.language')}</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {LANGUAGES.map(({ code, label }) => (
                    <label key={code} className={optionClass} data-testid={`settings-language-${code}`}>
                      <input
                        type="radio"
                        name="language"
                        value={code}
                        lang={code}
                        checked={i18n.language === code}
                        onChange={() => void i18n.changeLanguage(code)}
                        className="h-4 w-4 accent-aurora-primary"
                      />
                      <span lang={code}>{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </SettingsSectionCard>

            <SettingsSectionCard section="account">
              <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-aurora-text-secondary">{t('settings.account.name')}</dt>
                  <dd className="mt-1 font-medium break-words" data-testid="settings-account-name">
                    {member.displayName?.trim() || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-aurora-text-secondary">{t('settings.account.email')}</dt>
                  <dd className="mt-1 font-medium break-all" data-testid="settings-account-email">
                    {member.email}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-sm text-aurora-text-secondary">{t('settings.comingSoon')}</p>
            </SettingsSectionCard>
          </div>
        </div>
      </main>
      <SiteFooter variant="app" />
    </div>
  )
}

function SettingsSectionCard({ section, children }: { section: SettingsSection; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <section
      id={`settings-${section}`}
      aria-labelledby={`settings-${section}-title`}
      data-testid={`settings-section-${section}`}
      className="scroll-mt-24"
    >
      <Card>
        <h2 id={`settings-${section}-title`} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
          {t(`settings.sections.${section}.title`)}
        </h2>
        <p className="mt-1 text-sm text-aurora-text-secondary">{t(`settings.sections.${section}.description`)}</p>
        <div className="mt-5">{children}</div>
      </Card>
    </section>
  )
}
