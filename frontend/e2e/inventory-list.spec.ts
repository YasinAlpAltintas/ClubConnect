import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-41: club members open the inventory of their club and see each item's status.
// Adding items is INC-32; its spec covers items shown in the list.
test.describe('INC-41: Inventory list', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  test('UI: a plain member opens the inventory from the dashboard and sees the empty state (TC-41-01, TC-41-04)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'inventory-ui-admin')
    const member = await registerAndLogin(request, 'inventory-ui-member')
    const club = await (
      await request.post('/api/clubs', { headers: { Authorization: `Bearer ${admin.token}` }, data: { name: 'Gear Club' } })
    ).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })

    await page.goto('/#login')
    await page.fill('#email', member.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Club Lobby/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()

    await page.getByTestId('dashboard-inventory-btn').click()
    await expect(page).toHaveURL(new RegExp(`#dashboard/${club.id}/inventory$`))
    await expect(page.getByTestId('inventory-page-heading')).toHaveText(/Inventory|Inventaris/)
    await expect(page.getByTestId('inventory-empty')).toBeVisible()

    // The page survives a reload and the back link returns to the dashboard.
    await page.reload()
    await expect(page.getByTestId('inventory-empty')).toBeVisible()
    await page.getByTestId('inventory-back-to-dashboard-link').click()
    await expect(page.getByTestId('dashboard-inventory-btn')).toBeVisible()
  })

  test('API: members read the inventory; other clubs get 403 (TC-41-03)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'inventory-api-admin')
    const outsider = await registerAndLogin(request, 'inventory-api-outsider')
    const club = await (
      await request.post('/api/clubs', { headers: { Authorization: `Bearer ${admin.token}` }, data: { name: 'Gear API Club' } })
    ).json()

    const own = await request.get(`/api/clubs/${club.id}/inventory`, { headers: { Authorization: `Bearer ${admin.token}` } })
    expect(own.status()).toBe(200)
    expect(await own.json()).toEqual([])

    const cross = await request.get(`/api/clubs/${club.id}/inventory`, { headers: { Authorization: `Bearer ${outsider.token}` } })
    expect(cross.status()).toBe(403)

    const anonymous = await request.get(`/api/clubs/${club.id}/inventory`)
    expect(anonymous.status()).toBe(401)
  })
})
