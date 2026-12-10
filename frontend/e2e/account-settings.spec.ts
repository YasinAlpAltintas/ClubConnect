import { test, expect, type Page } from '@playwright/test'

// INC-59: change the display name, e-mail address and password in Settings.
const password = 'Passw0rd123!'
const unique = (prefix: string) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`

async function openSettings(page: Page) {
  const email = unique('account')
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })
  await page.goto('/#settings')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
  return email
}

const canLogIn = async (page: Page, email: string, pw: string) =>
  (await page.request.post('/api/auth/login', { data: { email, password: pw } })).ok()

test.describe('INC-59: account settings', () => {
  test('the display name can be changed, and the avatar menu shows it', async ({ page }) => {
    await openSettings(page)
    await page.getByLabel('Display name').fill('Ada King')
    await page.getByTestId('account-name-save').click()
    await expect(page.getByTestId('account-name-success')).toHaveText('Your name has been changed.')

    await page.reload()
    await expect(page.getByLabel('Display name')).toHaveValue('Ada King')
    await page.getByTestId('user-menu-btn').click()
    await expect(page.getByTestId('user-menu-name')).toHaveText('Ada King')
  })

  test('the e-mail address can be changed; the member stays logged in and an address in use is refused', async ({ page }) => {
    const oldEmail = await openSettings(page)
    const taken = unique('taken')
    await page.request.post('/api/auth/register', { data: { email: taken, password } })

    const block = page.getByTestId('account-email')
    await block.getByLabel('New e-mail address').fill(taken)
    await block.getByLabel('Current password').fill(password)
    await page.getByTestId('account-email-save').click()
    await expect(page.getByTestId('account-email-error')).toHaveText('This e-mail address is already in use by another account.')

    const newEmail = unique('moved')
    await block.getByLabel('New e-mail address').fill(newEmail)
    await block.getByLabel('Current password').fill('Wrong12345')
    await page.getByTestId('account-email-save').click()
    await expect(page.getByTestId('account-email-error')).toHaveText('The current password is not correct.')

    await block.getByLabel('Current password').fill(password)
    await page.getByTestId('account-email-save').click()
    await expect(page.getByTestId('account-email-success')).toBeVisible()
    await expect(block).toContainText(`Current address: ${newEmail}`)

    // Still logged in after a reload, with the new address; only the new address logs in.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
    await expect(page.getByTestId('account-email')).toContainText(newEmail)
    expect(await canLogIn(page, newEmail, password)).toBe(true)
    expect(await canLogIn(page, oldEmail, password)).toBe(false)
  })

  test('the password can be changed after entering the current one', async ({ page }) => {
    const email = await openSettings(page)
    const block = page.getByTestId('account-password')

    await block.getByLabel('Current password').fill(password)
    await block.getByLabel('New password', { exact: true }).fill('short')
    await block.getByLabel('Repeat new password').fill('short')
    await page.getByTestId('account-password-save').click()
    await expect(block.getByText('Use at least 8 characters.')).toBeVisible()

    await block.getByLabel('New password', { exact: true }).fill('Brandnew456')
    await block.getByLabel('Repeat new password').fill('Brandnew456')
    await page.getByTestId('account-password-save').click()
    await expect(page.getByTestId('account-password-success')).toHaveText('Your password has been changed.')

    expect(await canLogIn(page, email, 'Brandnew456')).toBe(true)
    expect(await canLogIn(page, email, password)).toBe(false)
  })
})
