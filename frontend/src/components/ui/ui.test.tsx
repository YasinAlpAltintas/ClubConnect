import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Alert, Badge, Button, Card, Modal, Spinner, cn } from '.'

describe('cn', () => {
  it('joins classes and skips falsy values', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b')
  })
})

describe('Button', () => {
  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button')
  })

  it('keeps an explicit submit type and passes through props', () => {
    render(
      <Button type="submit" data-testid="submit-btn" aria-label="Send form">
        Send
      </Button>,
    )
    const button = screen.getByTestId('submit-btn')
    expect(button).toHaveAttribute('type', 'submit')
    expect(button).toHaveAccessibleName('Send form')
  })

  it('calls onClick when clicked', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Go</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('is disabled and busy while loading', async () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Saving
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Saving' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('applies the variant and full width styles', () => {
    render(
      <Button variant="danger" fullWidth>
        Delete
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Delete' })
    expect(button.className).toContain('bg-aurora-danger')
    expect(button.className).toContain('w-full')
  })
})

describe('Card', () => {
  it('renders as the requested element with its children', () => {
    render(
      <Card as="section" aria-label="Club overview">
        Content
      </Card>,
    )
    const card = screen.getByRole('region', { name: 'Club overview' })
    expect(card.tagName).toBe('SECTION')
    expect(card).toHaveTextContent('Content')
  })
})

describe('Badge', () => {
  it('renders its label with the tone styles', () => {
    render(<Badge tone="success">Active</Badge>)
    expect(screen.getByText('Active').className).toContain('text-aurora-success-bright')
  })
})

describe('Spinner', () => {
  it('is hidden from assistive technology', () => {
    render(<Spinner data-testid="spinner" />)
    expect(screen.getByTestId('spinner')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Alert', () => {
  it('uses role="alert" for danger and role="status" otherwise', () => {
    const { rerender } = render(<Alert tone="danger">Failed</Alert>)
    expect(screen.getByRole('alert')).toHaveTextContent('Failed')
    rerender(<Alert tone="success">Saved</Alert>)
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
  })

  it('shows a dismiss button only when onDismiss is given', async () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<Alert tone="success">Saved</Alert>)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    rerender(
      <Alert tone="success" onDismiss={onDismiss}>
        Saved
      </Alert>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})

describe('Modal', () => {
  it('renders an accessible dialog named by its heading', () => {
    render(
      <Modal labelledBy="modal-title" data-testid="test-modal">
        <h2 id="modal-title">Remove member</h2>
      </Modal>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Remove member' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAttribute('data-testid', 'test-modal')
  })

  it('closes on Escape', () => {
    const onClose = vi.fn()
    render(
      <Modal onClose={onClose}>
        <p>Body</p>
      </Modal>,
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('moves focus into the panel but keeps an autoFocus field focused', () => {
    const { unmount } = render(
      <Modal>
        <p>Body</p>
      </Modal>,
    )
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    unmount()

    render(
      <Modal>
        <input aria-label="Name" autoFocus />
      </Modal>,
    )
    expect(screen.getByLabelText('Name')).toHaveFocus()
  })

  it('returns focus to the previously focused element when closed', () => {
    render(<button type="button">Open</button>)
    const opener = screen.getByRole('button', { name: 'Open' })
    opener.focus()

    const { unmount } = render(
      <Modal>
        <p>Body</p>
      </Modal>,
    )
    expect(opener).not.toHaveFocus()
    unmount()
    expect(opener).toHaveFocus()
  })

  it('closes on backdrop click only when enabled', () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <Modal onClose={onClose}>
        <p>Body</p>
      </Modal>,
    )
    fireEvent.mouseDown(screen.getByRole('dialog'))
    expect(onClose).not.toHaveBeenCalled()

    rerender(
      <Modal onClose={onClose} closeOnBackdropClick>
        <p>Body</p>
      </Modal>,
    )
    fireEvent.mouseDown(screen.getByText('Body'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.mouseDown(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
