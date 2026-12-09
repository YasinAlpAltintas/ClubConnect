import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import i18n from '../i18n'
import SiteFooter from './SiteFooter'

describe('SiteFooter (INC-67)', () => {
  it('public footer shows the name, the year and links to Privacy, Terms and Contact', () => {
    render(<SiteFooter />)
    const footer = screen.getByTestId('site-footer')
    expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} ClubConnect`)
    const links = within(footer).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Privacy', 'Terms', 'Contact'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#privacy', '#terms', '#contact'])
  })

  it('app footer shows © and the app version, without links', () => {
    render(<SiteFooter variant="app" />)
    const footer = screen.getByTestId('app-footer')
    expect(footer).toHaveTextContent('ClubConnect')
    expect(screen.getByTestId('app-version')).toHaveTextContent(/^Version \d+\.\d+\.\d+/)
    expect(within(footer).queryAllByRole('link')).toHaveLength(0)
  })

  it('is translated into Dutch', async () => {
    await i18n.changeLanguage('nl-BE')
    try {
      render(<SiteFooter />)
      expect(screen.getByRole('link', { name: 'Voorwaarden' })).toBeInTheDocument()
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})
