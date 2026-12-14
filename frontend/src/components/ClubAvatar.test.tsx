import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ClubAvatar, { clubAvatarColour, clubInitials } from './ClubAvatar'

describe('ClubAvatar (INC-69)', () => {
  it('uses up to two initials of the club name', () => {
    expect(clubInitials('Leuven Robotics Lab')).toBe('LR')
    expect(clubInitials('chess')).toBe('CH')
    expect(clubInitials('  ')).toBe('?')
  })

  it('gives the same club the same colour every time', () => {
    expect(clubAvatarColour('club-1')).toBe(clubAvatarColour('club-1'))
    expect(clubAvatarColour('club-1')).toMatch(/^bg-club-[1-6]$/)
  })

  it('renders the initials, hidden from screen readers (the name is next to it)', () => {
    render(<ClubAvatar clubId="c1" name="Debate Society" />)
    const avatar = screen.getByTestId('club-avatar-c1')
    expect(avatar).toHaveTextContent('DS')
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
  })
})
