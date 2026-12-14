import { test, expect, type APIRequestContext, type Page } from '@playwright/test'

// INC-43 + INC-44: a member borrows an available item until a return date; others see it as Borrowed.
// The backend allows one borrower at a time, also when two members borrow at the same moment.
test.describe('INC-43/44: Borrow an item with a return date', () => {
  const password = 'Passw0rd123!'

  function day(daysFromToday: number) {
    const d = new Date()
    d.setDate(d.getDate() + daysFromToday)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  async function registerAndLogin(request: APIRequestContext, prefix: string) {
    const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
    await request.post('/api/auth/register', { data: { email, password } })
    const loginRes = await request.post('/api/auth/login', { data: { email, password } })
    const { token } = await loginRes.json()
    return { email, token: token as string }
  }

  async function setUp(request: APIRequestContext, prefix: string) {
    const admin = await registerAndLogin(request, `${prefix}-admin`)
    const member = await registerAndLogin(request, `${prefix}-member`)
    const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
    const club = await (await request.post('/api/clubs', { headers: auth(admin.token), data: { name: 'Gear Club' } })).json()
    await request.post('/api/clubs/join', { headers: auth(member.token), data: { code: club.inviteCode } })
    // Adding returns the added items (INC-92).
    const [item] = await (
      await request.post(`/api/clubs/${club.id}/inventory`, { headers: auth(admin.token), data: { name: 'Beamer' } })
    ).json()
    return { admin, member, club, item, auth }
  }

  async function openInventory(page: Page, email: string, clubId: string) {
    await page.goto('/#login')
    await page.fill('#email', email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${clubId}`).click()
    await page.getByTestId('sidebar-nav-inventory').click()
    await expect(page.getByTestId('inventory-item')).toHaveCount(1)
  }

  test('UI: a member borrows an item until a return date; it shows as Borrowed for everyone (TC-43-01, TC-43-02, TC-44-01..03)', async ({
    page,
    request,
  }) => {
    const { admin, member, club, auth } = await setUp(request, 'borrow-ui')

    await openInventory(page, member.email, club.id)
    await page.getByTestId('inventory-borrow-btn').click()
    await expect(page.getByTestId('borrow-return-date-input')).toHaveValue(day(7))

    // A past date is refused and nothing is borrowed.
    await page.getByTestId('borrow-return-date-input').fill(day(-1))
    await page.getByTestId('borrow-item-submit-btn').click()
    await expect(page.getByTestId('borrow-item-error')).toHaveText(/cannot be in the past|niet in het verleden/)

    await page.getByTestId('borrow-return-date-input').fill(day(10))
    await page.getByTestId('borrow-item-submit-btn').click()
    await expect(page.getByTestId('borrow-item-modal')).toHaveCount(0)

    const row = page.getByTestId('inventory-item')
    await expect(row.getByTestId('inventory-item-status')).toHaveAttribute('data-status', 'borrowed')
    await expect(row.getByTestId('inventory-item-yours')).toBeVisible()
    await expect(row.getByTestId('inventory-item-return-date')).toBeVisible()
    await expect(row.getByTestId('inventory-borrow-btn')).toHaveCount(0)

    // Another member sees the new status and the stored return date.
    const list = await (await request.get(`/api/clubs/${club.id}/inventory`, { headers: auth(admin.token) })).json()
    expect(list[0].status).toBe('borrowed')
    expect(list[0].currentLoan.expectedReturnDate).toBe(day(10))
  })

  test('API: two members borrowing at the same moment: exactly one succeeds (TC-43-03)', async ({ request }) => {
    const { admin, member, club, item, auth } = await setUp(request, 'borrow-race')
    const url = `/api/clubs/${club.id}/inventory/${item.id}/borrow`

    const [first, second] = await Promise.all([
      request.post(url, { headers: auth(member.token), data: { expectedReturnDate: day(3) } }),
      request.post(url, { headers: auth(admin.token), data: { expectedReturnDate: day(4) } }),
    ])

    expect([first.status(), second.status()].sort()).toEqual([200, 409])
    const again = await request.post(url, { headers: auth(member.token), data: { expectedReturnDate: day(5) } })
    expect(again.status()).toBe(409)
  })

  test('API: past dates and other clubs are refused and change nothing (TC-43-04, TC-44-02)', async ({ request }) => {
    const { admin, club, item, auth } = await setUp(request, 'borrow-refused')
    const outsider = await registerAndLogin(request, 'borrow-outsider')
    const url = `/api/clubs/${club.id}/inventory/${item.id}/borrow`

    const past = await request.post(url, { headers: auth(admin.token), data: { expectedReturnDate: day(-3) } })
    expect(past.status()).toBe(400)
    const cross = await request.post(url, { headers: auth(outsider.token), data: { expectedReturnDate: day(3) } })
    expect(cross.status()).toBe(403)

    const list = await (await request.get(`/api/clubs/${club.id}/inventory`, { headers: auth(admin.token) })).json()
    expect(list[0].status).toBe('available')
    expect(list[0].currentLoan).toBeNull()
  })

  test('UI: other members see who has the item; available items show no borrower (TC-42-01, TC-42-02)', async ({ page, request }) => {
    const { admin, member, club, item, auth } = await setUp(request, 'borrower-ui')
    await request.post(`/api/clubs/${club.id}/inventory`, { headers: auth(admin.token), data: { name: 'Walkie-talkie' } })
    await request.patch('/api/auth/me', { headers: auth(member.token), data: { displayName: 'Sara Peeters' } })
    const borrowed = await request.post(`/api/clubs/${club.id}/inventory/${item.id}/borrow`, {
      headers: auth(member.token),
      data: { expectedReturnDate: day(4) },
    })
    expect(borrowed.status()).toBe(200)

    await page.goto('/#login')
    await page.fill('#email', admin.email)
    await page.fill('#password', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/My clubs|Mijn clubs/)
    await page.getByTestId(`enter-dashboard-${club.id}`).click()
    await page.getByTestId('sidebar-nav-inventory').click()

    const rows = page.getByTestId('inventory-item')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0).getByTestId('inventory-item-name')).toHaveText('Beamer')
    await expect(rows.nth(0).getByTestId('inventory-item-borrower')).toHaveText(/Sara Peeters/)
    await expect(rows.nth(1).getByTestId('inventory-item-borrower')).toHaveCount(0)
    await expect(rows.nth(1).getByTestId('inventory-borrow-btn')).toBeVisible()
  })

  test('UI: the borrower returns the item; it is Available again for everyone (TC-34-01, TC-34-02)', async ({ page, request }) => {
    const { admin, member, club, item, auth } = await setUp(request, 'return-ui')
    await request.post(`/api/clubs/${club.id}/inventory/${item.id}/borrow`, { headers: auth(member.token), data: { expectedReturnDate: day(3) } })

    await openInventory(page, member.email, club.id)
    const row = page.getByTestId('inventory-item')
    await expect(row.getByTestId('inventory-item-status')).toHaveAttribute('data-status', 'borrowed')
    await row.getByTestId('inventory-return-btn').click()

    await expect(row.getByTestId('inventory-item-status')).toHaveAttribute('data-status', 'available')
    await expect(row.getByTestId('inventory-return-btn')).toHaveCount(0)
    await expect(row.getByTestId('inventory-borrow-btn')).toBeVisible()
    await expect(row.getByTestId('inventory-item-last-return')).toBeVisible()

    const list = await (await request.get(`/api/clubs/${club.id}/inventory`, { headers: auth(admin.token) })).json()
    expect(list[0].status).toBe('available')
    // Returning again is refused without changes.
    const again = await request.post(`/api/clubs/${club.id}/inventory/${item.id}/return`, { headers: auth(member.token) })
    expect(again.status()).toBe(409)
  })

  test('UI and API: an admin returns an item for a member; other members cannot (TC-34-03)', async ({ page, request }) => {
    const { admin, member, club, item, auth } = await setUp(request, 'return-admin')
    const other = await registerAndLogin(request, 'return-admin-other')
    await request.post('/api/clubs/join', { headers: auth(other.token), data: { code: club.inviteCode } })
    await request.patch('/api/auth/me', { headers: auth(member.token), data: { displayName: 'Sara Peeters' } })
    await request.post(`/api/clubs/${club.id}/inventory/${item.id}/borrow`, { headers: auth(member.token), data: { expectedReturnDate: day(3) } })

    const refused = await request.post(`/api/clubs/${club.id}/inventory/${item.id}/return`, { headers: auth(other.token) })
    expect(refused.status()).toBe(403)

    await openInventory(page, admin.email, club.id)
    const row = page.getByTestId('inventory-item')
    await row.getByTestId('inventory-return-btn').click()
    await expect(row.getByTestId('inventory-item-status')).toHaveAttribute('data-status', 'available')
    await expect(row.getByTestId('inventory-item-last-return')).toContainText('Sara Peeters')
  })
})
