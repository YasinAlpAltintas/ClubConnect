import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ClubAvatar from './ClubAvatar'
import ClubDetailsDialog from './ClubDetailsDialog'
import { logoProblem } from '../lib/clubLogo'
import { type ClubDto } from '../lib/api'
import '../i18n'

// INC-73: the club's logo or a photo of the place.

const png = (name = 'logo.png', size = 2000) => {
  const file = new File(['x'], name, { type: 'image/png' })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

// A plain object instead of a real Response: the same in every Node and jsdom version (CI included).
const fakeLogoFetch = () => vi.fn(async () => ({ ok: true, status: 200, blob: async () => new Blob(['png'], { type: 'image/png' }) }))

const club: ClubDto = {
  id: 'c1',
  name: 'Leuven Climbing',
  role: 'Club Admin',
  type: 'sport',
  address: 'Sportkot',
  contactEmail: 'board@climbing.be',
  colour: 'green',
}

describe('club logo (INC-73)', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:logo'), revokeObjectURL: vi.fn() }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('accepts PNG, JPG and WebP up to 5 MB', () => {
    expect(logoProblem(png())).toBeNull()
    expect(logoProblem(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }))).toBe('type')
    expect(logoProblem(png('big.png', 6 * 1024 * 1024))).toBe('size')
  })

  it('the avatar shows the logo instead of the colour, and the colour without one', async () => {
    vi.stubGlobal('fetch', fakeLogoFetch())
    const { rerender } = render(<ClubAvatar clubId="c-logo" name="Leuven Climbing" colour="green" logoVersion="1" token="tok" />)
    await waitFor(() => expect(screen.getByTestId('club-avatar-c-logo')).toHaveAttribute('src', 'blob:logo'))
    expect(fetch).toHaveBeenCalledWith('/api/clubs/c-logo/logo', { headers: { Authorization: 'Bearer tok' } })

    rerender(<ClubAvatar clubId="c-logo" name="Leuven Climbing" colour="green" />)
    expect(screen.getByTestId('club-avatar-c-logo')).toHaveClass('bg-club-5')
  })

  it('Club details uploads a chosen picture after the details, compressed', async () => {
    const user = userEvent.setup()
    const saved = { ...club }
    const logoApi = {
      compress: vi.fn(async () => new Blob(['small'], { type: 'image/webp' })),
      upload: vi.fn(async () => ({ logoVersion: '42' })),
      remove: vi.fn(),
    }
    const onSaved = vi.fn()
    render(<ClubDetailsDialog club={club} token="tok" onClose={vi.fn()} onSaved={onSaved} saveFn={vi.fn().mockResolvedValue(saved)} logoApi={logoApi} />)

    fireEvent.change(screen.getByTestId('club-logo-input'), { target: { files: [new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' })] } })
    expect(screen.getByTestId('club-logo-error')).toHaveTextContent('Use a PNG, JPG or WebP picture.')

    fireEvent.change(screen.getByTestId('club-logo-input'), { target: { files: [png()] } })
    expect(screen.getByTestId('club-logo-preview')).toHaveAttribute('src', 'blob:logo')
    await user.click(screen.getByTestId('club-details-save'))

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ logoVersion: '42' })))
    expect(logoApi.compress).toHaveBeenCalledOnce()
    expect(logoApi.upload).toHaveBeenCalledWith('c1', expect.any(Blob), 'tok')
  })

  it('Remove brings the colour back', async () => {
    vi.stubGlobal('fetch', fakeLogoFetch())
    const user = userEvent.setup()
    const logoApi = { compress: vi.fn(), upload: vi.fn(), remove: vi.fn(async () => {}) }
    const onSaved = vi.fn()
    render(
      <ClubDetailsDialog club={{ ...club, logoVersion: '7' }} token="tok" onClose={vi.fn()} onSaved={onSaved} saveFn={vi.fn().mockResolvedValue({ ...club, logoVersion: '7' })} logoApi={logoApi} />,
    )
    await user.click(await screen.findByTestId('club-logo-remove'))
    expect(screen.queryByTestId('club-logo-preview')).not.toBeInTheDocument()
    await user.click(screen.getByTestId('club-details-save'))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ logoVersion: null })))
    expect(logoApi.remove).toHaveBeenCalledWith('c1', 'tok')
  })
})
