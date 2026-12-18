import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { updateClubDetails, type ClubDto } from '../lib/api'
import ClubDetailsFields, { validateClubDetails, type ClubDetailsErrors, type ClubDetailsValues } from './ClubDetailsFields'
import { Alert, Button, Modal } from './ui'

export interface ClubDetailsDialogProps {
  club: ClubDto
  token?: string
  onClose: () => void
  onSaved: (club: ClubDto) => void
  saveFn?: typeof updateClubDetails
}

/**
 * "Club details" (INC-71): Club Admins change the name, type, address, description, colour,
 * contact email and website, all on one page. Clubs made before INC-71 can add them here.
 */
export default function ClubDetailsDialog({ club, token, onClose, onSaved, saveFn = updateClubDetails }: ClubDetailsDialogProps) {
  const { t } = useTranslation()
  const [values, setValues] = useState<ClubDetailsValues>({
    name: club.name,
    type: club.type ?? '',
    address: club.address ?? '',
    description: club.description ?? '',
    colour: club.colour ?? 'indigo',
    contactEmail: club.contactEmail ?? '',
    website: club.website ?? '',
  })
  const [errors, setErrors] = useState<ClubDetailsErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const found = validateClubDetails(values, 'all')
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    setSaveError(null)
    try {
      const saved = await saveFn(
        club.id,
        {
          name: values.name.trim(),
          description: values.description.trim() || undefined,
          type: values.type || undefined,
          address: values.address.trim(),
          colour: values.colour,
          contactEmail: values.contactEmail.trim(),
          website: values.website.trim() || undefined,
        },
        token,
      )
      onSaved(saved)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('lobby.createModal.apiError'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} labelledBy="club-details-title" size="lg" data-testid="club-details-dialog" panelClassName="text-aurora-text sm:p-8">
      <h2 id="club-details-title" className="text-xl font-bold tracking-tight">{t('clubDetails.title')}</h2>
      <p className="mt-1 text-sm text-aurora-text-secondary">{t('clubDetails.subtitle')}</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {saveError && (
          <Alert tone="danger" data-testid="club-details-error">
            {saveError}
          </Alert>
        )}
        <ClubDetailsFields
          values={values}
          onChange={(next) => {
            setValues(next)
            if (Object.keys(errors).length > 0) setErrors({})
          }}
          errors={errors}
          show="all"
          disabled={saving}
        />
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="subtle" onClick={onClose} disabled={saving}>
            {t('lobby.createModal.cancel')}
          </Button>
          <Button type="submit" loading={saving} data-testid="club-details-save">
            {saving ? t('clubDetails.saving') : t('clubDetails.save')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
