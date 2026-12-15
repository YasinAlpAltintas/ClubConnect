import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import InventoryList from './InventoryList'
import { type InventoryItemDto } from '../lib/api'

const loan = (borrowerMemberId: string, expectedReturnDate: string, borrowerDisplayName: string | null = 'Sara Peeters') => ({
  borrowerMemberId,
  borrowerDisplayName,
  borrowedAtUtc: '2026-12-07T10:00:00Z',
  expectedReturnDate,
})

const item = (id: string, name: string, status: InventoryItemDto['status'], description: string | null = null): InventoryItemDto => ({
  id,
  clubId: 'club-a',
  name,
  description,
  category: 'tools',
  location: null,
  canBeBorrowed: true,
  maxLoanDays: 14,
  status,
  createdAtUtc: '2026-11-01T10:00:00Z',
  currentLoan: status === 'borrowed' ? loan('someone-else', '2026-12-14') : null,
  lastReturn: null,
})

const items: InventoryItemDto[] = [
  item('i1', 'Beamer', 'borrowed', 'Epson, with HDMI cable'),
  item('i2', 'Keys', 'available'),
  item('i3', 'Walkie-talkie', 'available'),
]

describe('InventoryList (INC-41)', () => {
  // The loans in these tests are due in December 2026: run them on a fixed day before that,
  // so "Borrowed" does not turn into "Overdue" as time goes by.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 1, 12))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows a loan past its return date as Overdue (redesign)', () => {
    vi.setSystemTime(new Date(2026, 11, 15, 12))
    render(<InventoryList items={items} />)

    const status = within(screen.getAllByTestId('inventory-item')[0]).getByTestId('inventory-item-status')
    expect(status).toHaveTextContent('Overdue')
    expect(status).toHaveAttribute('data-status', 'borrowed')
    expect(status).toHaveAttribute('data-overdue', 'true')
  })

  it('shows each item with its name and status, in the order of the API (TC-41-01, TC-41-02)', () => {
    render(<InventoryList items={items} />)

    const rows = screen.getAllByTestId('inventory-item')
    expect(rows.map((row) => within(row).getByTestId('inventory-item-name').textContent)).toEqual(['Beamer', 'Keys', 'Walkie-talkie'])
    expect(rows.map((row) => within(row).getByTestId('inventory-item-status').textContent)).toEqual(['Borrowed', 'Available', 'Available'])
    expect(within(rows[0]).getByTestId('inventory-item-description')).toHaveTextContent('Epson, with HDMI cable')
    expect(within(rows[1]).queryByTestId('inventory-item-description')).not.toBeInTheDocument()
  })

  it('shows how many items are available', () => {
    render(<InventoryList items={items} />)

    expect(screen.getByTestId('inventory-available-count')).toHaveTextContent('2 of 3 available')
  })

  it('shows a helpful message when the club has no items (TC-41-04)', () => {
    render(<InventoryList items={[]} />)

    expect(screen.getByTestId('inventory-empty')).toHaveTextContent('No items yet')
    expect(screen.queryByTestId('inventory-list')).not.toBeInTheDocument()
  })

  it('shows a loading state', () => {
    render(<InventoryList items={[]} isLoading />)

    expect(screen.getByTestId('inventory-loading')).toBeInTheDocument()
  })

  it('shows an error with retry', () => {
    const onRetry = vi.fn()
    render(<InventoryList items={[]} isError onRetry={onRetry} />)

    expect(screen.getByTestId('inventory-error')).toHaveTextContent('could not be loaded')
    fireEvent.click(screen.getByTestId('inventory-retry'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows a Borrow button only on available items and passes the item on (TC-43-01)', () => {
    const onBorrow = vi.fn()
    render(<InventoryList items={items} onBorrow={onBorrow} currentMemberId="me" />)

    const rows = screen.getAllByTestId('inventory-item')
    expect(within(rows[0]).queryByTestId('inventory-borrow-btn')).not.toBeInTheDocument()
    expect(within(rows[1]).getByTestId('inventory-borrow-btn')).toHaveAccessibleName('Borrow Keys')
    fireEvent.click(within(rows[1]).getByTestId('inventory-borrow-btn'))
    expect(onBorrow).toHaveBeenCalledWith(items[1])
  })

  it('shows no Borrow buttons without a borrow handler', () => {
    render(<InventoryList items={items} />)

    expect(screen.queryByTestId('inventory-borrow-btn')).not.toBeInTheDocument()
  })

  it('shows the return date of a borrowed item, and marks items I borrowed (TC-44-03)', () => {
    const mine = { ...item('i4', 'Drill', 'borrowed'), currentLoan: loan('me', '2026-12-20') }
    render(<InventoryList items={[items[0], mine]} currentMemberId="me" />)

    const rows = screen.getAllByTestId('inventory-item')
    expect(within(rows[0]).getByTestId('inventory-item-return-date')).toHaveTextContent(/14.*2026/)
    expect(within(rows[0]).queryByTestId('inventory-item-yours')).not.toBeInTheDocument()
    expect(within(rows[1]).getByTestId('inventory-item-yours')).toHaveTextContent(/^You$/)
    expect(within(rows[1]).getByTestId('inventory-item-return-date')).toHaveTextContent(/20.*2026/)
  })

  it('shows who borrowed an item, and no borrower on available items (TC-42-01, TC-42-02)', () => {
    render(<InventoryList items={items} currentMemberId="me" />)

    const rows = screen.getAllByTestId('inventory-item')
    expect(within(rows[0]).getByTestId('inventory-item-borrower')).toHaveTextContent(/^Sara Peeters$/)
    expect(within(rows[1]).queryByTestId('inventory-item-borrower')).not.toBeInTheDocument()
    expect(within(rows[1]).queryByTestId('inventory-item-loan')).not.toBeInTheDocument()
  })

  it('says "You have this item" instead of my own name', () => {
    const mine = { ...item('i4', 'Drill', 'borrowed'), currentLoan: loan('me', '2026-12-20', 'Me Myself') }
    render(<InventoryList items={[mine]} currentMemberId="me" />)

    expect(screen.getByTestId('inventory-item-yours')).toBeInTheDocument()
    expect(screen.queryByTestId('inventory-item-borrower')).not.toBeInTheDocument()
  })

  describe('returning (INC-34)', () => {
    const mine = { ...item('i4', 'Drill', 'borrowed'), currentLoan: loan('me', '2026-12-20') }

    it('shows Return on items I borrowed, not on items someone else borrowed (TC-34-01)', () => {
      render(<InventoryList items={[items[0], mine]} currentMemberId="me" onReturn={vi.fn()} />)

      const rows = screen.getAllByTestId('inventory-item')
      expect(within(rows[0]).queryByTestId('inventory-return-btn')).not.toBeInTheDocument()
      expect(within(rows[1]).getByTestId('inventory-return-btn')).toHaveAccessibleName('Return Drill')
    })

    it('lets a Club Admin return every borrowed item, but no available ones (TC-34-03)', () => {
      render(<InventoryList items={[...items, mine]} currentMemberId="admin" canReturnAll onReturn={vi.fn()} />)

      expect(screen.getAllByTestId('inventory-return-btn')).toHaveLength(2)
    })

    it('calls onReturn with the item', async () => {
      const onReturn = vi.fn().mockResolvedValue(undefined)
      render(<InventoryList items={[mine]} currentMemberId="me" onReturn={onReturn} />)

      fireEvent.click(screen.getByTestId('inventory-return-btn'))

      await waitFor(() => expect(onReturn).toHaveBeenCalledWith(mine))
      expect(screen.queryByTestId('inventory-return-error')).not.toBeInTheDocument()
    })

    it('shows the error on the item when returning fails (TC-34-04)', async () => {
      const onReturn = vi.fn().mockRejectedValue(new Error('This item was already returned.'))
      render(<InventoryList items={[mine]} currentMemberId="me" onReturn={onReturn} />)

      fireEvent.click(screen.getByTestId('inventory-return-btn'))

      expect(await screen.findByTestId('inventory-return-error')).toHaveTextContent('This item was already returned.')
    })

    it('shows who returned an available item, and who it was for when an admin returned it (TC-34-02)', () => {
      const returnedByBorrower = {
        ...item('i5', 'Keys', 'available'),
        lastReturn: { borrowerMemberId: 'b', borrowerDisplayName: 'Sara', returnedByMemberId: 'b', returnedByDisplayName: 'Sara', returnedAtUtc: '2026-12-07T11:00:00Z' },
      }
      const returnedByAdmin = {
        ...item('i6', 'Ladder', 'available'),
        lastReturn: { borrowerMemberId: 'b', borrowerDisplayName: 'Sara', returnedByMemberId: 'a', returnedByDisplayName: 'Alex', returnedAtUtc: '2026-12-07T11:00:00Z' },
      }
      render(<InventoryList items={[returnedByBorrower, returnedByAdmin, items[1]]} />)

      const rows = screen.getAllByTestId('inventory-item')
      expect(within(rows[0]).getByTestId('inventory-item-last-return')).toHaveTextContent('Last returned by Sara.')
      expect(within(rows[1]).getByTestId('inventory-item-last-return')).toHaveTextContent('Returned by Alex for Sara.')
      expect(within(rows[2]).queryByTestId('inventory-item-last-return')).not.toBeInTheDocument()
    })
  })

  describe('loan rules (INC-92)', () => {
    it('shows category, place and longest loan', () => {
      render(<InventoryList items={[{ ...items[1], category: 'keys', location: 'the office', maxLoanDays: 7 }]} />)

      expect(screen.getByTestId('inventory-item-details')).toHaveTextContent('Keys, kept in the office, up to 1 week')
    })

    it('shows "Stays at the club" and no Borrow button for items that cannot be borrowed (TC-92-02)', () => {
      render(<InventoryList items={[{ ...items[1], canBeBorrowed: false }]} onBorrow={vi.fn()} />)

      expect(screen.getByTestId('inventory-item-stays')).toHaveTextContent('Stays at the club')
      expect(screen.queryByTestId('inventory-item-status')).not.toBeInTheDocument()
      expect(screen.queryByTestId('inventory-borrow-btn')).not.toBeInTheDocument()
      expect(screen.getByTestId('inventory-item-details')).not.toHaveTextContent('up to')
    })
  })
})
