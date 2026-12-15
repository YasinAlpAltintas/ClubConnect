import { useTranslation } from 'react-i18next'
import { teamsNewMeetingUrl, type EventMode } from '../lib/meetingLinks'
import { cn } from './ui'

const MODES: EventMode[] = ['on_site', 'online', 'hybrid']

export interface EventPlaceFieldsProps {
  /** "new-event" or "edit-event": the prefix of the ids and test ids. */
  prefix: string
  mode: EventMode
  onModeChange: (mode: EventMode) => void
  location: string
  onLocationChange: (value: string) => void
  link: string
  onLinkChange: (value: string) => void
  /** For "Create in Teams": the event as filled in so far. */
  title: string
  start?: Date
  end?: Date
  description?: string
  fieldClass: string
  labelClass: string
}

/**
 * Where an event takes place (INC-108): first On site, Online or Both, then only the fields that
 * fit. Online events get "Create in Teams", which opens a new Teams meeting with the details
 * filled in; any other meeting link can be pasted too.
 */
export default function EventPlaceFields({
  prefix,
  mode,
  onModeChange,
  location,
  onLocationChange,
  link,
  onLinkChange,
  title,
  start,
  end,
  description,
  fieldClass,
  labelClass,
}: EventPlaceFieldsProps) {
  const { t } = useTranslation()
  const showPlace = mode !== 'online'
  const showLink = mode !== 'on_site'

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className={labelClass}>{t('calendar.format.label')}</legend>
        <div role="radiogroup" className="inline-flex rounded-lg border border-aurora-border bg-aurora-elevated p-0.5">
          {MODES.map((option) => (
            <label
              key={option}
              className={cn(
                'cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-aurora-primary',
                mode === option ? 'bg-aurora-surface text-aurora-text shadow-aurora-1' : 'text-aurora-text-secondary hover:text-aurora-text',
              )}
            >
              <input
                type="radio"
                name={`${prefix}-mode`}
                value={option}
                data-testid={`${prefix}-mode-${option}`}
                checked={mode === option}
                onChange={() => onModeChange(option)}
                className="sr-only"
              />
              {t(`calendar.format.${option}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {showPlace && (
        <div>
          <label htmlFor={`${prefix}-location-input`} className={labelClass}>
            {t('calendar.newEvent.fields.location', 'Location / Room')}
          </label>
          <input
            id={`${prefix}-location-input`}
            type="text"
            data-testid={`${prefix}-location-input`}
            maxLength={200}
            placeholder={t('calendar.newEvent.fields.locationPlaceholder', 'e.g. Campus Building B, Room 2.14')}
            value={location}
            onChange={(e) => onLocationChange(e.target.value)}
            className={fieldClass}
          />
        </div>
      )}

      {showLink && (
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor={`${prefix}-link-input`} className={cn(labelClass, 'mb-0')}>
              {t('calendar.format.link')}
            </label>
            <a
              href={teamsNewMeetingUrl({ title, start, end, description })}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`${prefix}-create-teams`}
              className="rounded text-xs font-semibold text-aurora-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
            >
              {t('calendar.format.createInTeams')}
            </a>
          </div>
          <input
            id={`${prefix}-link-input`}
            type="url"
            inputMode="url"
            data-testid={`${prefix}-link-input`}
            maxLength={500}
            placeholder="https://"
            value={link}
            onChange={(e) => onLinkChange(e.target.value)}
            aria-describedby={`${prefix}-link-hint`}
            className={fieldClass}
          />
          <p id={`${prefix}-link-hint`} className="mt-1 text-xs text-aurora-text-secondary">
            {t('calendar.format.linkHint')}
          </p>
        </div>
      )}
    </div>
  )
}
