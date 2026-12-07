import { render, screen, fireEvent, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import InventoryList from './InventoryList'
import { type InventoryItemDto } from '../lib/api'

const item = (id: string, name: string, status: InventoryItemDto['status'], description: string | null = null): InventoryItemDto => ({
  id,
  clubId: 'club-a',
  name,
  description,
  status,
  createdAtUtc: '2026-11-01T10:00:00Z',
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
})
