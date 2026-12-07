import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type InventoryItemDto, borrowInventoryItem } from '../lib/api'
import { addDays, toDateOnly } from '../lib/dateOnly'
import { Alert, Button, Modal } from './ui'

const FIELD_CLASS =
  'w-full rounded-xl bg-aurora-elevated px-3.5 py-2 text-xs text-aurora-text ring-1 ring-aurora-border focus:ring-2 focus:ring-aurora-primary focus:outline-hidden'

/** Default loan length offered in the dialog, in days. */
export const DEFAULT_LOAN_DAYS = 7

export interface BorrowItemModalProps {
  clubId: string
  item: InventoryItemDto
  token?: string
  onClose: () => void
  onBorrowed: (item: InventoryItemDto) => void
  /** Called when someone else borrowed the item first, so the list can show the new status. */
  onConflict?: () => void
  borrowFn?: typeof borrowInventoryItem
  /** Current time; injectable for tests. */
  now?: Date
}

/**
 * Dialog to borrow an available item until an expected return date (INC-43, INC-44).
 * The date defaults to a week from today and cannot be in the past. Nothing is saved until the borrow succeeds.
 */
export default function BorrowItemModal({
  clubId,
  item,
  token,
  onClose,
  onBorrowed,
  onConflict,
  borrowFn = borrowInventoryItem,
  now = new Date(),
}: BorrowItemModalProps) {
  const { t } = useTranslation()
  const today = toDateOnly(now)
  // The item's longest loan (INC-92) sets the latest return date.
  const latest = addDays(now, item.maxLoanDays)
  const [returnDate, setReturnDate] = useState(() => addDays(now, Math.min(DEFAULT_LOAN_DAYS, item.maxLoanDays)))
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isSubmitting) return
    setError(null)

    if (!returnDate) {
      setError(t('inventory.borrow.errors.dateRequired'))
      return
    }
    // yyyy-MM-dd strings compare in date order.
    if (returnDate < today) {
      setError(t('inventory.borrow.errors.datePast'))
      return
    }
    if (returnDate > latest) {
      setError(t('inventory.borrow.errors.tooLong', { days: item.maxLoanDays }))
      return
    }

    setIsSubmitting(true)
    try {
      const borrowed = await borrowFn(clubId, item.id, returnDate, token)
      onBorrowed(borrowed)
    } catch (err) {
      if ((err as { status?: number }).status === 409) {
        setError(t('inventory.borrow.errors.alreadyBorrowed'))
        onConflict?.()
      } else {
        setError(err instanceof Error && err.message ? err.message : t('inventory.borrow.errors.generic'))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      data-testid="borrow-item-modal"
      labelledBy="borrow-item-heading"
      panelClassName="text-aurora-text sm:p-7"
      onClose={isSubmitting ? undefined : onClose}
    >
      <div className="border-b border-aurora-border/60 pb-4">
        <h3 id="borrow-item-heading" className="text-lg font-bold tracking-tight text-aurora-text">
          {t('inventory.borrow.title', { name: item.name })}
        </h3>
        <p className="mt-0.5 text-xs text-aurora-text-secondary">{t('inventory.borrow.subtitle')}</p>
      </div>

      {error && (
        <Alert tone="danger" data-testid="borrow-item-error" className="mt-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4" data-testid="borrow-item-form">
        <div>
          <label htmlFor="borrow-return-date-input" className="mb-1 block text-xs font-semibold text-aurora-text">
            {t('inventory.borrow.returnDate')} *
          </label>
          <input
            id="borrow-return-date-input"
            data-testid="borrow-return-date-input"
            type="date"
            required
            min={today}
            max={latest}
            aria-describedby="borrow-return-date-hint"
            value={returnDate}
            onChange={(e) => setReturnDate(e.target.value)}
            className={FIELD_CLASS}
          />
          <p id="borrow-return-date-hint" className="mt-1 text-xs text-aurora-text-muted">
            {t('inventory.borrow.maxHint', { days: item.maxLoanDays })}
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-aurora-border/60 pt-4">
          <Button variant="secondary" data-testid="borrow-item-cancel-btn" onClick={onClose} disabled={isSubmitting}>
            {t('inventory.borrow.cancel')}
          </Button>
          <Button type="submit" data-testid="borrow-item-submit-btn" loading={isSubmitting}>
            {isSubmitting ? t('inventory.borrow.submitting') : t('inventory.borrow.submit')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
