import { test, expect, type Page } from '@playwright/test'

const password = 'Passw0rd123!'
const uniqueEmail = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`

async function logIn(page: Page, email: string) {
  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
}

test.describe('INC-70: enter your name when you create an account', () => {
  test('register with first and last name; no name pop-up after logging in', async ({ page }) => {
    const email = uniqueEmail('inc70')
    const lastName = `Lovelace${Math.random().toString(36).slice(2, 6)}`
    await page.goto('/#register')

    // Password: hint, and show/hide toggle.
    await expect(page.locator('#password-hint')).toHaveText(/At least 8 characters/)
    await page.fill('#password', password)
    await expect(page.locator('#password')).toHaveAttribute('type', 'password')
    await page.getByTestId('password-toggle').click()
    await expect(page.locator('#password')).toHaveAttribute('type', 'text')
    await page.getByTestId('password-toggle').click()
    await expect(page.locator('#password')).toHaveAttribute('type', 'password')

    // Privacy link points to the privacy page.
    await expect(page.getByTestId('register-privacy-link')).toHaveAttribute('href', '#privacy')

    // Submitting without names or consent shows an error per field.
    await page.fill('#email', email)
    await page.click('button[type="submit"]')
    await expect(page.locator('#firstName-error')).toBeVisible()
    await expect(page.locator('#lastName-error')).toBeVisible()
    await expect(page.locator('#acceptPrivacy-error')).toHaveText(/agree to the privacy terms/)

    await page.fill('#firstName', 'Ada')
    await page.fill('#lastName', lastName)
    await page.check('#acceptPrivacy')
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Account created/)

    await logIn(page, email)
    await expect(page.getByTestId('onboarding-name-prompt')).toHaveCount(0)
    await expect(page.locator('body')).toContainText(`Ada ${lastName}`)
  })

  test('an existing account without a name still gets the name pop-up', async ({ page, request }) => {
    const email = uniqueEmail('inc70-noname')
    const created = await request.post('/api/auth/register', { data: { email, password } })
    expect(created.status()).toBe(201)

    await logIn(page, email)
    await expect(page.getByTestId('onboarding-name-prompt')).toBeVisible()
  })

  test('the server refuses a name longer than 120 characters', async ({ request }) => {
    const response = await request.post('/api/auth/register', {
      data: { email: uniqueEmail('inc70-long'), password, displayName: 'x'.repeat(121) },
    })
    expect(response.status()).toBe(400)
  })

  test('the new fields are in Dutch', async ({ page }) => {
    await page.goto('/#register')
    await page.getByRole('button', { name: 'Nederlands' }).click()
    await expect(page.getByLabel('Voornaam')).toBeVisible()
    await expect(page.getByLabel('Achternaam')).toBeVisible()
    await expect(page.getByTestId('password-toggle')).toHaveText('Tonen')
    await expect(page.getByText('Ik ga akkoord met de')).toBeVisible()
  })
})
