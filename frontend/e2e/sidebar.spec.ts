import { test, expect, type APIRequestContext, type Page } from '@playwright/test'

// INC-63: a sidebar with the club's modules.
const password = 'Passw0rd123!'

async function account(request: APIRequestContext, prefix: string) {
  const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
  await request.post('/api/auth/register', { data: { email, password } })
  const { token } = await (await request.post('/api/auth/login', { data: { email, password } })).json()
  return { email, auth: { Authorization: `Bearer ${token}` } }
}

async function login(page: Page, email: string) {
  await page.goto('/#login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
}

test.describe('INC-63: Sidebar with club modules', () => {
  test('admin: modules with highlight, switcher at the top, collapse is remembered (TC-63-01, 03, 04)', async ({ page, request }) => {
    const admin = await account(request, 'sidebar-admin')
    const alpha = await (await request.post('/api/clubs', { headers: admin.auth, data: { name: 'Alpha Club' } })).json()
    await request.post('/api/clubs', { headers: admin.auth, data: { name: 'Beta Club' } })

    await login(page, admin.email)
    await page.getByTestId(`enter-dashboard-${alpha.id}`).click()

    const sidebar = page.getByTestId('club-sidebar')
    await expect(sidebar).toBeVisible()
    for (const m of ['overview', 'calendar', 'tasks', 'inventory', 'members']) {
      await expect(sidebar.getByTestId(`sidebar-nav-${m}`)).toBeVisible()
    }
    await expect(sidebar.getByTestId('sidebar-nav-overview')).toHaveAttribute('aria-current', 'page')

    // Each item changes the content, the highlight and the URL.
    for (const [m, hash] of [['calendar', /\/calendar$/], ['tasks', /\/tasks$/], ['members', /\/members$/], ['overview', /#dashboard\/[^/]+$/]] as const) {
      await sidebar.getByTestId(`sidebar-nav-${m}`).click()
      await expect(sidebar.getByTestId(`sidebar-nav-${m}`)).toHaveAttribute('aria-current', 'page')
      await expect(page).toHaveURL(hash)
    }
    await expect(page.getByText('Calendar & Events')).toHaveCount(0)

    // The club switcher at the top of the sidebar changes the club.
    await sidebar.getByTestId('club-switcher-trigger').click()
    await page.getByRole('option', { name: /Beta Club/ }).click()
    await expect(page.getByTestId('dashboard-club-name')).toHaveText('Beta Club')

    // Collapse to icons; it stays collapsed after a reload.
    await sidebar.getByTestId('sidebar-collapse-btn').click()
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true')
    await expect(sidebar.getByTestId('sidebar-nav-tasks')).toHaveAttribute('title', 'Tasks')
    await page.reload()
    await expect(page.getByTestId('club-sidebar')).toHaveAttribute('data-collapsed', 'true')
    await page.getByTestId('sidebar-collapse-btn').click()
    await expect(page.getByTestId('club-sidebar')).toHaveAttribute('data-collapsed', 'false')
  })

  test('member never sees admin-only items; the members page stays refused (TC-63-02)', async ({ page, request }) => {
    const admin = await account(request, 'sidebar-owner')
    const club = await (await request.post('/api/clubs', { headers: admin.auth, data: { name: 'Member Club' } })).json()
    const member = await account(request, 'sidebar-member')
    await request.post('/api/clubs/join', { headers: member.auth, data: { code: club.inviteCode } })

    await login(page, member.email)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await expect(page.getByTestId('sidebar-nav-tasks')).toBeVisible()
    await expect(page.getByTestId('sidebar-nav-members')).toHaveCount(0)

    await page.goto(`/#dashboard/${club.id}/members`)
    await expect(page.getByTestId('dashboard-access-denied')).toBeVisible()
  })

  test('mobile: drawer from the menu button, closes with Escape and outside click (TC-63-05, 06)', async ({ page, request }) => {
    const admin = await account(request, 'sidebar-mobile')
    const club = await (await request.post('/api/clubs', { headers: admin.auth, data: { name: 'Phone Club' } })).json()

    await page.setViewportSize({ width: 400, height: 800 })
    await login(page, admin.email)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()

    await expect(page.getByTestId('club-sidebar')).toBeHidden()
    const menu = page.getByTestId('sidebar-menu-btn')
    await expect(menu).toBeVisible()
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(400)

    await menu.click()
    await expect(page.getByTestId('sidebar-drawer')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('sidebar-drawer')).toHaveCount(0)

    await menu.click()
    await page.getByTestId('sidebar-drawer-scrim').click({ position: { x: 380, y: 400 } })
    await expect(page.getByTestId('sidebar-drawer')).toHaveCount(0)

    // Choosing a module closes the drawer. Dutch labels.
    await menu.click()
    await page.getByTestId('drawer-nav-tasks').click()
    await expect(page.getByTestId('sidebar-drawer')).toHaveCount(0)
    await expect(page).toHaveURL(/\/tasks$/)

    await page.getByTestId('user-menu-btn').click()
    await page.getByTestId('user-menu-language').click()
    await page.keyboard.press('Escape')
    await menu.click()
    await expect(page.getByTestId('drawer-nav-overview')).toHaveText('Overzicht')
  })
})
