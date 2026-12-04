import { render, screen, within, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import LandingPage from './LandingPage'

function setup() {
  const onGetStarted = vi.fn()
  const onLogin = vi.fn()
  render(<LandingPage onGetStarted={onGetStarted} onLogin={onLogin} />)
  return { onGetStarted, onLogin }
}

describe('LandingPage (INC-49)', () => {
  it('shows the headline, one sentence and the two actions in the hero (TC-49-02)', () => {
    const { onGetStarted, onLogin } = setup()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Run your club in one place.')
    expect(screen.getByText('Events, tasks and members of your club, shared with everyone who helps.')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('landing-get-started'))
    expect(onGetStarted).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('landing-login'))
    expect(onLogin).toHaveBeenCalledTimes(1)
  })

  it('has exactly one "Log in" button, plus a "Log in" link in the header', () => {
    setup()

    expect(screen.getAllByRole('button', { name: 'Log in' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '#login')
  })

  it('shows the real task board, calendar and members list as non-interactive previews (TC-49-03)', () => {
    setup()

    for (const key of ['tasks', 'calendar', 'members']) {
      const preview = screen.getByTestId(`landing-preview-${key}`)
      expect(preview.querySelector('[inert]')).not.toBeNull()
    }
    expect(within(screen.getByTestId('landing-preview-tasks')).getByTestId('kanban-board')).toBeInTheDocument()
    expect(within(screen.getByTestId('landing-preview-tasks')).queryByTestId('new-task-btn')).not.toBeInTheDocument()
  })

  it('explains how it works in three steps and ends with a call to action and the footer (TC-49-03, TC-49-04)', () => {
    const { onGetStarted } = setup()

    expect(within(screen.getByTestId('landing-steps')).getAllByRole('listitem')).toHaveLength(3)

    fireEvent.click(screen.getByTestId('landing-cta-get-started'))
    expect(onGetStarted).toHaveBeenCalledTimes(1)

    expect(screen.getByTestId('landing-footer')).toHaveTextContent(`© ${new Date().getFullYear()} ClubConnect`)
  })

  it('does not show invented numbers, quotes or customer logos', () => {
    setup()

    expect(screen.queryByRole('blockquote')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\d+\s*(clubs|users|members)\b/i)
  })
})
