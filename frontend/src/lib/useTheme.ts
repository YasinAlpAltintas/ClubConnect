import { useSyncExternalStore } from 'react'

/** The five themes (INC-51). Their colours live in index.css as [data-theme='<id>'] blocks. */
export const THEME_IDS = ['aurora-dark', 'aurora-light', 'midnight', 'sunset', 'forest'] as const
export type ThemeId = (typeof THEME_IDS)[number]

/** What the user picks: a theme, or 'system' to follow the OS light/dark setting. */
export type ThemeChoice = ThemeId | 'system'
export const THEME_CHOICES: readonly ThemeChoice[] = ['system', ...THEME_IDS]

export const THEME_STORAGE_KEY = 'clubconnect_theme'

const LIGHT_THEMES: ReadonlySet<ThemeId> = new Set(['aurora-light', 'sunset'])
const LIGHT_QUERY = '(prefers-color-scheme: light)'

export function isLightTheme(theme: ThemeId): boolean {
  return LIGHT_THEMES.has(theme)
}

/** Reads the stored choice. The old values 'dark' and 'light' become Aurora Dark and Aurora Light. */
export function readThemeChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'dark') return 'aurora-dark'
    if (stored === 'light') return 'aurora-light'
    if (stored && (THEME_CHOICES as readonly string[]).includes(stored)) return stored as ThemeChoice
  } catch {
    // Storage can be blocked; fall back to the system setting.
  }
  return 'system'
}

function systemPrefersLight(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(LIGHT_QUERY).matches
  } catch {
    return false
  }
}

/** The theme that is shown for a choice: 'system' becomes Aurora Light or Aurora Dark. */
export function resolveTheme(choice: ThemeChoice, prefersLight = systemPrefersLight()): ThemeId {
  if (choice !== 'system') return choice
  return prefersLight ? 'aurora-light' : 'aurora-dark'
}

/** Puts a theme on <html>. The classes 'dark' and 'theme-light' stay for code that checks light vs dark. */
export function applyTheme(theme: ThemeId) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const light = isLightTheme(theme)
  root.setAttribute('data-theme', theme)
  root.classList.toggle('theme-light', light)
  root.classList.toggle('dark', !light)
}

// One shared store, so every theme control on the page shows the same choice.
let currentChoice: ThemeChoice = typeof window === 'undefined' ? 'system' : readThemeChoice()
const listeners = new Set<() => void>()

function emit() {
  applyTheme(resolveTheme(currentChoice))
  listeners.forEach((listener) => listener())
}

export function setThemeChoice(choice: ThemeChoice) {
  currentChoice = choice
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice)
  } catch {
    // Ignore storage errors; the choice still applies for this visit.
  }
  emit()
}

/** Re-reads storage (on start-up, and in tests) and applies the theme. */
export function initTheme() {
  currentChoice = readThemeChoice()
  applyTheme(resolveTheme(currentChoice))
}

let mediaQuery: MediaQueryList | null = null
function onSystemChange() {
  if (currentChoice === 'system') emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!mediaQuery && typeof window !== 'undefined' && window.matchMedia) {
    mediaQuery = window.matchMedia(LIGHT_QUERY)
    mediaQuery.addEventListener?.('change', onSystemChange)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && mediaQuery) {
      mediaQuery.removeEventListener?.('change', onSystemChange)
      mediaQuery = null
    }
  }
}

/** The current choice and a way to listen for changes, for the account sync (INC-58). */
export function getThemeChoice(): ThemeChoice {
  return currentChoice
}
export { subscribe as subscribeTheme }

function getSnapshot(): string {
  // Choice and resolved theme together, so a system change re-renders 'system' users.
  return `${currentChoice}|${resolveTheme(currentChoice)}`
}

export function useTheme() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => 'system|aurora-dark')
  const [choice, theme] = snapshot.split('|') as [ThemeChoice, ThemeId]
  const isDark = !isLightTheme(theme)

  /** The quick toggle: dark themes go to Aurora Light, light themes to Aurora Dark. */
  const toggleTheme = () => setThemeChoice(isDark ? 'aurora-light' : 'aurora-dark')

  return { choice, theme, isDark, setChoice: setThemeChoice, toggleTheme }
}
