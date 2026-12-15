import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AppHeader, Card } from '../components/ui'
import SiteFooter from '../components/SiteFooter'
import UserMenu from '../components/UserMenu'
import AppearanceSettings from '../components/AppearanceSettings'
import AccountSettings from '../components/AccountSettings'
import AccessibilitySettings from '../components/AccessibilitySettings'
import type { SupportedLanguage } from '../i18n'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import type { AuthenticatedMember } from './LobbyPage'

// Redesign order: who you are first, then how ClubConnect looks and behaves.
const SETTINGS_SECTIONS = ['account', 'appearance', 'motion', 'language'] as const
type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export interface SettingsPageProps {
  member: AuthenticatedMember
  onLogout: () => void
  /** Back to the page the user came from. */
  onBack: () => void
  /** After a name or e-mail change: the updated member, with a new token (INC-59). */
  onMemberUpdated?: (member: AuthenticatedMember) => void
}

const LANGUAGES: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'nl-BE', label: 'Nederlands' },
]

const optionClass =
  'flex cursor-pointer items-center gap-3 rounded-xl border border-aurora-border px-3.5 py-2.5 text-sm text-aurora-text hover:bg-aurora-elevated has-[:checked]:border-aurora-primary has-[:checked]:bg-aurora-elevated has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-aurora-primary'

/** Settings (INC-54): one page with Appearance, Motion & accessibility, Language and Profile & account. */
export default function SettingsPage({ member, onLogout, onBack, onMemberUpdated = () => {} }: SettingsPageProps) {
  const { t, i18n } = useTranslation()
  useDocumentTitle(t('settings.documentTitle'))
  // The menu marks the section that is in view (redesign).
  const [current, setCurrent] = useState<SettingsSection>(SETTINGS_SECTIONS[0])
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (visible) setCurrent(visible.target.id.replace('settings-', '') as SettingsSection)
      },
      { rootMargin: '-96px 0px -55% 0px' },
    )
    SETTINGS_SECTIONS.forEach((section) => {
      const element = document.getElementById(`settings-${section}`)
      if (element) observer.observe(element)
    })
    return () => observer.disconnect()
  }, [])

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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <button
          type="button"
          data-testid="settings-back"
          onClick={onBack}
          className="cursor-pointer rounded text-xs font-medium text-aurora-text-secondary hover:text-aurora-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
        >
          ← {t('settings.back')}
        </button>
        {/* Redesign: the title, and on the right that changes are kept in the account. */}
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px] sm:leading-tight">{t('settings.title')}</h1>
            <p className="mt-1.5 text-[15px] text-aurora-text-secondary">{t('settings.subtitle')}</p>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-aurora-text-secondary">
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 text-aurora-success-bright" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 8.5l3 3 6-7" />
            </svg>
            {t('settings.savedToAccount')}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[13.75rem_minmax(0,1fr)]">
          {/* Section links: a sticky list on desktop, a scrollable row on small screens. */}
          <nav aria-label={t('settings.sectionsLabel')} className="lg:sticky lg:top-24 lg:self-start">
            <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
              {SETTINGS_SECTIONS.map((section) => (
                <li key={section} className="shrink-0">
                  <a
                    href={`#settings`}
                    data-testid={`settings-nav-${section}`}
                    aria-current={current === section ? 'true' : undefined}
                    onClick={(e) => {
                      e.preventDefault()
                      setCurrent(section)
                      document.getElementById(`settings-${section}`)?.scrollIntoView({ block: 'start' })
                      document.getElementById(`settings-${section}-title`)?.focus({ preventScroll: true })
                    }}
                    className={`block whitespace-nowrap rounded-lg px-3 py-2 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary ${
                      current === section
                        ? 'bg-aurora-primary/12 font-medium text-aurora-link'
                        : 'text-aurora-text-secondary hover:bg-aurora-elevated hover:text-aurora-text'
                    }`}
                  >
                    {t(`settings.sections.${section}.title`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="space-y-6">
            <SettingsSectionCard section="account">
              <AccountSettings member={member} onMemberUpdated={onMemberUpdated} />
            </SettingsSectionCard>

            <SettingsSectionCard section="appearance">
              <AppearanceSettings />
            </SettingsSectionCard>

            <SettingsSectionCard section="motion">
              <AccessibilitySettings />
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
        <h2 id={`settings-${section}-title`} tabIndex={-1} className="text-[17px] font-semibold focus:outline-none">
          {t(`settings.sections.${section}.title`)}
        </h2>
        <p className="mt-1 text-sm text-aurora-text-secondary">{t(`settings.sections.${section}.description`)}</p>
        <div className="mt-5">{children}</div>
      </Card>
    </section>
  )
}
