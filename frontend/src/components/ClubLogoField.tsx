import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { LOGO_TYPES } from '../lib/clubLogo'
import { Button } from './ui'

export interface ClubLogoFieldProps {
  /** The picture to show: the chosen file or the current logo; null for none. */
  preview: string | null
  onPick: (file: File) => void
  onRemove: () => void
  error?: string | null
  disabled?: boolean
}

/** "Logo or photo of the place" (INC-73): choose, see and remove the club's picture. */
export default function ClubLogoField({ preview, onPick, onRemove, error, disabled }: ClubLogoFieldProps) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  return (
    <div>
      <p id="club-logo-label" className="block text-sm font-medium text-aurora-text">
        {t('clubLogo.label')} <span className="font-normal text-aurora-text-secondary">{t('clubDetails.optional')}</span>
      </p>
      <div role="group" aria-labelledby="club-logo-label" className="mt-1.5 flex items-center gap-4 rounded-xl border border-dashed border-aurora-border p-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-aurora-elevated text-aurora-text-secondary">
          {preview ? (
            <img src={preview} alt={t('clubLogo.previewAlt')} data-testid="club-logo-preview" className="h-full w-full object-cover" />
          ) : (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <circle cx="9" cy="10" r="2" />
              <path d="M21 16l-5-5-8 8" />
            </svg>
          )}
        </span>
        <div className="min-w-0">
          <p className="text-xs text-aurora-text-secondary">{t('clubLogo.hint')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" disabled={disabled} data-testid="club-logo-upload" onClick={() => input.current?.click()}>
              {preview ? t('clubLogo.replace') : t('clubLogo.upload')}
            </Button>
            {preview && (
              <Button type="button" variant="subtle" size="sm" disabled={disabled} data-testid="club-logo-remove" onClick={onRemove}>
                {t('clubLogo.remove')}
              </Button>
            )}
          </div>
          <input
            ref={input}
            type="file"
            hidden
            accept={LOGO_TYPES.join(',')}
            data-testid="club-logo-input"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onPick(file)
              e.target.value = ''
            }}
          />
        </div>
      </div>
      {error && (
        <p role="alert" data-testid="club-logo-error" className="mt-1.5 text-xs font-medium text-aurora-danger-bright">
          {error}
        </p>
      )}
    </div>
  )
}
