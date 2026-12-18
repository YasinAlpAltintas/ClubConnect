import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { getAppearance, initAppearance, setAccent, setHighContrast } from './appearance'
import { loadAccountPreferences, startPreferencesSync } from './preferencesSync'
import { getThemeChoice, initTheme, setThemeChoice, THEME_STORAGE_KEY } from './useTheme'

vi.mock('./api', () => ({
  getMemberPreferences: vi.fn(),
  updateMemberPreferences: vi.fn(),
}))
import { getMemberPreferences, updateMemberPreferences, type MemberPreferencesDto } from './api'

const mockedGet = vi.mocked(getMemberPreferences)
const mockedUpdate = vi.mocked(updateMemberPreferences)

const account = (over: Partial<MemberPreferencesDto> = {}): MemberPreferencesDto => ({
  theme: 'system',
  accent: 'default',
  density: 'comfortable',
  reduceMotion: 'system',
  textSize: 'default',
  highContrast: false,
  language: null,
  updatedAtUtc: null,
  ...over,
})

/** Lets pending promise callbacks run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('preferences sync (INC-58)', () => {
  // Every started sync is stopped after its test, even when the test fails.
  const running: (() => void)[] = []
  const start = (onError: () => void): (() => void) => {
    const stop = startPreferencesSync('token', onError)
    running.push(stop)
    return stop
  }
  beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()
    localStorage.setItem(THEME_STORAGE_KEY, 'aurora-dark')
    initTheme()
    initAppearance()
    await i18n.changeLanguage('en')
    mockedUpdate.mockImplementation(async () => account())
  })

  afterEach(async () => {
    running.splice(0).forEach((stop) => stop())
    vi.useRealTimers()
    await i18n.changeLanguage('en')
  })

  it('a fresh account takes the choices of this device', async () => {
    setThemeChoice('sunset')
    mockedGet.mockResolvedValue(account())

    const result = await loadAccountPreferences('token')

    expect(mockedUpdate).toHaveBeenCalledWith('token', {
      theme: 'sunset',
      accent: 'default',
      density: 'comfortable',
      reduceMotion: 'system',
      textSize: 'default',
      highContrast: false,
      language: 'en',
    })
    expect(result?.theme).toBe('sunset')
    expect(getThemeChoice()).toBe('sunset')
  })

  it('saved account preferences are applied to this device', async () => {
    mockedGet.mockResolvedValue(
      account({ theme: 'forest', accent: 'teal', density: 'compact', language: 'nl-BE', updatedAtUtc: '2026-12-09T10:00:00Z' }),
    )

    await loadAccountPreferences('token')

    expect(getThemeChoice()).toBe('forest')
    expect(getAppearance()).toMatchObject({ accent: 'teal', density: 'compact' })
    expect(i18n.language).toBe('nl-BE')
    expect(mockedUpdate).not.toHaveBeenCalled()
  })

  it('applies and saves reduce motion, text size and high contrast (INC-56)', async () => {
    mockedGet.mockResolvedValue(
      account({ reduceMotion: 'on', textSize: 'x-large', highContrast: true, updatedAtUtc: '2026-12-10T10:00:00Z' }),
    )
    const stop = start(vi.fn())
    await vi.waitFor(() => expect(getAppearance()).toMatchObject({ reduceMotion: 'on', textSize: 'x-large', highContrast: true }))
    expect(document.documentElement.getAttribute('data-motion')).toBe('reduce')
    expect(document.documentElement.getAttribute('data-text-size')).toBe('x-large')
    expect(document.documentElement.getAttribute('data-contrast')).toBe('high')

    setHighContrast(false)
    await vi.waitFor(() => expect(mockedUpdate).toHaveBeenCalledWith('token', { highContrast: false }))
    stop()
  })

  it('keeps the device choices when the account cannot be reached', async () => {
    mockedGet.mockRejectedValue(new Error('offline'))
    expect(await loadAccountPreferences('token')).toBeNull()
    expect(getThemeChoice()).toBe('aurora-dark')
  })

  it('saves a change to the account', async () => {
    mockedGet.mockResolvedValue(account({ theme: 'aurora-dark', updatedAtUtc: '2026-12-09T10:00:00Z' }))
    const stop = start(vi.fn())
    await flush()

    setAccent('pink')
    await vi.waitFor(() => expect(mockedUpdate).toHaveBeenCalledWith('token', { accent: 'pink' }))
    stop()
  })

  it('sends a pending change at once when the page is closed or reloaded', async () => {
    mockedGet.mockResolvedValue(account({ theme: 'aurora-dark', updatedAtUtc: '2026-12-09T10:00:00Z' }))
    const stop = start(vi.fn())
    await flush()

    setAccent('blue')
    window.dispatchEvent(new Event('pagehide'))
    expect(mockedUpdate).toHaveBeenCalledTimes(1)
    expect(mockedUpdate.mock.calls[0][1]).toEqual({ accent: 'blue' })
    expect(typeof mockedUpdate.mock.calls[0][2]).toBe('function')
    stop()
  })

  it('undoes the change and reports an error when saving fails', async () => {
    mockedGet.mockResolvedValue(account({ theme: 'aurora-dark', updatedAtUtc: '2026-12-09T10:00:00Z' }))
    mockedUpdate.mockRejectedValue(new Error('500'))
    const onError = vi.fn()
    const stop = start(onError)
    await flush()

    setThemeChoice('midnight')
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1))
    expect(getThemeChoice()).toBe('aurora-dark')
    // Undoing does not send another save.
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(mockedUpdate).toHaveBeenCalledTimes(1)
    stop()
  })

  it('on a slow server, a change made while the account loads is not lost or overwritten (NON-PROD race)', async () => {
    // A fresh account: loading first saves this device's choices, and that request is slow.
    mockedGet.mockResolvedValue(account())
    let finishSeed: () => void = () => {}
    let active = 0
    let overlapped = false
    mockedUpdate.mockImplementation(async (_token, update) => {
      active += 1
      if (active > 1) overlapped = true
      if ('density' in update && 'reduceMotion' in update) {
        await new Promise<void>((resolve) => (finishSeed = resolve))
      }
      active -= 1
      return account()
    })
    start(vi.fn())
    await flush()

    // The member changes the theme while the first save is still on its way.
    setThemeChoice('forest')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(mockedUpdate).toHaveBeenCalledTimes(1)

    finishSeed()
    await vi.waitFor(() => expect(mockedUpdate).toHaveBeenCalledTimes(2))
    // Sent after the first save finished, never at the same time, and with the new theme.
    expect(overlapped).toBe(false)
    expect(mockedUpdate.mock.calls[1][1]).toEqual({ theme: 'forest' })
  })
})
