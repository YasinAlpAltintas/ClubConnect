import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-64: one consistent top bar on signed-in pages: logo + location on the left, one avatar menu on the right.
test.describe('INC-64: Clean and consistent top bar', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('shows where I am, keeps theme, language and log out in the avatar menu', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'topbar-admin')
    const club = await (
      await request.post('/api/clubs', { headers: { Authorization: `Bearer ${admin.token}` }, data: { name: 'Top Bar Club' } })
    ).json()

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)

    // Lobby: location "My clubs", no separate theme, language or log-out buttons in the bar.
    const header = page.locator('header').first()
    await expect(header.getByTestId('header-location')).toHaveText(/My clubs/)
    await expect(header.getByTestId('theme-toggle')).toHaveCount(0)
    await expect(header.getByTestId('language-toggle')).toHaveCount(0)
    await expect(header.getByTestId('header-logout-btn')).toHaveCount(0)

    // Club and module: "My clubs › Top Bar Club › Task Board"; no "Back to …" buttons in the bar.
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await expect(header.getByTestId('header-club-crumb')).toHaveText('Top Bar Club')
    await page.getByTestId('sidebar-nav-tasks').click()
    await expect(header.getByTestId('header-module-crumb')).toHaveText('Task Board')
    await expect(header.getByTestId('header-module-crumb')).toHaveAttribute('aria-current', 'page')
    await expect(header.getByRole('button', { name: /Back to/i })).toHaveCount(0)

    // The avatar menu holds theme, language and log out.
    await page.getByTestId('user-menu-btn').click()
    await expect(page.getByRole('menu')).toBeVisible()
    const before = await page.locator('html').getAttribute('data-theme')
    await page.getByTestId('user-menu-theme').click()
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', before ?? '')
    await page.getByTestId('user-menu-theme').click()

    await page.getByTestId('user-menu-language').click()
    await expect(header.getByTestId('header-module-crumb')).toHaveText('Takenbord')
    await page.getByTestId('user-menu-language').click()
    await expect(header.getByTestId('header-module-crumb')).toHaveText('Task Board')

    // Escape closes the menu; "My clubs" goes back to the lobby.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await page.getByTestId('back-to-lobby-btn').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)

    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('header-logout-btn').click()
    await expect(page.locator('#email')).toBeVisible()
  })

  test('fits on one line on a 400px wide screen', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'topbar-mobile')
    const club = await (
      await request.post('/api/clubs', {
        headers: { Authorization: `Bearer ${admin.token}` },
        data: { name: 'A club with quite a long name for a small phone' },
      })
    ).json()

    await page.setViewportSize({ width: 400, height: 800 })
    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    // On a phone the modules are in the drawer (INC-63).
    await page.getByTestId('sidebar-menu-btn').click()
    await page.getByTestId('drawer-nav-tasks').click()

    const header = page.locator('header').first()
    await expect(header.getByTestId('header-module-crumb')).toBeVisible()
    const box = await header.boundingBox()
    expect(box!.height).toBeLessThanOrEqual(72)
    expect(box!.width).toBeLessThanOrEqual(400)
    await expect(page.getByTestId('user-menu-btn')).toBeInViewport()
  })
})
