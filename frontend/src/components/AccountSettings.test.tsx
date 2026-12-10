import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '../i18n'
import AccountSettings from './AccountSettings'

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>()
  return {
    ...actual,
    updateMemberProfile: vi.fn(),
    changeMemberEmail: vi.fn(),
    changeMemberPassword: vi.fn(),
  }
})
import { AccountChangeError, changeMemberEmail, changeMemberPassword, updateMemberProfile } from '../lib/api'

const member = { memberId: 'm1', email: 'ada@example.com', displayName: 'Ada Lovelace', token: 'old-token' }

function renderAccount() {
  const onMemberUpdated = vi.fn()
  render(<AccountSettings member={member} onMemberUpdated={onMemberUpdated} />)
  return { onMemberUpdated, user: userEvent.setup() }
}

describe('AccountSettings (INC-59)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('changes the display name and passes the new token on', async () => {
    vi.mocked(updateMemberProfile).mockResolvedValue({ memberId: 'm1', email: 'ada@example.com', displayName: 'Ada King', token: 'new-token' })
    const { user, onMemberUpdated } = renderAccount()

    await user.clear(screen.getByLabelText('Display name'))
    await user.type(screen.getByLabelText('Display name'), 'Ada King')
    await user.click(screen.getByTestId('account-name-save'))

    expect(updateMemberProfile).toHaveBeenCalledWith('old-token', { displayName: 'Ada King' })
    expect(onMemberUpdated).toHaveBeenCalledWith({ ...member, displayName: 'Ada King', token: 'new-token' })
    expect(await screen.findByTestId('account-name-success')).toHaveTextContent('Your name has been changed.')
  })

  it('does not send an empty name', async () => {
    const { user } = renderAccount()
    await user.clear(screen.getByLabelText('Display name'))
    await user.click(screen.getByTestId('account-name-save'))
    expect(await screen.findByText('This field is required.')).toBeInTheDocument()
    expect(updateMemberProfile).not.toHaveBeenCalled()
  })

  it('changes the e-mail address and keeps the member logged in with the new token', async () => {
    vi.mocked(changeMemberEmail).mockResolvedValue({ memberId: 'm1', email: 'ada@new.example', displayName: 'Ada Lovelace', token: 'new-token' })
    const { user, onMemberUpdated } = renderAccount()

    await user.type(screen.getByLabelText('New e-mail address'), 'ada@new.example')
    await user.type(screen.getAllByLabelText('Current password')[0], 'Current123')
    await user.click(screen.getByTestId('account-email-save'))

    expect(changeMemberEmail).toHaveBeenCalledWith('old-token', 'Current123', 'ada@new.example')
    expect(onMemberUpdated).toHaveBeenCalledWith({ ...member, email: 'ada@new.example', token: 'new-token' })
    expect(await screen.findByTestId('account-email-success')).toBeInTheDocument()
  })

  it('explains an e-mail address that is already in use', async () => {
    vi.mocked(changeMemberEmail).mockRejectedValue(new AccountChangeError('email_taken', 'in use'))
    const { user, onMemberUpdated } = renderAccount()

    await user.type(screen.getByLabelText('New e-mail address'), 'taken@example.com')
    await user.type(screen.getAllByLabelText('Current password')[0], 'Current123')
    await user.click(screen.getByTestId('account-email-save'))

    expect(await screen.findByTestId('account-email-error')).toHaveTextContent('already in use by another account')
    expect(onMemberUpdated).not.toHaveBeenCalled()
  })

  it('checks the new password before sending it', async () => {
    const { user } = renderAccount()
    await user.type(screen.getAllByLabelText('Current password')[1], 'Current123')
    await user.type(screen.getByLabelText('New password'), 'Newpass456')
    await user.type(screen.getByLabelText('Repeat new password'), 'Newpass457')
    await user.click(screen.getByTestId('account-password-save'))

    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument()
    expect(changeMemberPassword).not.toHaveBeenCalled()
  })

  it('shows a clear error for a wrong current password, and success after a correct one', async () => {
    vi.mocked(changeMemberPassword).mockRejectedValueOnce(new AccountChangeError('wrong_password', 'nope')).mockResolvedValueOnce()
    const { user } = renderAccount()
    const current = screen.getAllByLabelText('Current password')[1]

    await user.type(current, 'Wrong1234')
    await user.type(screen.getByLabelText('New password'), 'Newpass456')
    await user.type(screen.getByLabelText('Repeat new password'), 'Newpass456')
    await user.click(screen.getByTestId('account-password-save'))
    expect(await screen.findByTestId('account-password-error')).toHaveTextContent('The current password is not correct.')
    expect(current).toHaveValue('')

    await user.type(current, 'Current123')
    await user.click(screen.getByTestId('account-password-save'))
    expect(await screen.findByTestId('account-password-success')).toHaveTextContent('Your password has been changed.')
    expect(screen.getByLabelText('New password')).toHaveValue('')
  })
})
