// Takes full-page screenshots of every main screen, per theme, using mocked API data.
// No backend or database is needed: all /api calls are answered by Playwright.
//
// Usage (with the Vite dev server running on http://localhost:5173):
//   node tools/ui-screenshots.mjs <label> [theme ...]
// Example:
//   node tools/ui-screenshots.mjs before dark light
// Output: screenshots/<label>/<theme>-<screen>.png  (git-ignored)

import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const BASE_URL = process.env.SCREENSHOT_BASE_URL || 'http://localhost:5173'
const [label = 'current', ...themeArgs] = process.argv.slice(2)
const themes = themeArgs.length ? themeArgs : ['dark', 'light']
const outDir = path.resolve('screenshots', label)

// ---------------------------------------------------------------------------
// Mock data
// ---------------------------------------------------------------------------
const MEMBER = { memberId: 'm-1', email: 'alex@example.com', displayName: 'Alex Janssens' }

const base64Url = (obj) =>
  Buffer.from(JSON.stringify(obj)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

const TOKEN = [
  base64Url({ alg: 'none', typ: 'JWT' }),
  base64Url({ sub: MEMBER.memberId, email: MEMBER.email, name: MEMBER.displayName, exp: 4102444800 }),
  'sig',
].join('.')

const CLUBS = [
  {
    id: 'club-1',
    name: 'Leuven Robotics Club',
    description: 'Building robots, competing in student challenges and hosting weekly workshops.',
    role: 'Club Admin',
    inviteCode: '482913',
  },
  { id: 'club-2', name: 'Chess Society', description: 'Casual and competitive chess every Thursday.', role: 'Club Member' },
]

const MEMBERS = [
  { memberId: 'm-1', displayName: 'Alex Janssens', email: 'alex@example.com', role: 'Club Admin', joinedAtUtc: '2026-09-01T10:00:00Z' },
  { memberId: 'm-2', displayName: 'Sara Peeters', email: 'sara@example.com', role: 'Club Admin', joinedAtUtc: '2026-09-03T10:00:00Z' },
  { memberId: 'm-3', displayName: '', email: 'tom@example.com', role: 'Club Member', joinedAtUtc: '2026-10-12T10:00:00Z' },
  { memberId: 'm-4', displayName: 'Lena Maes', email: 'lena@example.com', role: 'Club Member', joinedAtUtc: '2026-11-02T10:00:00Z' },
]

function eventsForCurrentMonth() {
  const now = new Date()
  const at = (day, hour) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day, hour)).toISOString()
  const event = (id, title, day, hour, extra = {}) => ({
    id,
    clubId: 'club-1',
    title,
    description: 'Bring your laptop and a charged battery pack.',
    location: 'Lab 2, Campus Arenberg',
    startTimeUtc: at(day, hour),
    endTimeUtc: at(day, hour + 2),
    createdByMemberId: 'm-1',
    createdAtUtc: at(1, 8),
    attendeeCount: 0,
    isAttending: false,
    attendees: [],
    ...extra,
  })
  return [
    event('e-1', 'Weekly Robotics Workshop', 4, 17),
    event('e-2', 'Line-follower Challenge', 12, 14, {
      attendeeCount: 2,
      isAttending: true,
      attendees: [
        { memberId: 'm-1', displayName: 'Alex Janssens', email: 'alex@example.com', rsvpAtUtc: at(2, 9) },
        { memberId: 'm-2', displayName: 'Sara Peeters', email: 'sara@example.com', rsvpAtUtc: at(3, 9) },
      ],
    }),
    event('e-3', 'Board Meeting', 12, 18),
    event('e-4', 'Demo Day', 21, 13),
  ]
}

