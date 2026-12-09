import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Logo, { LogoMark } from './Logo'

describe('Logo (INC-66)', () => {
  it('shows the mark and the wordmark ClubConnect', () => {
    render(<Logo />)

    const logo = screen.getByTestId('app-logo')
    expect(logo).toHaveTextContent('ClubConnect')
    expect(logo.querySelector('svg')).not.toBeNull()
  })

  it('hides the mark from screen readers, so the name is read once', () => {
    const { container } = render(<LogoMark />)

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('colours the mark with theme tokens, so it works in every theme', () => {
    const { container } = render(<LogoMark />)

    expect(container.querySelector('rect')).toHaveClass('fill-aurora-primary')
    expect(container.querySelector('path')).toHaveClass('stroke-aurora-on-accent')
  })
})
