import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '../i18n'
import AccessibilitySettings from './AccessibilitySettings'
import { initAppearance } from '../lib/appearance'

describe('AccessibilitySettings (INC-56)', () => {
  beforeEach(() => {
    localStorage.clear()
    initAppearance()
  })

  it('labels every control and works with the keyboard', async () => {
    const user = userEvent.setup()
    render(<AccessibilitySettings />)

    expect(screen.getByRole('radio', { name: /System/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Default/ })).toBeChecked()
    const contrast = screen.getByRole('switch', { name: 'High contrast' })
    expect(contrast).toHaveAttribute('aria-checked', 'false')

    // Arrow keys move through a radio group; Space toggles the switch.
    await user.click(screen.getByRole('radio', { name: /System/ }))
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: /^On/ })).toBeChecked()
    expect(document.documentElement).toHaveAttribute('data-motion', 'reduce')

    contrast.focus()
    await user.keyboard(' ')
    expect(contrast).toHaveAttribute('aria-checked', 'true')
    expect(document.documentElement).toHaveAttribute('data-contrast', 'high')
  })

  it('changes the text size', async () => {
    const user = userEvent.setup()
    render(<AccessibilitySettings />)
    await user.click(screen.getByRole('radio', { name: /Extra large/ }))
    expect(document.documentElement).toHaveAttribute('data-text-size', 'x-large')
  })
})