const TASKS = [
  { id: 't-1', clubId: 'club-1', title: 'Book the sports hall', description: 'Reserve the main hall for the demo day on Friday afternoon.', status: 'todo', assigneeMemberId: 'm-2', assigneeDisplayName: 'Sara Peeters', createdAtUtc: '2026-11-01T10:00:00Z' },
  { id: 't-2', clubId: 'club-1', title: 'Order new servo motors', description: null, status: 'todo', assigneeMemberId: null, assigneeDisplayName: null, createdAtUtc: '2026-11-02T10:00:00Z' },
  { id: 't-3', clubId: 'club-1', title: 'Update sponsor deck', description: 'Add photos from the last competition.', status: 'in_progress', assigneeMemberId: 'm-1', assigneeDisplayName: 'Alex Janssens', createdAtUtc: '2026-11-03T10:00:00Z' },
  { id: 't-4', clubId: 'club-1', title: 'Send November newsletter', description: null, status: 'done', assigneeMemberId: 'm-4', assigneeDisplayName: 'Lena Maes', createdAtUtc: '2026-11-04T10:00:00Z' },
]

function mockApi(route) {
  const url = new URL(route.request().url())
  const p = url.pathname
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  if (p === '/api/auth/me') return json({ ...MEMBER, token: TOKEN })
  if (p === '/api/auth/me/clubs') return json(CLUBS)
  if (p === '/api/auth/check-email') return json({ email: url.searchParams.get('email'), exists: false })

  const clubMatch = p.match(/^\/api\/clubs\/([^/]+)(?:\/(members|events|tasks))?$/)
  if (clubMatch) {
    const [, clubId, sub] = clubMatch
    const club = CLUBS.find((c) => c.id === clubId)
    if (!club) return json({ error: 'not_found' }, 404)
    if (!sub) return json(club)
    if (sub === 'members') return json(MEMBERS)
    if (sub === 'events') return json(eventsForCurrentMonth())
    if (sub === 'tasks') return json(TASKS)
  }
  return json({ error: 'not_mocked', path: p }, 404)
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------
const SCREENS = [
  { name: 'register', hash: '#register', loggedIn: false, ready: '#email' },
  { name: 'login', hash: '#login', loggedIn: false, ready: '#email' },
  { name: 'lobby', hash: '#lobby', ready: '[data-testid^="enter-dashboard-"]' },
  { name: 'dashboard', hash: '#dashboard/club-1', ready: '[data-testid="dashboard-club-name"]' },
  { name: 'members', hash: '#dashboard/club-1/members', ready: '[data-testid="members-page-heading"]' },
  { name: 'calendar', hash: '#dashboard/club-1/calendar', ready: '[data-testid="calendar-grid"]' },
  {
    name: 'calendar-event-modal',
    hash: '#dashboard/club-1/calendar',
    ready: '[data-testid="calendar-grid"]',
    action: async (page) => {
      await page.getByText('Line-follower Challenge').first().click()
      await page.waitForTimeout(300)
    },
  },
  { name: 'tasks', hash: '#dashboard/club-1/tasks', ready: '[data-testid="kanban-board"]' },
]

async function run() {
  await mkdir(outDir, { recursive: true })
  // GPU rendering: headless Chromium's software renderer paints backdrop-filter
  // (the glass header) together with semi-transparent layers in wrong colours.
  const browser = await chromium.launch({
    args: ['--enable-gpu', '--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  })

  for (const theme of themes) {
    for (const screen of SCREENS) {
      const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' })
      const page = await context.newPage()
      await page.route('**/api/**', mockApi)
      await page.addInitScript(
        ({ token, theme, loggedIn }) => {
          localStorage.setItem('clubconnect_theme', theme)
          localStorage.setItem('i18nextLng', 'en')
          if (loggedIn) localStorage.setItem('clubconnect_token', token)
          else localStorage.removeItem('clubconnect_token')
        },
        { token: TOKEN, theme, loggedIn: screen.loggedIn !== false },
      )

      await page.goto(`${BASE_URL}/${screen.hash}`)
      try {
        await page.waitForSelector(screen.ready, { timeout: 10000 })
        if (screen.action) await screen.action(page)
        await page.waitForTimeout(200)
        const file = path.join(outDir, `${theme}-${screen.name}.png`)
        await page.screenshot({ path: file, fullPage: true })
        console.log(`saved ${path.relative(process.cwd(), file)}`)
      } catch (err) {
        console.error(`FAILED ${theme}-${screen.name}: ${err.message.split('\n')[0]}`)
      }
      await context.close()
    }
  }

  await browser.close()
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
