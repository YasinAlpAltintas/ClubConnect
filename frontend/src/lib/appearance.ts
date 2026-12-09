import { useSyncExternalStore } from 'react'

/** Accent presets (INC-55). 'default' keeps the accent of the chosen theme. Colours live in index.css. */
export const ACCENTS = ['default', 'indigo', 'blue', 'teal', 'green', 'orange', 'pink'] as const
export type Accent = (typeof ACCENTS)[number]

export const DENSITIES = ['comfortable', 'compact'] as const
export type Density = (typeof DENSITIES)[number]

export const ACCENT_STORAGE_KEY = 'clubconnect_accent'
export const DENSITY_STORAGE_KEY = 'clubconnect_density'

/** Swatch colour per accent, for the picker. Keep in step with index.css. */
export const ACCENT_SWATCHES: Record<Exclude<Accent, 'default'>, string> = {
  indigo: '#6266EE',
  blue: '#2C72E6',
  teal: '#00857A',
  green: '#18883A',
  orange: '#C95100',
  pink: '#D23984',
}

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    if (value && (allowed as readonly string[]).includes(value)) return value as T
  } catch {
    // Storage can be blocked; use the default.
  }
  return fallback
}

export function readAccent(): Accent {
  return readStored(ACCENT_STORAGE_KEY, ACCENTS, 'default')
}

export function readDensity(): Density {
  return readStored(DENSITY_STORAGE_KEY, DENSITIES, 'comfortable')
}

/** Puts accent and density on <html>; the defaults remove the attribute. */
export function applyAppearance(accent: Accent, density: Density) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (accent === 'default') root.removeAttribute('data-accent')
  else root.setAttribute('data-accent', accent)
  if (density === 'comfortable') root.removeAttribute('data-density')
  else root.setAttribute('data-density', density)
}

let state = { accent: 'default' as Accent, density: 'comfortable' as Density }
const listeners = new Set<() => void>()

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage errors; the choice still applies for this visit.
  }
}

function update(next: Partial<typeof state>) {
  state = { ...state, ...next }
  applyAppearance(state.accent, state.density)
  listeners.forEach((listener) => listener())
}

export function setAccent(accent: Accent) {
  store(ACCENT_STORAGE_KEY, accent)
  update({ accent })
}

export function setDensity(density: Density) {
  store(DENSITY_STORAGE_KEY, density)
  update({ density })
}

/** Reads storage and applies it (on start-up, and in tests). */
export function initAppearance() {
  state = { accent: readAccent(), density: readDensity() }
  applyAppearance(state.accent, state.density)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getSnapshot = () => state

/** The current accent and density and a way to listen for changes, for the account sync (INC-58). */
export const getAppearance = getSnapshot
export { subscribe as subscribeAppearance }

export function useAppearance() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return { ...current, setAccent, setDensity }
}
