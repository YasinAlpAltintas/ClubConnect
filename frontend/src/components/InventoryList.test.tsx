import { render, screen, fireEvent, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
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
  status,
  createdAtUtc: '2026-11-01T10:00:00Z',
  currentLoan: status === 'borrowed' ? loan('someone-else', '2026-12-14') : null,
})

const items: InventoryItemDto[] = [
  item('i1', 'Beamer', 'borrowed', 'Epson, with HDMI cable'),
  item('i2', 'Keys', 'available'),
  item('i3', 'Walkie-talkie', 'available'),
]

describe('InventoryList (INC-41)', () => {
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
    expect(within(rows[0]).getByTestId('inventory-item-return-date')).toHaveTextContent(/Back by .*14.*2026/)
    expect(within(rows[0]).queryByTestId('inventory-item-yours')).not.toBeInTheDocument()
    expect(within(rows[1]).getByTestId('inventory-item-yours')).toHaveTextContent('You have this item.')
    expect(within(rows[1]).getByTestId('inventory-item-return-date')).toHaveTextContent(/Back by .*20.*2026/)
  })

  it('shows who borrowed an item, and no borrower on available items (TC-42-01, TC-42-02)', () => {
    render(<InventoryList items={items} currentMemberId="me" />)

    const rows = screen.getAllByTestId('inventory-item')
    expect(within(rows[0]).getByTestId('inventory-item-borrower')).toHaveTextContent('Borrowed by Sara Peeters.')
    expect(within(rows[1]).queryByTestId('inventory-item-borrower')).not.toBeInTheDocument()
    expect(within(rows[1]).queryByTestId('inventory-item-loan')).not.toBeInTheDocument()
  })

  it('says "You have this item" instead of my own name', () => {
    const mine = { ...item('i4', 'Drill', 'borrowed'), currentLoan: loan('me', '2026-12-20', 'Me Myself') }
    render(<InventoryList items={[mine]} currentMemberId="me" />)

    expect(screen.getByTestId('inventory-item-yours')).toBeInTheDocument()
    expect(screen.queryByTestId('inventory-item-borrower')).not.toBeInTheDocument()
  })
})
