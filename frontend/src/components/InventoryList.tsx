import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type InventoryItemDto } from '../lib/api'
import { formatDateOnly, toDateOnly } from '../lib/dateOnly'
import { Badge, Button, Card, Spinner, cn } from './ui'
import { initialsOf } from './UserMenu'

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
  // Redesign: All / Available / Borrowed.
  const [filter, setFilter] = useState<'all' | 'available' | 'borrowed'>('all')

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
  const today = toDateOnly(new Date())
  const shown = items.filter((item) => filter === 'all' || item.status === filter)
  const th = 'px-4 py-3 text-left text-xs font-semibold text-aurora-text-secondary'

  return (
    <section aria-labelledby="inventory-list-title" data-testid="inventory-list">
      <h2 id="inventory-list-title" className="sr-only">
        {t('inventory.listTitle')}
      </h2>
      {/* Redesign: a filter on the left and the availability on the right, then the table. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={t('inventory.filter.label')} className="inline-flex rounded-lg border border-aurora-border bg-aurora-elevated p-0.5">
          {(['all', 'available', 'borrowed'] as const).map((option) => (
            <button
              key={option}
              type="button"
              data-testid={`inventory-filter-${option}`}
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
              className={cn(
                'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-aurora-primary',
                filter === option ? 'bg-aurora-surface text-aurora-text shadow-aurora-1' : 'text-aurora-text-secondary hover:text-aurora-text',
              )}
            >
              {t(`inventory.filter.${option}`)}
            </button>
          ))}
        </div>
        <Badge size="sm" data-testid="inventory-available-count">
          {t('inventory.availableCount', { available: availableCount, total: items.length })}
        </Badge>
      </div>

      <Card padding="none" className="overflow-x-auto">
        {shown.length === 0 ? (
          <p data-testid="inventory-filter-empty" className="px-6 py-10 text-center text-sm text-aurora-text-secondary">
            {t('inventory.filter.none')}
          </p>
        ) : (
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr className="border-b border-aurora-border">
                <th scope="col" className={th}>{t('inventory.columns.item')}</th>
                <th scope="col" className={th}>{t('inventory.columns.status')}</th>
                <th scope="col" className={th}>{t('inventory.columns.borrowedBy')}</th>
                <th scope="col" className={th}>{t('inventory.columns.backBy')}</th>
                <th scope="col" className={th}><span className="sr-only">{t('inventory.columns.actions')}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-aurora-border">
              {shown.map((item) => {
                const loan = item.currentLoan
                const isMine = loan?.borrowerMemberId === currentMemberId
                const overdue = Boolean(loan && loan.expectedReturnDate < today)
                return (
                  <tr key={item.id} data-testid="inventory-item" className="align-middle">
                    <td className="px-4 py-3">
                      <p data-testid="inventory-item-name" className="text-[15px] font-semibold text-aurora-text break-words">
                        {item.name}
                      </p>
                      <p data-testid="inventory-item-details" className="mt-0.5 text-xs text-aurora-text-secondary">
                        {[
                          t(`inventory.categories.${item.category}`),
                          item.location ? t('inventory.keptIn', { place: item.location }) : null,
                          item.canBeBorrowed ? t('inventory.upTo', { length: t(`inventory.loanLength.${item.maxLoanDays}`, { defaultValue: t('inventory.days', { count: item.maxLoanDays }) }) }) : null,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      {item.description && (
                        <p data-testid="inventory-item-description" className="mt-0.5 line-clamp-2 max-w-md text-xs break-words text-aurora-text-secondary">
                          {item.description}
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
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.canBeBorrowed ? (
                        <Badge
                          size="sm"
                          tone={item.status === 'available' ? 'success' : overdue ? 'danger' : 'warning'}
                          data-testid="inventory-item-status"
                          data-status={item.status}
                          data-overdue={overdue ? 'true' : undefined}
                        >
                          {overdue ? t('inventory.status.overdue') : t(`inventory.status.${item.status}`)}
                        </Badge>
                      ) : (
                        <Badge size="sm" tone="muted" data-testid="inventory-item-stays">
                          {t('inventory.staysAtClub')}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {loan ? (
                        <span data-testid="inventory-item-loan" className="flex items-center gap-2.5 text-sm font-medium text-aurora-text">
                          <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-aurora-primary text-[10px] font-bold text-aurora-on-accent">
                            {initialsOf(isMine ? undefined : loan.borrowerDisplayName, isMine ? t('inventory.you') : loan.borrowerDisplayName ?? '?')}
                          </span>
                          {isMine ? (
                            <span data-testid="inventory-item-yours">{t('inventory.you')}</span>
                          ) : (
                            <span data-testid="inventory-item-borrower">{loan.borrowerDisplayName}</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-sm text-aurora-text-muted">{item.canBeBorrowed ? t('inventory.nobody') : ''}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {loan && (
                        <span
                          data-testid="inventory-item-return-date"
                          className={cn('text-sm tabular-nums', overdue ? 'font-semibold text-aurora-danger-bright' : 'text-aurora-text-secondary')}
                        >
                          {formatDateOnly(loan.expectedReturnDate, i18n.language)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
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
                      {loan && onReturn && (isMine || canReturnAll) && (
                        <Button
                          size="sm"
                          variant={isMine ? 'primary' : 'secondary'}
                          data-testid="inventory-return-btn"
                          aria-label={t('inventory.return.buttonLabel', { name: item.name })}
                          loading={returningId === item.id}
                          disabled={returningId !== null && returningId !== item.id}
                          onClick={() => void handleReturn(item)}
                        >
                          {isMine ? t('inventory.return.button') : t('inventory.return.markReturned')}
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
    </section>
  )
}
