import { useTranslation } from 'react-i18next'
import { type ClubColour, type ClubType } from '../lib/api'
import { clubAvatarClass } from './ClubAvatar'
import { cn } from './ui'

// INC-71: the details of a club, asked in two steps when a club is created and on one page in
// "Club details": name, type and address (step 1), then description, colour, contact email and website.

export interface ClubDetailsValues {
  name: string
  type: ClubType | ''
  address: string
  description: string
  colour: ClubColour
  contactEmail: string
  website: string
}

export type ClubDetailsErrors = Partial<Record<keyof ClubDetailsValues, string>>

export const CLUB_TYPES: ClubType[] = ['sport', 'study', 'culture', 'other']
export const CLUB_COLOURS: ClubColour[] = ['indigo', 'sky', 'orange', 'teal', 'green', 'pink']

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Checks one step (or both) and returns the i18n keys of the problems, per field. */
export function validateClubDetails(values: ClubDetailsValues, step: 1 | 2 | 'all'): ClubDetailsErrors {
  const errors: ClubDetailsErrors = {}
  if (step !== 2) {
    const name = values.name.trim()
    if (!name) errors.name = 'required'
    else if (name.length < 2) errors.name = 'name_min'
    else if (name.length > 100) errors.name = 'name_max'
    if (!values.type) errors.type = 'type_required'
    if (!values.address.trim()) errors.address = 'address_required'
    else if (values.address.trim().length > 200) errors.address = 'address_max'
  }
  if (step !== 1) {
    if (values.description.trim().length > 500) errors.description = 'desc_max'
    const email = values.contactEmail.trim()
    if (!email) errors.contactEmail = 'email_required'
    else if (!EMAIL.test(email)) errors.contactEmail = 'email_invalid'
    const website = values.website.trim()
    if (website) {
      try {
        const url = new URL(website.includes('://') ? website : `https://${website}`)
        if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) errors.website = 'website_invalid'
      } catch {
        errors.website = 'website_invalid'
      }
    }
  }
  return errors
}

const fieldClass = (invalid: boolean) =>
  cn(
    'mt-1.5 block w-full rounded-xl border bg-aurora-bg px-3.5 py-2.5 text-sm text-aurora-text placeholder:text-aurora-text-muted focus:outline-none focus:ring-2 disabled:opacity-50',
    invalid ? 'border-aurora-danger/80 focus:ring-aurora-danger/20' : 'border-aurora-border focus:border-aurora-primary focus:ring-aurora-primary/30',
  )

export interface ClubDetailsFieldsProps {
  values: ClubDetailsValues
  onChange: (values: ClubDetailsValues) => void
  errors: ClubDetailsErrors
  /** Which fields to show: step 1, step 2, or all on one page. */
  show: 1 | 2 | 'all'
  disabled?: boolean
}

