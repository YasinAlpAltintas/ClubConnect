import { useTranslation } from 'react-i18next'
import { ACCENTS, ACCENT_SWATCHES, DENSITIES, useAppearance, type Accent } from '../lib/appearance'
import { isLightTheme, THEME_CHOICES, useTheme, type ThemeChoice, type ThemeId } from '../lib/useTheme'

const CheckIcon = () => (
  <svg className="h-4 w-4 shrink-0 text-aurora-link" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
  </svg>
)

/**
 * A small mock-up of the app in one theme (and the chosen accent). It sets data-theme on its own
 * element, so the raw theme variables inside it are that theme's colours.
 */
function ThemePreview({ theme, accent }: { theme: ThemeId; accent: Accent }) {
  return (
    <div
      aria-hidden="true"
      data-theme={theme}
      data-accent={accent === 'default' ? undefined : accent}
      className={`${isLightTheme(theme) ? 'theme-light' : 'dark'} h-full w-full p-2.5`}
      style={{ background: 'var(--bg-app)' }}
    >
      <div className="space-y-1.5 rounded-md p-2" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }}>
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: 'var(--text-primary)' }} />
        <div className="h-1.5 w-1/2 rounded-full" style={{ background: 'var(--text-secondary)' }} />
        <div className="mt-2 h-3 w-10 rounded" style={{ background: 'var(--primary-color)' }} />
      </div>
    </div>
  )
}

function ChoicePreview({ choice, accent }: { choice: ThemeChoice; accent: Accent }) {
  if (choice !== 'system') return <ThemePreview theme={choice} accent={accent} />
  // System: half Aurora Dark, half Aurora Light.
  return (
    <div className="grid h-full w-full grid-cols-2">
      <div className="overflow-hidden">
        <ThemePreview theme="aurora-dark" accent={accent} />
      </div>
      <div className="overflow-hidden">
        <ThemePreview theme="aurora-light" accent={accent} />
      </div>
    </div>
  )
}

const focusRing =
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-aurora-primary'

/** Appearance section of Settings (INC-55): theme preview cards, accent colour and density. */
export default function AppearanceSettings() {
  const { t } = useTranslation()
  const { choice, theme, setChoice } = useTheme()
  const { accent, density, setAccent, setDensity } = useAppearance()

  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="text-sm font-semibold text-aurora-text">{t('header.theme')}</legend>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {THEME_CHOICES.map((option) => {
            const selected = choice === option
            return (
              <label
                key={option}
                data-testid={`settings-theme-${option}`}
                data-selected={selected}
                className={`group cursor-pointer overflow-hidden rounded-xl border-2 bg-aurora-surface ${focusRing} ${
                  selected ? 'border-aurora-primary' : 'border-aurora-border hover:border-aurora-text-muted'
                }`}
              >
                <input
                  type="radio"
                  name="theme"
                  value={option}
                  checked={selected}
                  onChange={() => setChoice(option)}
                  className="sr-only"
                />
                <div className="h-20 border-b border-aurora-border">
                  <ChoicePreview choice={option} accent={accent} />
                </div>
                <span className="flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium text-aurora-text">
                  {t(`theme.names.${option}`)}
                  {selected && <CheckIcon />}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-aurora-text">{t('settings.appearance.accent')}</legend>
        <p className="mt-1 text-sm text-aurora-text-secondary">{t('settings.appearance.accentHint')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {ACCENTS.map((option) => {
            const selected = accent === option
            return (
              <label
                key={option}
                data-testid={`settings-accent-${option}`}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm text-aurora-text ${focusRing} ${
                  selected ? 'border-aurora-primary bg-aurora-elevated font-semibold' : 'border-aurora-border hover:bg-aurora-elevated'
                }`}
              >
                <input
                  type="radio"
                  name="accent"
                  value={option}
                  checked={selected}
                  onChange={() => setAccent(option)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  // 'Theme default' shows the current theme's own accent: data-theme here, without data-accent.
                  data-theme={option === 'default' ? theme : undefined}
                  className="h-4 w-4 shrink-0 rounded-full ring-1 ring-aurora-border"
                  style={{
                    background:
                      option === 'default'
                        ? 'conic-gradient(var(--primary-color) 0 50%, var(--bg-elevated) 0 100%)'
                        : ACCENT_SWATCHES[option],
                  }}
                />
                {t(`settings.appearance.accents.${option}`)}
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-aurora-text">{t('settings.appearance.density')}</legend>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {DENSITIES.map((option) => (
            <label
              key={option}
              data-testid={`settings-density-${option}`}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border border-aurora-border px-3.5 py-2.5 hover:bg-aurora-elevated has-[:checked]:border-aurora-primary has-[:checked]:bg-aurora-elevated ${focusRing}`}
            >
              <input
                type="radio"
                name="density"
                value={option}
                checked={density === option}
                onChange={() => setDensity(option)}
                className="mt-0.5 h-4 w-4 accent-aurora-primary"
              />
              <span>
                <span className="block text-sm font-medium text-aurora-text">{t(`settings.appearance.densities.${option}.title`)}</span>
                <span className="block text-xs text-aurora-text-secondary">{t(`settings.appearance.densities.${option}.hint`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="text-xs text-aurora-text-muted" data-testid="settings-appearance-saved">
        {t('settings.appearance.savedToAccount')}
      </p>
    </div>
  )
}
