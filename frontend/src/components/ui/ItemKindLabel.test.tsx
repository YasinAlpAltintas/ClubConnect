import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import i18n from '../../i18n'
import ItemKindLabel, { itemKindEdge } from './ItemKindLabel'

describe('ItemKindLabel (INC-88)', () => {
  it.each([
    ['event', 'Event', 'text-aurora-event'],
    ['task', 'Task', 'text-aurora-task'],
    ['request', 'Request', 'text-aurora-people'],
  ] as const)('labels a %s with its name, icon and colour', (kind, text, colour) => {
    render(<ItemKindLabel kind={kind} club="Leuven Robotics Lab" />)
    const label = screen.getByTestId('item-kind-label')
    expect(label).toHaveAttribute('data-kind', kind)
    const name = screen.getByText(text)
    expect(name).toHaveClass(colour)
    expect(name.querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('item-kind-club')).toHaveTextContent('Leuven Robotics Lab')
  })

  it('shows the repeat rule with a repeat icon only for recurring items', () => {
    const { rerender } = render(<ItemKindLabel kind="event" />)
    expect(screen.queryByTestId('item-kind-repeat')).toBeNull()
    expect(screen.queryByTestId('item-kind-club')).toBeNull()

    rerender(<ItemKindLabel kind="event" repeat="every Monday" />)
    const repeat = screen.getByTestId('item-kind-repeat')
    expect(repeat).toHaveTextContent('Repeats every Monday')
    expect(repeat.querySelector('svg')).not.toBeNull()
  })

  it('gives each kind its own coloured top edge', () => {
    expect(itemKindEdge('event')).toContain('border-t-aurora-event')
    expect(itemKindEdge('task')).toContain('border-t-aurora-task')
    expect(itemKindEdge('request')).toContain('border-t-aurora-people')
  })

  it('is translated into Dutch', async () => {
    await i18n.changeLanguage('nl-BE')
    try {
      render(<ItemKindLabel kind="event" />)
      expect(screen.getByText('Evenement')).toBeInTheDocument()
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})
