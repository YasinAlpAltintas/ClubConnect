import { test, expect } from '@playwright/test'

// INC-68: login and register look clearly different.
test.describe('INC-68: Login and register look clearly different', () => {
  test('own heading, button, side panel and tab title; one link switches between them', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/#login')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back')
    await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible()
    await expect(page).toHaveTitle('Log in – ClubConnect')
    const preview = page.getByTestId('login-preview')
    await expect(preview).toBeVisible()
    await expect(preview.getByRole('heading', { name: 'This week in your clubs' })).toBeVisible()
    for (const kind of ['event', 'task', 'item']) {
      await expect(preview.getByTestId(`login-preview-${kind}`)).toBeVisible()
    }

    // One text link under the form goes to register.
    await page.getByRole('button', { name: 'Create an account' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your account')
    await expect(page.getByRole('button', { name: 'Create account', exact: true })).toBeVisible()
    await expect(page).toHaveTitle('Create account – ClubConnect')
    await expect(page.getByTestId('register-benefits')).toBeVisible()
    await expect(page.getByTestId('login-preview')).toHaveCount(0)

    await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back')

    // Dutch.
    await page.getByTestId('language-toggle').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welkom terug')
    await expect(page.getByTestId('login-preview')).toContainText('Deze week in je clubs')
    await expect(page).toHaveTitle('Inloggen – ClubConnect')
  })

  test('on a phone only the form is shown, without sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 800 })
    for (const hash of ['#login', '#register']) {
      await page.goto(`/${hash}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByTestId('login-preview')).toBeHidden()
      await expect(page.getByTestId('register-benefits')).toBeHidden()
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(scrollWidth).toBeLessThanOrEqual(400)
    }
  })
})
