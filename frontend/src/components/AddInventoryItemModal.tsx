import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type InventoryItemDto, addInventoryItem } from '../lib/api'
import { Alert, Button, Modal } from './ui'

const FIELD_CLASS =
  'w-full rounded-xl bg-aurora-elevated px-3.5 py-2 text-xs text-aurora-text ring-1 ring-aurora-border placeholder:text-aurora-text-muted focus:ring-2 focus:ring-aurora-primary focus:outline-hidden'
const LABEL_CLASS = 'block text-xs font-semibold text-aurora-text mb-1'

export const MAX_ITEM_NAME_LENGTH = 100
export const MAX_ITEM_DESCRIPTION_LENGTH = 500

export interface AddInventoryItemModalProps {
  clubId: string
  token?: string
  onClose: () => void
  onAdded: (item: InventoryItemDto) => void
  addItemFn?: typeof addInventoryItem
}

/**
 * Dialog for Club Admins to add an item to the inventory (INC-32).
 * The name is required, the description optional. A new item is Available.
 * On a failed save the dialog stays open with the typed values, so nothing is lost and no false item appears.
 */
export default function AddInventoryItemModal({
  clubId,
  token,
  onClose,
  onAdded,
  addItemFn = addInventoryItem,
}: AddInventoryItemModalProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // A second click while saving never sends a duplicate item.
    if (isSubmitting) return
    setError(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError(t('inventory.add.errors.nameRequired'))
      return
    }
    if (trimmedName.length > MAX_ITEM_NAME_LENGTH) {
      setError(t('inventory.add.errors.nameTooLong', { max: MAX_ITEM_NAME_LENGTH }))
      return
    }
    if (description.trim().length > MAX_ITEM_DESCRIPTION_LENGTH) {
      setError(t('inventory.add.errors.descriptionTooLong', { max: MAX_ITEM_DESCRIPTION_LENGTH }))
      return
    }

    setIsSubmitting(true)
    try {
      const added = await addItemFn(clubId, { name: trimmedName, description: description.trim() || undefined }, token)
      onAdded(added)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('inventory.add.errors.generic'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      data-testid="add-item-modal"
      labelledBy="add-item-heading"
      size="lg"
      panelClassName="text-aurora-text sm:p-7"
      onClose={isSubmitting ? undefined : onClose}
    >
      <div className="flex items-start justify-between border-b border-aurora-border/60 pb-4">
        <div>
          <h3 id="add-item-heading" className="text-lg font-bold tracking-tight text-aurora-text">
            {t('inventory.add.title')}
          </h3>
          <p className="mt-0.5 text-xs text-aurora-text-secondary">{t('inventory.add.subtitle')}</p>
        </div>
        <button
          type="button"
          data-testid="add-item-close-btn"
          onClick={onClose}
          disabled={isSubmitting}
          className="cursor-pointer rounded-lg p-1 text-aurora-text-secondary hover:text-aurora-text"
          aria-label={t('inventory.add.close')}
        >
          ✕
        </button>
      </div>

      {error && (
        <Alert tone="danger" data-testid="add-item-error" className="mt-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4" data-testid="add-item-form">
        <div>
          <label htmlFor="add-item-name-input" className={LABEL_CLASS}>
            {t('inventory.add.fields.name')} *
          </label>
          <input
            id="add-item-name-input"
            data-testid="add-item-name-input"
            type="text"
            autoFocus
            required
            maxLength={MAX_ITEM_NAME_LENGTH}
            placeholder={t('inventory.add.fields.namePlaceholder')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={FIELD_CLASS}
          />
        </div>

        <div>
          <label htmlFor="add-item-description-input" className={LABEL_CLASS}>
            {t('inventory.add.fields.description')}
          </label>
          <textarea
            id="add-item-description-input"
            data-testid="add-item-description-input"
            rows={3}
            maxLength={MAX_ITEM_DESCRIPTION_LENGTH}
            placeholder={t('inventory.add.fields.descriptionPlaceholder')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={`${FIELD_CLASS} resize-y`}
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-aurora-border/60 pt-4">
          <Button variant="secondary" data-testid="add-item-cancel-btn" onClick={onClose} disabled={isSubmitting}>
            {t('inventory.add.cancel')}
          </Button>
          <Button type="submit" data-testid="add-item-submit-btn" loading={isSubmitting}>
            {isSubmitting ? t('inventory.add.submitting') : t('inventory.add.submit')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
