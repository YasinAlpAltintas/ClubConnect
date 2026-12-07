import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type InventoryCategory, type InventoryItemDto, INVENTORY_CATEGORIES, MAX_LOAN_DAY_OPTIONS, addInventoryItem } from '../lib/api'
import { Alert, Button, Modal } from './ui'

const FIELD_CLASS =
  'w-full rounded-xl bg-aurora-elevated px-3.5 py-2 text-xs text-aurora-text ring-1 ring-aurora-border placeholder:text-aurora-text-muted focus:ring-2 focus:ring-aurora-primary focus:outline-hidden'
const LABEL_CLASS = 'block text-xs font-semibold text-aurora-text mb-1'

export const MAX_ITEM_NAME_LENGTH = 100
export const MAX_ITEM_DESCRIPTION_LENGTH = 500
export const MAX_ITEM_LOCATION_LENGTH = 100
export const MAX_ITEM_QUANTITY = 20

export interface AddInventoryItemModalProps {
  clubId: string
  token?: string
  onClose: () => void
  /** Called with the added items: one, or several numbered ones. */
  onAdded: (items: InventoryItemDto[]) => void
  addItemFn?: typeof addInventoryItem
}

/**
 * Dialog for Club Admins to add an item to the inventory (INC-32).
 * The name is required, the description optional. A new item is Available.
 * The admin also picks the category, where it is kept, whether members can borrow it, the longest loan
 * and how many there are; more than one adds numbered items (INC-92).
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
  const [category, setCategory] = useState<InventoryCategory>('other')
  const [location, setLocation] = useState('')
  const [canBeBorrowed, setCanBeBorrowed] = useState(true)
  const [maxLoanDays, setMaxLoanDays] = useState(14)
  const [quantity, setQuantity] = useState('1')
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
    const count = Number(quantity)
    if (!Number.isInteger(count) || count < 1 || count > MAX_ITEM_QUANTITY) {
      setError(t('inventory.add.errors.quantity', { max: MAX_ITEM_QUANTITY }))
      return
    }

    setIsSubmitting(true)
    try {
      const added = await addItemFn(
        clubId,
        {
          name: trimmedName,
          description: description.trim() || undefined,
          category,
          location: location.trim() || undefined,
          canBeBorrowed,
          maxLoanDays,
          quantity: count,
        },
        token,
      )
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="add-item-category-select" className={LABEL_CLASS}>
              {t('inventory.add.fields.category')}
            </label>
            <select
              id="add-item-category-select"
              data-testid="add-item-category-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as InventoryCategory)}
              className={FIELD_CLASS}
            >
              {INVENTORY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`inventory.categories.${c}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="add-item-location-input" className={LABEL_CLASS}>
              {t('inventory.add.fields.location')}
            </label>
            <input
              id="add-item-location-input"
              data-testid="add-item-location-input"
              type="text"
              maxLength={MAX_ITEM_LOCATION_LENGTH}
              placeholder={t('inventory.add.fields.locationPlaceholder')}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={FIELD_CLASS}
            />
          </div>
        </div>

        <fieldset>
          <legend className={LABEL_CLASS}>{t('inventory.add.fields.canBeBorrowed')}</legend>
          <div className="flex flex-wrap gap-2">
            {[true, false].map((value) => (
              <label
                key={String(value)}
                className={`flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs ring-1 ${
                  canBeBorrowed === value ? 'bg-aurora-primary/10 ring-aurora-primary text-aurora-text' : 'ring-aurora-border text-aurora-text-secondary'
                }`}
              >
                <input
                  type="radio"
                  name="add-item-lend"
                  data-testid={value ? 'add-item-lend-yes' : 'add-item-lend-no'}
                  checked={canBeBorrowed === value}
                  onChange={() => setCanBeBorrowed(value)}
                  className="accent-aurora-primary"
                />
                {value ? t('inventory.add.fields.lendYes') : t('inventory.add.fields.lendNo')}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          {canBeBorrowed && (
            <div>
              <label htmlFor="add-item-max-loan-select" className={LABEL_CLASS}>
                {t('inventory.add.fields.maxLoan')}
              </label>
              <select
                id="add-item-max-loan-select"
                data-testid="add-item-max-loan-select"
                value={maxLoanDays}
                onChange={(e) => setMaxLoanDays(Number(e.target.value))}
                className={FIELD_CLASS}
              >
                {MAX_LOAN_DAY_OPTIONS.map((days) => (
                  <option key={days} value={days}>
                    {t(`inventory.loanLength.${days}`)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="add-item-quantity-input" className={LABEL_CLASS}>
              {t('inventory.add.fields.quantity')}
            </label>
            <input
              id="add-item-quantity-input"
              data-testid="add-item-quantity-input"
              type="number"
              min={1}
              max={MAX_ITEM_QUANTITY}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-describedby="add-item-quantity-hint"
              className={FIELD_CLASS}
            />
            <p id="add-item-quantity-hint" className="mt-1 text-xs text-aurora-text-muted">
              {t('inventory.add.fields.quantityHint')}
            </p>
          </div>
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