export default function ClubDetailsFields({ values, onChange, errors, show, disabled }: ClubDetailsFieldsProps) {
  const { t } = useTranslation()
  const set = <K extends keyof ClubDetailsValues>(key: K, value: ClubDetailsValues[K]) => onChange({ ...values, [key]: value })
  const error = (key: keyof ClubDetailsValues) =>
    errors[key] ? (
      <p id={`club-${key}-error`} role="alert" className="mt-1.5 text-xs font-medium text-aurora-danger-bright">
        {t(`clubDetails.errors.${errors[key]}`)}
      </p>
    ) : null
  const describedBy = (key: keyof ClubDetailsValues, hint?: string) =>
    [errors[key] ? `club-${key}-error` : null, hint].filter(Boolean).join(' ') || undefined

  return (
    <div className="space-y-4">
      {show !== 2 && (
        <>
          <div>
            <label htmlFor="club-name" className="block text-sm font-medium text-aurora-text">
              {t('lobby.createModal.nameLabel')} <span className="text-aurora-danger-bright">*</span>
            </label>
            <input
              id="club-name"
              type="text"
              value={values.name}
              disabled={disabled}
              onChange={(e) => set('name', e.target.value)}
              placeholder={t('lobby.createModal.namePlaceholder')}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={describedBy('name')}
              className={fieldClass(Boolean(errors.name))}
            />
            {error('name')}
          </div>

          <fieldset>
            <legend className="block text-sm font-medium text-aurora-text">
              {t('clubDetails.type')} <span className="text-aurora-danger-bright">*</span>
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-2" aria-describedby={describedBy('type')}>
              {CLUB_TYPES.map((type) => (
                <label
                  key={type}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-aurora-primary',
                    values.type === type
                      ? 'border-aurora-primary bg-aurora-primary/10 font-semibold text-aurora-link'
                      : 'border-aurora-border text-aurora-text-secondary hover:border-aurora-primary/40',
                  )}
                >
                  <input
                    type="radio"
                    name="club-type"
                    value={type}
                    data-testid={`club-type-${type}`}
                    checked={values.type === type}
                    disabled={disabled}
                    onChange={() => set('type', type)}
                    className="sr-only"
                  />
                  {t(`clubDetails.types.${type}`)}
                </label>
              ))}
            </div>
            {error('type')}
          </fieldset>

          <div>
            <label htmlFor="club-address" className="block text-sm font-medium text-aurora-text">
              {t('clubDetails.address')} <span className="text-aurora-danger-bright">*</span>
            </label>
            <input
              id="club-address"
              type="text"
              autoComplete="street-address"
              value={values.address}
              disabled={disabled}
              onChange={(e) => set('address', e.target.value)}
              aria-invalid={Boolean(errors.address)}
              aria-describedby={describedBy('address', 'club-address-hint')}
              className={fieldClass(Boolean(errors.address))}
            />
            <p id="club-address-hint" className="mt-1 text-xs text-aurora-text-secondary">
              {t('clubDetails.addressHint')}
            </p>
            {error('address')}
          </div>
        </>
      )}

      {show !== 1 && (
        <>
          <div>
            <label htmlFor="club-description" className="block text-sm font-medium text-aurora-text">
              {t('lobby.createModal.descLabel')}
            </label>
            <textarea
              id="club-description"
              rows={3}
              value={values.description}
              disabled={disabled}
              onChange={(e) => set('description', e.target.value)}
              placeholder={t('lobby.createModal.descPlaceholder')}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={describedBy('description')}
              className={fieldClass(Boolean(errors.description))}
            />
            {error('description')}
          </div>

          <fieldset>
            <legend className="block text-sm font-medium text-aurora-text">
              {t('clubDetails.colour')} <span className="font-normal text-aurora-text-secondary">{t('clubDetails.colourHint')}</span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {CLUB_COLOURS.map((colour) => (
                <label
                  key={colour}
                  title={t(`clubDetails.colours.${colour}`)}
                  className={cn(
                    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-aurora-surface transition-shadow has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-aurora-primary',
                    clubAvatarClass(colour),
                    values.colour === colour ? 'ring-2 ring-aurora-text' : '',
                  )}
                >
                  <input
                    type="radio"
                    name="club-colour"
                    value={colour}
                    data-testid={`club-colour-${colour}`}
                    checked={values.colour === colour}
                    disabled={disabled}
                    onChange={() => set('colour', colour)}
                    className="sr-only"
                  />
                  <span className="sr-only">{t(`clubDetails.colours.${colour}`)}</span>
                  {values.colour === colour && (
                    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 text-club-on" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3.5 8.5l3 3 6-7" />
                    </svg>
                  )}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="club-contact-email" className="block text-sm font-medium text-aurora-text">
                {t('clubDetails.contactEmail')} <span className="text-aurora-danger-bright">*</span>
              </label>
              <input
                id="club-contact-email"
                type="email"
                autoComplete="email"
                value={values.contactEmail}
                disabled={disabled}
                onChange={(e) => set('contactEmail', e.target.value)}
                aria-invalid={Boolean(errors.contactEmail)}
                aria-describedby={describedBy('contactEmail')}
                className={fieldClass(Boolean(errors.contactEmail))}
              />
              {error('contactEmail')}
            </div>
            <div>
              <label htmlFor="club-website" className="block text-sm font-medium text-aurora-text">
                {t('clubDetails.website')} <span className="font-normal text-aurora-text-secondary">{t('clubDetails.optional')}</span>
              </label>
              <input
                id="club-website"
                type="url"
                inputMode="url"
                placeholder="https://"
                value={values.website}
                disabled={disabled}
                onChange={(e) => set('website', e.target.value)}
                aria-invalid={Boolean(errors.website)}
                aria-describedby={describedBy('website')}
                className={fieldClass(Boolean(errors.website))}
              />
              {error('website')}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
