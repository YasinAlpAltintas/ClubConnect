import { useTranslation } from 'react-i18next'
import { REDUCE_MOTION, TEXT_SIZES, useAppearance } from '../lib/appearance'

const optionClass =
  'flex cursor-pointer items-start gap-3 rounded-xl border border-aurora-border px-3.5 py-2.5 hover:bg-aurora-elevated has-[:checked]:border-aurora-primary has-[:checked]:bg-aurora-elevated has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-aurora-primary'

/** Sample size of the "Aa" next to each text size, relative to the current root size. */
const SAMPLE_SIZE = { default: 'text-base', large: 'text-lg', 'x-large': 'text-xl' } as const

/** Motion & accessibility (INC-56): reduce motion, text size and high contrast. */
export default function AccessibilitySettings() {
  const { t } = useTranslation()
  const { reduceMotion, textSize, highContrast, setReduceMotion, setTextSize, setHighContrast } = useAppearance()

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="text-sm font-semibold text-aurora-text">{t('settings.accessibility.motion')}</legend>
        <p className="mt-0.5 text-sm text-aurora-text-secondary">{t('settings.accessibility.motionHint')}</p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {REDUCE_MOTION.map((option) => (
            <label key={option} data-testid={`settings-motion-${option}`} className={optionClass}>
              <input
                type="radio"
                name="reduceMotion"
                value={option}
                checked={reduceMotion === option}
                onChange={() => setReduceMotion(option)}
                className="mt-0.5 h-4 w-4 accent-aurora-primary focus:outline-none"
              />
              <span>
                <span className="block text-sm font-medium text-aurora-text">{t(`settings.accessibility.motionOptions.${option}.title`)}</span>
                <span className="block text-xs text-aurora-text-secondary">{t(`settings.accessibility.motionOptions.${option}.hint`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-aurora-text">{t('settings.accessibility.textSize')}</legend>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {TEXT_SIZES.map((option) => (
            <label key={option} data-testid={`settings-text-size-${option}`} className={`${optionClass} items-center`}>
              <input
                type="radio"
                name="textSize"
                value={option}
                checked={textSize === option}
                onChange={() => setTextSize(option)}
                className="h-4 w-4 accent-aurora-primary focus:outline-none"
              />
              <span className="flex flex-1 items-center justify-between gap-2">
                <span className="text-sm font-medium text-aurora-text">{t(`settings.accessibility.textSizes.${option}`)}</span>
                <span aria-hidden="true" className={`font-semibold leading-none text-aurora-text-secondary ${SAMPLE_SIZE[option]}`}>
                  Aa
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex items-start justify-between gap-4">
        <div>
          <p id="high-contrast-label" className="text-sm font-semibold text-aurora-text">
            {t('settings.accessibility.highContrast')}
          </p>
          <p id="high-contrast-hint" className="mt-0.5 text-sm text-aurora-text-secondary">
            {t('settings.accessibility.highContrastHint')}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={highContrast}
          aria-labelledby="high-contrast-label"
          aria-describedby="high-contrast-hint"
          data-testid="settings-high-contrast"
          onClick={() => setHighContrast(!highContrast)}
          className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary ${
            highContrast ? 'border-aurora-primary bg-aurora-primary' : 'border-aurora-border bg-aurora-elevated'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-4 w-4 rounded-full shadow-aurora-1 transition-transform ${
              highContrast ? 'translate-x-6 bg-aurora-on-accent' : 'translate-x-1 bg-aurora-text-secondary'
            }`}
          />
        </button>
      </div>

      <p className="text-xs text-aurora-text-muted">{t('settings.appearance.savedToAccount')}</p>
    </div>
  )
}
