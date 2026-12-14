import { test, expect, type APIRequestContext } from '@playwright/test'

// INC-32: a Club Admin adds an item; it shows in the inventory as Available. Plain members cannot add items.
test.describe('INC-32: Add an inventory item', () => {
  const password = 'Passw0rd123!'

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  async function openInventory(page: import('@playwright/test').Page, email: string, clubId: string) {
    await page.goto('/#login')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${clubId}`).click()
    await page.getByTestId('sidebar-nav-inventory').click()
    await expect(page.getByTestId('inventory-page-heading')).toBeVisible()
  }

  test('UI: an admin adds an item, a blank name is refused, and the item is listed as Available (TC-32-01, TC-32-02)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'inventory-add-admin')
    const club = await (
      await request.post('/api/clubs', { headers: { Authorization: `Bearer ${admin.token}` }, data: { name: 'Gear Club' } })
    ).json()

    await openInventory(page, admin.email, club.id)
    await expect(page.getByTestId('inventory-empty')).toBeVisible()

    await page.getByTestId('add-item-btn').click()
    await page.getByTestId('add-item-name-input').fill('   ')
    await page.getByTestId('add-item-submit-btn').click()
    await expect(page.getByTestId('add-item-error')).toHaveText(/name is required|naam van het item is verplicht/i)

    await page.getByTestId('add-item-name-input').fill('Beamer')
    await page.getByTestId('add-item-description-input').fill('Epson, with HDMI cable')
    await page.getByTestId('add-item-submit-btn').click()

    await expect(page.getByTestId('add-item-modal')).toHaveCount(0)
    await expect(page.getByTestId('item-added-notice')).toContainText('Beamer')
    const row = page.getByTestId('inventory-item')
    await expect(row).toHaveCount(1)
    await expect(row.getByTestId('inventory-item-name')).toHaveText('Beamer')
    await expect(row.getByTestId('inventory-item-description')).toHaveText('Epson, with HDMI cable')
    await expect(row.getByTestId('inventory-item-status')).toHaveAttribute('data-status', 'available')

    // The item is stored: it is still there after a reload.
    await page.reload()
    await expect(page.getByTestId('inventory-item')).toHaveCount(1)
  })

  test('UI and API: a plain member sees the item but cannot add items (TC-32-03)', async ({ page, request }) => {
    const admin = await registerAndLogin(request, 'inventory-add-owner')
    const member = await registerAndLogin(request, 'inventory-add-member')
    const club = await (
      await request.post('/api/clubs', { headers: { Authorization: `Bearer ${admin.token}` }, data: { name: 'Gear Club' } })
    ).json()
    await request.post('/api/clubs/join', { headers: { Authorization: `Bearer ${member.token}` }, data: { code: club.inviteCode } })
    const added = await request.post(`/api/clubs/${club.id}/inventory`, {
      headers: { Authorization: `Bearer ${admin.token}` },
      data: { name: 'Walkie-talkie' },
    })
    expect(added.status()).toBe(201)

    const refused = await request.post(`/api/clubs/${club.id}/inventory`, {
      headers: { Authorization: `Bearer ${member.token}` },
      data: { name: 'Sneaky item' },
    })
    expect(refused.status()).toBe(403)

    await openInventory(page, member.email, club.id)
    await expect(page.getByTestId('inventory-item-name')).toHaveText(['Walkie-talkie'])
    await expect(page.getByTestId('add-item-btn')).toHaveCount(0)
  })

  test('UI and API: an admin adds numbered items with loan rules and an item that stays at the club (TC-92-01..05)', async ({
    page,
    request,
  }) => {
    const admin = await registerAndLogin(request, 'inventory-rules-admin')
    const member = await registerAndLogin(request, 'inventory-rules-member')
    const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
    const club = await (await request.post('/api/clubs', { headers: auth(admin.token), data: { name: 'Gear Club' } })).json()
    await request.post('/api/clubs/join', { headers: auth(member.token), data: { code: club.inviteCode } })

    await openInventory(page, admin.email, club.id)
    await expect(page.getByTestId('inventory-members-hint')).toHaveCount(0)

    await page.getByTestId('add-item-btn').click()
    await page.getByTestId('add-item-name-input').fill('Walkie-talkie')
    await page.getByTestId('add-item-category-select').selectOption('audio_video')
    await page.getByTestId('add-item-location-input').fill('Lab 2')
    await page.getByTestId('add-item-max-loan-select').selectOption('7')
    await page.getByTestId('add-item-quantity-input').fill('3')
    await page.getByTestId('add-item-submit-btn').click()
    await expect(page.getByTestId('item-added-notice')).toContainText(/3 items|3 items toegevoegd/)

    await page.getByTestId('add-item-btn').click()
    await page.getByTestId('add-item-name-input').fill('Piano')
    await page.getByTestId('add-item-lend-no').check()
    await page.getByTestId('add-item-submit-btn').click()

    await expect(page.getByTestId('inventory-item-name')).toHaveText(['Piano', 'Walkie-talkie 1', 'Walkie-talkie 2', 'Walkie-talkie 3'])
    const rows = page.getByTestId('inventory-item')
    await expect(rows.nth(0).getByTestId('inventory-item-stays')).toBeVisible()
    await expect(rows.nth(1).getByTestId('inventory-item-details')).toContainText('Lab 2')

    // A member sees the hint, no Borrow on the piano, and gets refused past the longest loan.
    const list = await (await request.get(`/api/clubs/${club.id}/inventory`, { headers: auth(member.token) })).json()
    const piano = list.find((i: { name: string }) => i.name === 'Piano')
    const walkie = list.find((i: { name: string }) => i.name === 'Walkie-talkie 1')
    expect(piano.canBeBorrowed).toBe(false)
    expect(walkie.maxLoanDays).toBe(7)
    const later = new Date()
    later.setDate(later.getDate() + 10)
    const tooLong = await request.post(`/api/clubs/${club.id}/inventory/${walkie.id}/borrow`, {
      headers: auth(member.token),
      data: { expectedReturnDate: later.toISOString().slice(0, 10) },
    })
    expect(tooLong.status()).toBe(400)
    const stays = await request.post(`/api/clubs/${club.id}/inventory/${piano.id}/borrow`, {
      headers: auth(member.token),
      data: { expectedReturnDate: new Date().toISOString().slice(0, 10) },
    })
    expect(stays.status()).toBe(400)

    await page.getByTestId('user-menu-btn').click()

    await page.getByTestId('dashboard-logout-btn').click()
    await openInventory(page, member.email, club.id)
    await expect(page.getByTestId('inventory-members-hint')).toBeVisible()
    await expect(page.getByTestId('inventory-item').nth(0).getByTestId('inventory-borrow-btn')).toHaveCount(0)
    await expect(page.getByTestId('inventory-item').nth(1).getByTestId('inventory-borrow-btn')).toBeVisible()
  })
})
