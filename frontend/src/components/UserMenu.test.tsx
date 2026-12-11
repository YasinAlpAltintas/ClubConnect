import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import UserMenu, { initialsOf } from './UserMenu'

describe('UserMenu (INC-64)', () => {
  it('builds initials from the name, or the email when there is no name', () => {
    expect(initialsOf('Alex Janssens', 'a@x.be')).toBe('AJ')
    expect(initialsOf('Sara', 's@x.be')).toBe('SA')
    expect(initialsOf('  ', 'tom@x.be')).toBe('T')
    expect(initialsOf(null, 'lena@x.be')).toBe('L')
  })

  it('opens with the name, email, theme, language and log out, and closes with Escape', async () => {
    const user = userEvent.setup()
    render(<UserMenu displayName="Alex Janssens" email="alex@example.com" onLogout={vi.fn()} />)

    const button = screen.getByTestId('user-menu-btn')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveTextContent('AJ')
    expect(screen.queryByRole('menu')).toBeNull()

    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByTestId('user-menu-name')).toHaveTextContent('Alex Janssens')
    expect(screen.getByText('alex@example.com')).toBeInTheDocument()
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      expect.stringContaining('Theme'),
      'Settings',
      'Install the app',
      expect.stringContaining('Language'),
      'Log out',
    ])

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(button).toHaveFocus()
  })

  it('picks one of the themes from the menu, then logs out (INC-51)', async () => {
    const user = userEvent.setup()
    const onLogout = vi.fn()
    render(<UserMenu email="tom@example.com" onLogout={onLogout} logoutTestId="dashboard-logout-btn" />)

    await user.click(screen.getByTestId('user-menu-btn'))
    expect(screen.queryByTestId('theme-options')).toBeNull()
    await user.click(screen.getByTestId('user-menu-theme'))
    const options = screen.getAllByRole('menuitemradio')
    expect(options.map((o) => o.textContent)).toEqual([
      'System',
      'Aurora Dark',
      'Aurora Light',
      'Midnight',
      'Sunset',
      'Forest',
    ])

    await user.click(screen.getByTestId('theme-option-sunset'))
    expect(document.documentElement).toHaveAttribute('data-theme', 'sunset')
    expect(screen.getByTestId('theme-option-sunset')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('user-menu-theme')).toHaveTextContent('Sunset')

    await user.click(screen.getByTestId('dashboard-logout-btn'))
    expect(onLogout).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('closes when clicking outside', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <p>outside</p>
        <UserMenu email="tom@example.com" onLogout={vi.fn()} />
      </div>,
    )
    await user.click(screen.getByTestId('user-menu-btn'))
    await user.click(screen.getByText('outside'))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('"Install the app" opens the install dialog (INC-102)', async () => {
    const user = userEvent.setup()
    render(<UserMenu displayName="Alex Janssens" email="alex@example.com" onLogout={vi.fn()} />)

    await user.click(screen.getByTestId('user-menu-btn'))
    await user.click(screen.getByTestId('user-menu-install'))

    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Install ClubConnect' })).toBeInTheDocument()
    await user.click(screen.getByTestId('install-app-close'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
