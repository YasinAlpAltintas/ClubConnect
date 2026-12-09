import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { initAppearance } from '../lib/appearance'
import { initTheme, THEME_STORAGE_KEY } from '../lib/useTheme'
import AppearanceSettings from './AppearanceSettings'

describe('AppearanceSettings (INC-55)', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(THEME_STORAGE_KEY, 'aurora-dark')
    initTheme()
    initAppearance()
  })

  it('shows a preview card per theme choice and marks the selected one', async () => {
    const user = userEvent.setup()
    render(<AppearanceSettings />)

    for (const id of ['system', 'aurora-dark', 'aurora-light', 'midnight', 'sunset', 'forest']) {
      expect(screen.getByTestId(`settings-theme-${id}`)).toBeInTheDocument()
    }
    // Each card holds a mock-up in its own theme.
    expect(screen.getByTestId('settings-theme-midnight').querySelector('[data-theme="midnight"]')).not.toBeNull()
    expect(screen.getByTestId('settings-theme-aurora-dark')).toHaveAttribute('data-selected', 'true')

    await user.click(screen.getByRole('radio', { name: 'Midnight' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'midnight')
    expect(screen.getByTestId('settings-theme-midnight')).toHaveAttribute('data-selected', 'true')
    expect(screen.getByTestId('settings-theme-aurora-dark')).toHaveAttribute('data-selected', 'false')
  })

  it('picks an accent colour that also shows in the previews, or keeps the theme default', async () => {
    const user = userEvent.setup()
    render(<AppearanceSettings />)

    expect(screen.getByRole('radio', { name: 'Theme default' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Green' }))
    expect(document.documentElement).toHaveAttribute('data-accent', 'green')
    expect(screen.getByTestId('settings-theme-sunset').querySelector('[data-accent="green"]')).not.toBeNull()

    await user.click(screen.getByRole('radio', { name: 'Theme default' }))
    expect(document.documentElement).not.toHaveAttribute('data-accent')
  })

  it('switches between Comfortable and Compact', async () => {
    const user = userEvent.setup()
    render(<AppearanceSettings />)

    expect(screen.getByRole('radio', { name: /Comfortable/ })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: /Compact/ }))
    expect(document.documentElement).toHaveAttribute('data-density', 'compact')
  })
})
