import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import AppHeader from './AppHeader'

describe('AppHeader location (INC-64)', () => {
  it('shows the location as a breadcrumb; earlier steps are links, the last one is the current page', async () => {
    const user = userEvent.setup()
    const toLobby = vi.fn()
    render(
      <AppHeader
        location={[
          { label: 'My clubs', onClick: toLobby, testId: 'crumb-lobby' },
          { label: 'Robotics Lab', testId: 'crumb-club' },
          { label: 'Task Board', onClick: vi.fn(), testId: 'crumb-module' },
        ]}
        end={<button type="button">menu</button>}
      />,
    )

    const nav = screen.getByRole('navigation', { name: 'You are here' })
    expect(within(nav).getAllByRole('listitem').filter((li) => li.textContent !== '›').map((li) => li.textContent)).toEqual([
      'My clubs',
      'Robotics Lab',
      'Task Board',
    ])
    expect(screen.getByTestId('crumb-module')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('crumb-module').tagName).toBe('SPAN')

    await user.click(screen.getByRole('button', { name: 'My clubs' }))
    expect(toLobby).toHaveBeenCalledTimes(1)
  })

  it('hides all but the last two steps on narrow screens', () => {
    render(<AppHeader location={[{ label: 'My clubs', onClick: vi.fn() }, { label: 'Robotics' }, { label: 'Tasks' }]} />)

    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveClass('hidden')
    expect(items.find((li) => li.textContent === 'Robotics')).not.toHaveClass('hidden')
    expect(items.find((li) => li.textContent === 'Tasks')).not.toHaveClass('hidden')
  })

  it('falls back to the start slot when there is no location', () => {
    render(<AppHeader start={<span>public</span>} />)
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.getByText('public')).toBeInTheDocument()
  })
})
