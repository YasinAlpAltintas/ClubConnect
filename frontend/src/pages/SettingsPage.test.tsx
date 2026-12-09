import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { initTheme, THEME_STORAGE_KEY } from '../lib/useTheme'
import SettingsPage from './SettingsPage'

const member = { memberId: 'm-1', email: 'ada@example.com', displayName: 'Ada Lovelace', token: 't' }

function renderSettings() {
  const onBack = vi.fn()
  const onLogout = vi.fn()
  render(<SettingsPage member={member} onBack={onBack} onLogout={onLogout} />)
  return { onBack, onLogout }
}

describe('SettingsPage (INC-54)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
    localStorage.clear()
  })

  it('shows the four sections, each with a heading and a link in the section list', () => {
    renderSettings()
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    const names = ['Appearance', 'Motion & accessibility', 'Language', 'Profile & account']
    for (const name of names) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
    const nav = screen.getByRole('navigation', { name: 'Settings sections' })
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(names)
    expect(document.title).toBe('Settings – ClubConnect')
  })

  it('changes the theme from the Appearance section', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'aurora-dark')
    initTheme()
    const user = userEvent.setup()
    renderSettings()

    expect(screen.getByRole('radio', { name: 'Aurora Dark' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Forest' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'forest')
    expect(screen.getByRole('radio', { name: 'Forest' })).toBeChecked()
  })

  it('changes the language from the Language section', async () => {
    const user = userEvent.setup()
    renderSettings()

    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Nederlands' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Instellingen' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Beweging & toegankelijkheid' })).toBeInTheDocument()
  })

  it('shows the name and e-mail address, and Back calls onBack', async () => {
    const user = userEvent.setup()
    const { onBack } = renderSettings()

    expect(screen.getByTestId('settings-account-name')).toHaveTextContent('Ada Lovelace')
    expect(screen.getByTestId('settings-account-email')).toHaveTextContent('ada@example.com')
    await user.click(screen.getByTestId('settings-back'))
    expect(onBack).toHaveBeenCalledTimes(1)
  })
})
