import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { removeClubLogo, updateClubDetails, uploadClubLogo, type ClubDto } from '../lib/api'
import { compressLogo, logoProblem, useClubLogo } from '../lib/clubLogo'
import ClubLogoField from './ClubLogoField'
import ClubDetailsFields, { validateClubDetails, type ClubDetailsErrors, type ClubDetailsValues } from './ClubDetailsFields'
import { Alert, Button, Modal } from './ui'

export interface ClubDetailsDialogProps {
  club: ClubDto
  token?: string
  onClose: () => void
  onSaved: (club: ClubDto) => void
  saveFn?: typeof updateClubDetails
  /** For tests: replace compressing, uploading and removing the logo (INC-73). */
  logoApi?: { compress: typeof compressLogo; upload: typeof uploadClubLogo; remove: typeof removeClubLogo }
}

const defaultLogoApi = { compress: compressLogo, upload: uploadClubLogo, remove: removeClubLogo }

/**
 * "Club details" (INC-71): Club Admins change the name, type, address, description, colour,
 * contact email and website, all on one page. Clubs made before INC-71 can add them here.
 */
export default function ClubDetailsDialog({ club, token, onClose, onSaved, saveFn = updateClubDetails, logoApi = defaultLogoApi }: ClubDetailsDialogProps) {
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
  // INC-73: a newly chosen picture, or "remove the current one".
  const currentLogo = useClubLogo(club.id, club.logoVersion, token)
  const [pickedLogo, setPickedLogo] = useState<File | null>(null)
  const [pickedPreview, setPickedPreview] = useState<string | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  useEffect(() => () => {
    if (pickedPreview) URL.revokeObjectURL(pickedPreview)
  }, [pickedPreview])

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
      // The picture after the details, so a failing upload never loses the details.
      let logoVersion = saved.logoVersion ?? club.logoVersion ?? null
      try {
        if (pickedLogo) {
          logoVersion = (await logoApi.upload(club.id, await logoApi.compress(pickedLogo), token)).logoVersion
        } else if (removeLogo && club.logoVersion) {
          await logoApi.remove(club.id, token)
          logoVersion = null
        }
      } catch {
        setLogoError(t('clubLogo.errors.failed'))
        return
      }
      onSaved({ ...saved, logoVersion })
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
        <ClubLogoField
          preview={pickedPreview ?? (removeLogo ? null : currentLogo)}
          error={logoError}
          disabled={saving}
          onPick={(file) => {
            const problem = logoProblem(file)
            if (problem) {
              setLogoError(t(`clubLogo.errors.${problem}`))
              return
            }
            setLogoError(null)
            setPickedLogo(file)
            setPickedPreview(URL.createObjectURL(file))
            setRemoveLogo(false)
          }}
          onRemove={() => {
            setPickedLogo(null)
            setPickedPreview(null)
            setRemoveLogo(true)
          }}
        />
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
