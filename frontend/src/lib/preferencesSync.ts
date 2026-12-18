import i18n, { type SupportedLanguage } from '../i18n'
import { getMemberPreferences, updateMemberPreferences, type MemberPreferencesDto, type MemberPreferencesUpdate } from './api'
import {
  ACCENTS,
  DENSITIES,
  getAppearance,
  REDUCE_MOTION,
  setAccent,
  setDensity,
  setHighContrast,
  setReduceMotion,
  setTextSize,
  subscribeAppearance,
  TEXT_SIZES,
  type Appearance,
} from './appearance'
import { getThemeChoice, setThemeChoice, subscribeTheme, THEME_CHOICES, type ThemeChoice } from './useTheme'

/**
 * Keeps the device's preferences and the member's account in step (INC-58).
 *
 * - After login, the account's saved preferences are applied. An account that never saved any
 *   (updatedAtUtc is null) takes the device's current choices instead, so they are not lost.
 * - Every later change of theme, appearance (accent, density, reduce motion, text size, high contrast)
 *   or language is saved to the account.
 * - If saving fails, the change is undone and onError is called.
 */

interface Synced extends Appearance {
  theme: ThemeChoice
  language: SupportedLanguage
}

const APPEARANCE_KEYS = ['accent', 'density', 'reduceMotion', 'textSize', 'highContrast'] as const

const LANGUAGES: readonly SupportedLanguage[] = ['en', 'nl-BE']
const LOAD_TIMEOUT_MS = 2500
const SAVE_DELAY_MS = 150

function currentLanguage(): SupportedLanguage {
  return (LANGUAGES as readonly string[]).includes(i18n.language) ? (i18n.language as SupportedLanguage) : 'en'
}

function readDevice(): Synced {
  return { ...getAppearance(), theme: getThemeChoice(), language: currentLanguage() }
}

function fromAccount(prefs: MemberPreferencesDto, device: Synced): Synced {
  const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
    value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
  return {
    theme: pick(prefs.theme, THEME_CHOICES, device.theme),
    accent: pick(prefs.accent, ACCENTS, device.accent),
    density: pick(prefs.density, DENSITIES, device.density),
    reduceMotion: pick(prefs.reduceMotion, REDUCE_MOTION, device.reduceMotion),
    textSize: pick(prefs.textSize, TEXT_SIZES, device.textSize),
    highContrast: typeof prefs.highContrast === 'boolean' ? prefs.highContrast : device.highContrast,
    language: pick(prefs.language, LANGUAGES, device.language),
  }
}

function applyToDevice(values: Synced) {
  const device = readDevice()
  if (device.theme !== values.theme) setThemeChoice(values.theme)
  if (device.accent !== values.accent) setAccent(values.accent)
  if (device.density !== values.density) setDensity(values.density)
  if (device.reduceMotion !== values.reduceMotion) setReduceMotion(values.reduceMotion)
  if (device.textSize !== values.textSize) setTextSize(values.textSize)
  if (device.highContrast !== values.highContrast) setHighContrast(values.highContrast)
  if (device.language !== values.language) void i18n.changeLanguage(values.language)
}

function changes(from: Synced, to: Synced): MemberPreferencesUpdate {
  const update: MemberPreferencesUpdate = {}
  if (from.theme !== to.theme) update.theme = to.theme
  for (const key of APPEARANCE_KEYS) {
    if (from[key] !== to[key]) Object.assign(update, { [key]: to[key] })
  }
  if (from.language !== to.language) update.language = to.language
  return update
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

/**
 * Loads the account's preferences and applies them (or seeds a fresh account with the device's
 * choices). Returns what the account now holds, or null when the account could not be reached.
 */
export async function loadAccountPreferences(token: string): Promise<Synced | null> {
  try {
    const prefs = await withTimeout(getMemberPreferences(token), LOAD_TIMEOUT_MS)
    const device = readDevice()
    if (prefs.updatedAtUtc === null) {
      await updateMemberPreferences(token, { ...device })
      return device
    }
    const values = fromAccount(prefs, device)
    applyToDevice(values)
    return values
  } catch {
    // Offline or a server problem: keep the device's choices.
    return null
  }
}

/**
 * Starts saving changes to the account. Returns a function that stops it.
 *
 * Saves run one after another, in one queue that starts with loading the account: a change made
 * while the account is still loading waits instead of being dropped, and an older request (for
 * example the first save of a fresh account) can never arrive after a newer one and undo it. On a
 * fast server this made no difference; on a slower one the theme sometimes fell back to "system".
 */
export function startPreferencesSync(token: string, onError: () => void): () => void {
  let saved: Synced | null = null
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  // Everything that talks to the account, in order. Loading comes first.
  let queue: Promise<void> = loadAccountPreferences(token).then((values) => {
    if (!stopped) saved = values ?? readDevice()
  })

  /** keepalive lets the request finish when the page is being closed or reloaded. */
  async function send(keepalive: boolean) {
    if (stopped || saved === null) return
    // What to send is decided now, when it is this save's turn: the latest choices on the device.
    const target = readDevice()
    const update = changes(saved, target)
    if (Object.keys(update).length === 0) return
    const before = saved
    saved = target
    try {
      if (keepalive) await updateMemberPreferences(token, update, (input, init) => fetch(input, { ...init, keepalive: true }))
      else await updateMemberPreferences(token, update)
    } catch {
      if (stopped) return
      // Undo on the device; the listeners then see no difference, so nothing is sent again.
      saved = before
      applyToDevice(before)
      onError()
    }
  }

  function save(keepalive = false) {
    queue = queue.then(() => send(keepalive))
    return queue
  }

  function onChange() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void save()
    }, SAVE_DELAY_MS)
  }

  // A change made just before a reload must not be lost: send it right away.
  function onPageHide() {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    // Right away, not after the queue: the page may be gone before the queue gets its turn.
    void send(true)
  }
  window.addEventListener('pagehide', onPageHide)

  const unsubscribeTheme = subscribeTheme(onChange)
  const unsubscribeAppearance = subscribeAppearance(onChange)
  i18n.on('languageChanged', onChange)

  return () => {
    stopped = true
    clearTimeout(timer)
    unsubscribeTheme()
    unsubscribeAppearance()
    i18n.off('languageChanged', onChange)
    window.removeEventListener('pagehide', onPageHide)
  }
}
