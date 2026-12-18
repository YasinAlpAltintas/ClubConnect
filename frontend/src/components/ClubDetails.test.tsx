import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ClubDetailsDialog from './ClubDetailsDialog'
import ClubAvatar from './ClubAvatar'
import { validateClubDetails, type ClubDetailsValues } from './ClubDetailsFields'
import { type ClubDto } from '../lib/api'
import '../i18n'

// INC-71: a club has a type, an address, a colour, a contact email and a website.

const filled: ClubDetailsValues = {
  name: 'Leuven Climbing',
  type: 'sport',
  address: 'Sportkot, Leuven',
  description: '',
  colour: 'green',
  contactEmail: 'board@climbing.be',
  website: '',
}

describe('club details rules (INC-71)', () => {
  it('step 1 needs a name, a type and an address', () => {
    expect(validateClubDetails({ ...filled, name: ' ', type: '', address: '' }, 1)).toEqual({
      name: 'required',
      type: 'type_required',
      address: 'address_required',
    })
    expect(validateClubDetails(filled, 1)).toEqual({})
  })

  it('step 2 needs a valid contact email; a website is optional but must be a real address', () => {
    expect(validateClubDetails({ ...filled, contactEmail: '' }, 2)).toEqual({ contactEmail: 'email_required' })
    expect(validateClubDetails({ ...filled, contactEmail: 'abc' }, 2)).toEqual({ contactEmail: 'email_invalid' })
    expect(validateClubDetails({ ...filled, website: 'localhost' }, 2)).toEqual({ website: 'website_invalid' })
    expect(validateClubDetails({ ...filled, website: 'climbing.be' }, 2)).toEqual({})
  })
})

describe('Club details window (INC-71)', () => {
  const club: ClubDto = { id: 'c1', name: 'Old club', role: 'Club Admin', description: 'Since 1990' }

  it('lets an admin add the details to a club made before INC-71', async () => {
    const user = userEvent.setup()
    const saveFn = vi.fn().mockResolvedValue({ ...club, type: 'culture' })
    const onSaved = vi.fn()
    render(<ClubDetailsDialog club={club} token="tok" onClose={vi.fn()} onSaved={onSaved} saveFn={saveFn} />)

    expect(screen.getByLabelText(/Club Name/i)).toHaveValue('Old club')
    await user.click(screen.getByTestId('club-details-save'))
    expect(screen.getByText('Choose the type of club.')).toBeInTheDocument()
    expect(saveFn).not.toHaveBeenCalled()

    await user.click(screen.getByText('Culture'))
    await user.type(screen.getByLabelText(/^Address/), 'STUK, Leuven')
    await user.type(screen.getByLabelText(/Contact email/i), 'info@oldclub.be')
    await user.click(screen.getByTestId('club-colour-pink'))
    await user.click(screen.getByTestId('club-details-save'))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saveFn).toHaveBeenCalledWith(
      'c1',
      { name: 'Old club', description: 'Since 1990', type: 'culture', address: 'STUK, Leuven', colour: 'pink', contactEmail: 'info@oldclub.be', website: undefined },
      'tok',
    )
  })

  it('shows the error from the server and keeps the window open', async () => {
    const saveFn = vi.fn().mockRejectedValue(new Error('Only Club Admins can change the club details.'))
    render(<ClubDetailsDialog club={{ ...club, type: 'sport', address: 'x', contactEmail: 'a@b.be' }} onClose={vi.fn()} onSaved={vi.fn()} saveFn={saveFn} />)
    fireEvent.click(screen.getByTestId('club-details-save'))
    expect(await screen.findByTestId('club-details-error')).toHaveTextContent('Only Club Admins')
  })
})

describe('club avatar colour (INC-71)', () => {
  it('uses the chosen colour, and a colour from the id without one', () => {
    const { rerender } = render(<ClubAvatar clubId="c1" name="Leuven Climbing" colour="green" />)
    expect(screen.getByTestId('club-avatar-c1')).toHaveClass('bg-club-5')
    rerender(<ClubAvatar clubId="c1" name="Leuven Climbing" />)
    expect(screen.getByTestId('club-avatar-c1').className).toMatch(/bg-club-[1-6]/)
  })
})
