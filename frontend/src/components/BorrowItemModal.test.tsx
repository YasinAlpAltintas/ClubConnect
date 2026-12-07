import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import BorrowItemModal from './BorrowItemModal'
import { type borrowInventoryItem, type InventoryItemDto } from '../lib/api'

type Borrow = typeof borrowInventoryItem

// 7 Dec 2026, local time.
const now = new Date(2026, 11, 7, 10, 0)

const beamer: InventoryItemDto = {
  id: 'i1',
  clubId: 'club-a',
  name: 'Beamer',
  description: null,
  category: 'audio_video',
  location: null,
  canBeBorrowed: true,
  maxLoanDays: 14,
  status: 'available',
  createdAtUtc: '2026-11-01T10:00:00Z',
  currentLoan: null,
  lastReturn: null,
}

const borrowed: InventoryItemDto = {
  ...beamer,
  status: 'borrowed',
  currentLoan: { borrowerMemberId: 'me', borrowerDisplayName: 'Me', borrowedAtUtc: '2026-12-07T10:00:00Z', expectedReturnDate: '2026-12-14' },
}

function renderModal(borrowFn = vi.fn<Borrow>().mockResolvedValue(borrowed), item: InventoryItemDto = beamer) {
  const onBorrowed = vi.fn()
  const onConflict = vi.fn()
  const onClose = vi.fn()
  render(
    <BorrowItemModal
      clubId="club-a"
      item={item}
      token="tok"
      now={now}
      onClose={onClose}
      onBorrowed={onBorrowed}
      onConflict={onConflict}
      borrowFn={borrowFn}
    />,
  )
  return { borrowFn, onBorrowed, onConflict, onClose }
}

describe('BorrowItemModal (INC-43, INC-44)', () => {
  it('offers a return date a week from today that cannot be before today (TC-44-01)', () => {
    renderModal()

    const input = screen.getByTestId('borrow-return-date-input')
    expect(input).toHaveValue('2026-12-14')
    expect(input).toHaveAttribute('min', '2026-12-07')
    expect(screen.getByRole('heading')).toHaveTextContent('Borrow Beamer')
  })

  it('borrows the item until the chosen date (TC-43-02, TC-44-02)', async () => {
    const { borrowFn, onBorrowed } = renderModal()

    fireEvent.change(screen.getByTestId('borrow-return-date-input'), { target: { value: '2026-12-20' } })
    fireEvent.click(screen.getByTestId('borrow-item-submit-btn'))

    await waitFor(() => expect(onBorrowed).toHaveBeenCalledWith(borrowed))
    expect(borrowFn).toHaveBeenCalledWith('club-a', 'i1', '2026-12-20', 'tok')
  })

  it('allows today as return date', async () => {
    const { borrowFn } = renderModal()

    fireEvent.change(screen.getByTestId('borrow-return-date-input'), { target: { value: '2026-12-07' } })
    fireEvent.click(screen.getByTestId('borrow-item-submit-btn'))

    await waitFor(() => expect(borrowFn).toHaveBeenCalledWith('club-a', 'i1', '2026-12-07', 'tok'))
  })

  it('refuses a date in the past without borrowing (TC-44-02)', () => {
    const { borrowFn } = renderModal()

    fireEvent.change(screen.getByTestId('borrow-return-date-input'), { target: { value: '2026-12-06' } })
    fireEvent.click(screen.getByTestId('borrow-item-submit-btn'))

    expect(screen.getByTestId('borrow-item-error')).toHaveTextContent('The return date cannot be in the past.')
    expect(borrowFn).not.toHaveBeenCalled()
  })

  it('asks for a date when it is cleared', () => {
    const { borrowFn } = renderModal()

    fireEvent.change(screen.getByTestId('borrow-return-date-input'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('borrow-item-submit-btn'))

    expect(screen.getByTestId('borrow-item-error')).toHaveTextContent('Pick a return date.')
    expect(borrowFn).not.toHaveBeenCalled()
  })

  it('tells the member when someone else borrowed the item first, and refreshes the list (TC-43-03)', async () => {
    const conflict = Object.assign(new Error('This item is already borrowed.'), { status: 409 })
    const { onBorrowed, onConflict } = renderModal(vi.fn<Borrow>().mockRejectedValue(conflict))

    fireEvent.click(screen.getByTestId('borrow-item-submit-btn'))

    expect(await screen.findByTestId('borrow-item-error')).toHaveTextContent('Someone else just borrowed this item.')
    expect(onConflict).toHaveBeenCalledTimes(1)
    expect(onBorrowed).not.toHaveBeenCalled()
  })

  it('keeps the dialog open with the chosen date when borrowing fails', async () => {
    const { onBorrowed } = renderModal(vi.fn<Borrow>().mockRejectedValue(new Error('Server error')))

    fireEvent.change(screen.getByTestId('borrow-return-date-input'), { target: { value: '2026-12-20' } })
    fireEvent.click(screen.getByTestId('borrow-item-submit-btn'))

    expect(await screen.findByTestId('borrow-item-error')).toHaveTextContent('Server error')
    expect(screen.getByTestId('borrow-return-date-input')).toHaveValue('2026-12-20')
    expect(onBorrowed).not.toHaveBeenCalled()
  })

  it('limits the return date to the longest loan of the item (TC-92-03)', () => {
    const { borrowFn } = renderModal(undefined, { ...beamer, maxLoanDays: 7 })

    const input = screen.getByTestId('borrow-return-date-input')
    expect(input).toHaveAttribute('max', '2026-12-14')
    fireEvent.change(input, { target: { value: '2026-12-15' } })
    fireEvent.click(screen.getByTestId('borrow-item-submit-btn'))

    expect(screen.getByTestId('borrow-item-error')).toHaveTextContent('This item can be borrowed for at most 7 days.')
    expect(borrowFn).not.toHaveBeenCalled()
  })

  it('keeps the default return date within the longest loan', () => {
    renderModal(undefined, { ...beamer, maxLoanDays: 7 })

    expect(screen.getByTestId('borrow-return-date-input')).toHaveValue('2026-12-14')
  })
})
