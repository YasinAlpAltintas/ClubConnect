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
}: InventoryListProps) {
  const { t, i18n } = useTranslation()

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
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge
                size="sm"
                tone={item.status === 'available' ? 'success' : 'warning'}
                data-testid="inventory-item-status"
                data-status={item.status}
              >
                {t(`inventory.status.${item.status}`)}
              </Badge>
              {item.status === 'available' && onBorrow && (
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
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
