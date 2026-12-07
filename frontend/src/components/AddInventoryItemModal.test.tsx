import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import AddInventoryItemModal, { MAX_ITEM_NAME_LENGTH } from './AddInventoryItemModal'
import { type addInventoryItem, type InventoryItemDto } from '../lib/api'

type AddItem = typeof addInventoryItem

const savedItem: InventoryItemDto = {
  id: 'i1',
  clubId: 'club-a',
  name: 'Beamer',
  description: 'Epson',
  status: 'available',
  createdAtUtc: '2026-12-07T10:00:00Z',
  currentLoan: null,
  lastReturn: null,
}

function renderModal(addItemFn = vi.fn<AddItem>().mockResolvedValue(savedItem)) {
  const onAdded = vi.fn()
  const onClose = vi.fn()
  render(<AddInventoryItemModal clubId="club-a" token="tok" onClose={onClose} onAdded={onAdded} addItemFn={addItemFn} />)
  return { addItemFn, onAdded, onClose }
}

describe('AddInventoryItemModal (INC-32)', () => {
  it('saves a trimmed name and description and reports the saved item (TC-32-01)', async () => {
    const { addItemFn, onAdded } = renderModal()

    fireEvent.change(screen.getByTestId('add-item-name-input'), { target: { value: '  Beamer  ' } })
    fireEvent.change(screen.getByTestId('add-item-description-input'), { target: { value: ' Epson ' } })
    fireEvent.click(screen.getByTestId('add-item-submit-btn'))

    await waitFor(() => expect(onAdded).toHaveBeenCalledWith(savedItem))
    expect(addItemFn).toHaveBeenCalledWith('club-a', { name: 'Beamer', description: 'Epson' }, 'tok')
  })

  it('leaves out a blank description', async () => {
    const { addItemFn } = renderModal()

    fireEvent.change(screen.getByTestId('add-item-name-input'), { target: { value: 'Keys' } })
    fireEvent.click(screen.getByTestId('add-item-submit-btn'))

    await waitFor(() => expect(addItemFn).toHaveBeenCalledWith('club-a', { name: 'Keys', description: undefined }, 'tok'))
  })

  it('rejects a blank name with a clear message without saving (TC-32-02)', () => {
    const { addItemFn } = renderModal()

    fireEvent.change(screen.getByTestId('add-item-name-input'), { target: { value: '   ' } })
    fireEvent.click(screen.getByTestId('add-item-submit-btn'))

    expect(screen.getByTestId('add-item-error')).toHaveTextContent('Item name is required.')
    expect(addItemFn).not.toHaveBeenCalled()
  })

  it('limits the name length', () => {
    renderModal()

    expect(screen.getByTestId('add-item-name-input')).toHaveAttribute('maxLength', String(MAX_ITEM_NAME_LENGTH))
  })

  it('keeps the dialog open with the typed values when saving fails (TC-32-04)', async () => {
    const { onAdded } = renderModal(vi.fn<AddItem>().mockRejectedValue(new Error('Only Club Admins can add inventory items.')))

    fireEvent.change(screen.getByTestId('add-item-name-input'), { target: { value: 'Drill' } })
    fireEvent.click(screen.getByTestId('add-item-submit-btn'))

    expect(await screen.findByTestId('add-item-error')).toHaveTextContent('Only Club Admins can add inventory items.')
    expect(screen.getByTestId('add-item-name-input')).toHaveValue('Drill')
    expect(onAdded).not.toHaveBeenCalled()
  })

  it('sends only once when submit is clicked twice while saving', async () => {
    let resolveSave: (item: InventoryItemDto) => void = () => {}
    const addItemFn = vi.fn<AddItem>().mockReturnValue(new Promise((resolve) => (resolveSave = resolve)))
    const { onAdded } = renderModal(addItemFn)

    fireEvent.change(screen.getByTestId('add-item-name-input'), { target: { value: 'Beamer' } })
    fireEvent.submit(screen.getByTestId('add-item-form'))
    fireEvent.submit(screen.getByTestId('add-item-form'))
    resolveSave(savedItem)

    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1))
    expect(addItemFn).toHaveBeenCalledTimes(1)
  })

  it('closes with cancel', () => {
    const { onClose } = renderModal()

    fireEvent.click(screen.getByTestId('add-item-cancel-btn'))

    expect(onClose).toHaveBeenCalled()
  })
})
