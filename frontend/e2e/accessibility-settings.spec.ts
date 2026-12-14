import { test, expect, type Page } from '@playwright/test'

// INC-56: reduce motion, text size and high contrast.
const password = 'Passw0rd123!'

async function newMember(page: Page) {
  const email = `a11y-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await page.request.post('/api/auth/register', { data: { email, password, displayName: 'Ada Lovelace' } })
  return email
}

async function logIn(page: Page, email: string, hash = '#login') {
  await page.goto(`/${hash}`)
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
}

const rootFontSize = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
/** True when transitions are (practically) instant, i.e. motion is reduced. */
const motionReduced = (page: Page) =>
  page.evaluate(() => parseFloat(getComputedStyle(document.body).transitionDuration) < 0.001)
const cssVar = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name)

test.describe('INC-56: motion & accessibility', () => {
  test('each setting takes effect at once, survives a reload and follows the member to another device', async ({ browser }) => {
    const first = await browser.newContext()
    const page = await first.newPage()
    const email = await newMember(page)
    await logIn(page, email, '#settings')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
    const section = page.getByTestId('settings-section-motion')

    // Reduce motion: On makes transitions instant.
    expect(await motionReduced(page)).toBe(false)
    await section.getByTestId('settings-motion-on').click()
    await expect.poll(() => motionReduced(page)).toBe(true)

    // Text size: Extra large is 125% of the default 16px.
    expect(await rootFontSize(page)).toBe('16px')
    await section.getByTestId('settings-text-size-x-large').click()
    await expect.poll(() => rootFontSize(page)).toBe('20px')

    // High contrast: borders get stronger within the theme.
    const normalBorder = await cssVar(page, '--border-color')
    const contrast = section.getByRole('switch', { name: 'High contrast' })
    await contrast.click()
    await expect(contrast).toHaveAttribute('aria-checked', 'true')
    await expect.poll(() => cssVar(page, '--border-color')).not.toBe(normalBorder)

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce')
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'x-large')
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high')
    await first.close()

    const second = await browser.newContext()
    const other = await second.newPage()
    await logIn(other, email)
    await expect(other.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await expect(other.locator('html')).toHaveAttribute('data-motion', 'reduce')
    await expect(other.locator('html')).toHaveAttribute('data-text-size', 'x-large')
    await expect(other.locator('html')).toHaveAttribute('data-contrast', 'high')
    await second.close()
  })

  test('Off keeps animations even when the device asks for reduced motion', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    const email = await newMember(page)
    await logIn(page, email, '#settings')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')

    // System (default) follows the device: reduced.
    await expect.poll(() => motionReduced(page)).toBe(true)
    await page.getByTestId('settings-motion-off').click()
    await expect.poll(() => motionReduced(page)).toBe(false)
    await context.close()
  })

  test('Extra large text does not break the layout on a 400px screen', async ({ page }) => {
    const email = await newMember(page)
    const { token } = await (await page.request.post('/api/auth/login', { data: { email, password } })).json()
    const club = await (
      await page.request.post('/api/clubs', {
        headers: { Authorization: `Bearer ${token}` },
        data: { name: 'Leuven Association for Autonomous Underwater Robotics', description: 'Rovers under water.' },
      })
    ).json()
    await page.setViewportSize({ width: 400, height: 860 })
    await page.addInitScript(() => localStorage.setItem('clubconnect_text_size', 'x-large'))
    await logIn(page, email)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)

    const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    for (const hash of ['#lobby', `#dashboard/${club.id}`, '#settings']) {
      await page.goto(`/${hash}`)
      await page.waitForLoadState('networkidle')
      expect(await rootFontSize(page)).toBe('20px')
      expect(await noSideways(), `no sideways scrolling on ${hash}`).toBe(true)
    }
  })
})
