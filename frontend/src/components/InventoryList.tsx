import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type InventoryItemDto } from '../lib/api'
import { formatDateOnly } from '../lib/dateOnly'
import { Badge, Button, Card, Spinner } from './ui'

export interface InventoryListProps {
  items: InventoryItemDto[]
  isLoading?: boolean
  isError?: boolean
  onRetry?: () => void
  /** The signed-in member, to mark items they borrowed. */
  currentMemberId?: string
  /** Opens the borrow dialog for an available item (INC-43); without it no Borrow buttons show. */
  onBorrow?: (item: InventoryItemDto) => void
  /** Returns a borrowed item (INC-34); rejects with a message when it fails. Without it no Return buttons show. */
  onReturn?: (item: InventoryItemDto) => Promise<void>
  /** Club Admins can return every borrowed item, on behalf of the borrower (INC-34). */
  canReturnAll?: boolean
}

/**
 * The inventory of a club with each item's status (INC-41): Available or Borrowed.
 * Items come sorted by name from the API.
 */
export default function InventoryList({
  items,
  isLoading = false,
  isError = false,
  onRetry,
  currentMemberId,
  onBorrow,
  onReturn,
  canReturnAll = false,
}: InventoryListProps) {
  const { t, i18n } = useTranslation()
  const [returningId, setReturningId] = useState<string | null>(null)
  const [returnErrors, setReturnErrors] = useState<Record<string, string>>({})

  async function handleReturn(item: InventoryItemDto) {
    if (!onReturn || returningId) return
    setReturningId(item.id)
    setReturnErrors((errors) => {
      const next = { ...errors }
      delete next[item.id]
      return next
    })
    try {
      await onReturn(item)
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : t('inventory.return.error')
      setReturnErrors((errors) => ({ ...errors, [item.id]: message }))
    } finally {
      setReturningId(null)
    }
  }

  if (isLoading) {
    return (
      <div data-testid="inventory-loading" role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-3 py-20">
        <Spinner size="lg" />
        <span className="text-xs text-aurora-text-secondary">{t('inventory.loading')}</span>
      </div>
    )
  }

  if (isError) {
    return (
      <Card data-testid="inventory-error" role="alert" padding="none" className="py-12 text-center">
        <p className="text-sm font-medium text-aurora-danger-bright">{t('inventory.error')}</p>
        {onRetry && (
          <Button data-testid="inventory-retry" onClick={onRetry} className="mt-4">
            {t('inventory.retry')}
          </Button>
        )}
      </Card>
    )
  }

  if (items.length === 0) {
    return (
      <Card data-testid="inventory-empty" padding="none" className="px-6 py-10 text-center">
        <p className="text-sm font-semibold text-aurora-text">{t('inventory.emptyTitle')}</p>
        <p className="mt-1 text-xs text-aurora-text-secondary">{t('inventory.emptyText')}</p>
      </Card>
    )
  }

  const availableCount = items.filter((item) => item.status === 'available').length

  return (
    <Card as="section" padding="none" aria-labelledby="inventory-list-title" data-testid="inventory-list">
      <header className="flex items-center justify-between gap-3 border-b border-aurora-border px-5 py-3">
        <h2 id="inventory-list-title" className="text-sm font-bold text-aurora-text">
          {t('inventory.listTitle')}
        </h2>
        <Badge size="sm" data-testid="inventory-available-count">
          {t('inventory.availableCount', { available: availableCount, total: items.length })}
        </Badge>
      </header>
      <ul className="divide-y divide-aurora-border">
        {items.map((item) => (
          <li key={item.id} data-testid="inventory-item" className="flex items-center justify-between gap-4 px-5 py-3">
            <div className="min-w-0">
              <p data-testid="inventory-item-name" className="truncate text-sm font-semibold text-aurora-text">
                {item.name}
              </p>
              <p data-testid="inventory-item-details" className="mt-0.5 text-xs text-aurora-text-muted">
                {[
                  t(`inventory.categories.${item.category}`),
                  item.location ? t('inventory.keptIn', { place: item.location }) : null,
                  item.canBeBorrowed ? t('inventory.upTo', { length: t(`inventory.loanLength.${item.maxLoanDays}`, { defaultValue: t('inventory.days', { count: item.maxLoanDays }) }) }) : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              {item.description && (
                <p data-testid="inventory-item-description" className="mt-0.5 line-clamp-2 text-xs break-words text-aurora-text-secondary">
                  {item.description}
                </p>
              )}
              {item.currentLoan && (
                <p data-testid="inventory-item-loan" className="mt-1 text-xs text-aurora-text-secondary">
                  {item.currentLoan.borrowerMemberId === currentMemberId ? (
                    <span data-testid="inventory-item-yours" className="font-semibold text-aurora-text">
                      {t('inventory.borrowedByYou')}{' '}
                    </span>
                  ) : (
                    item.currentLoan.borrowerDisplayName && (
                      <span data-testid="inventory-item-borrower" className="font-semibold text-aurora-text">
                        {t('inventory.borrowedBy', { name: item.currentLoan.borrowerDisplayName })}{' '}
                      </span>
                    )
                  )}
                  <span data-testid="inventory-item-return-date">
                    {t('inventory.backBy', { date: formatDateOnly(item.currentLoan.expectedReturnDate, i18n.language) })}
                  </span>
                </p>
              )}
              {item.status === 'available' && item.lastReturn && (
                <p data-testid="inventory-item-last-return" className="mt-1 text-xs text-aurora-text-muted">
                  {item.lastReturn.returnedByMemberId && item.lastReturn.returnedByMemberId !== item.lastReturn.borrowerMemberId
                    ? t('inventory.return.returnedFor', {
                        returner: item.lastReturn.returnedByDisplayName,
                        borrower: item.lastReturn.borrowerDisplayName,
                      })
                    : t('inventory.return.returnedBy', { name: item.lastReturn.borrowerDisplayName })}
                </p>
              )}
              {returnErrors[item.id] && (
                <p data-testid="inventory-return-error" role="alert" className="mt-1 text-xs font-medium text-aurora-danger-bright">
                  {returnErrors[item.id]}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {item.canBeBorrowed ? (
                <Badge
                  size="sm"
                  tone={item.status === 'available' ? 'success' : 'warning'}
                  data-testid="inventory-item-status"
                  data-status={item.status}
                >
                  {t(`inventory.status.${item.status}`)}
                </Badge>
              ) : (
                <Badge size="sm" tone="muted" data-testid="inventory-item-stays">
                  {t('inventory.staysAtClub')}
                </Badge>
              )}
              {item.status === 'available' && item.canBeBorrowed && onBorrow && (
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="inventory-borrow-btn"
                  aria-label={t('inventory.borrow.buttonLabel', { name: item.name })}
                  onClick={() => onBorrow(item)}
                >
                  {t('inventory.borrow.button')}
                </Button>
              )}
              {item.currentLoan && onReturn && (item.currentLoan.borrowerMemberId === currentMemberId || canReturnAll) && (
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="inventory-return-btn"
                  aria-label={t('inventory.return.buttonLabel', { name: item.name })}
                  loading={returningId === item.id}
                  disabled={returningId !== null && returningId !== item.id}
                  onClick={() => void handleReturn(item)}
                >
                  {t('inventory.return.button')}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
