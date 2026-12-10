import { useSyncExternalStore } from 'react'

/** Accent presets (INC-55). 'default' keeps the accent of the chosen theme. Colours live in index.css. */
export const ACCENTS = ['default', 'indigo', 'blue', 'teal', 'green', 'orange', 'pink'] as const
export type Accent = (typeof ACCENTS)[number]

export const DENSITIES = ['comfortable', 'compact'] as const
export type Density = (typeof DENSITIES)[number]

/** Reduce motion (INC-56): follow the device, always reduce ('on') or never reduce ('off'). */
export const REDUCE_MOTION = ['system', 'on', 'off'] as const
export type ReduceMotion = (typeof REDUCE_MOTION)[number]

/** Text size (INC-56): scales the root font size, so everything sized in rem grows with it. */
export const TEXT_SIZES = ['default', 'large', 'x-large'] as const
export type TextSize = (typeof TEXT_SIZES)[number]

export const ACCENT_STORAGE_KEY = 'clubconnect_accent'
export const DENSITY_STORAGE_KEY = 'clubconnect_density'
export const REDUCE_MOTION_STORAGE_KEY = 'clubconnect_reduce_motion'
export const TEXT_SIZE_STORAGE_KEY = 'clubconnect_text_size'
export const HIGH_CONTRAST_STORAGE_KEY = 'clubconnect_high_contrast'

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

export function readReduceMotion(): ReduceMotion {
  return readStored(REDUCE_MOTION_STORAGE_KEY, REDUCE_MOTION, 'system')
}

export function readTextSize(): TextSize {
  return readStored(TEXT_SIZE_STORAGE_KEY, TEXT_SIZES, 'default')
}

export function readHighContrast(): boolean {
  return readStored(HIGH_CONTRAST_STORAGE_KEY, ['true', 'false'] as const, 'false') === 'true'
}

export interface Appearance {
  accent: Accent
  density: Density
  reduceMotion: ReduceMotion
  textSize: TextSize
  highContrast: boolean
}

export const DEFAULT_APPEARANCE: Appearance = {
  accent: 'default',
  density: 'comfortable',
  reduceMotion: 'system',
  textSize: 'default',
  highContrast: false,
}

function setOrRemove(root: HTMLElement, name: string, value: string | null) {
  if (value === null) root.removeAttribute(name)
  else root.setAttribute(name, value)
}

/**
 * Puts the appearance on <html> as data attributes; defaults remove the attribute. Keep in step with
 * the start-up script in index.html. data-motion is 'reduce' (On) or 'full' (Off); System leaves it
 * to the prefers-reduced-motion media query.
 */
export function applyAppearance(a: Appearance) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  setOrRemove(root, 'data-accent', a.accent === 'default' ? null : a.accent)
  setOrRemove(root, 'data-density', a.density === 'comfortable' ? null : a.density)
  setOrRemove(root, 'data-motion', a.reduceMotion === 'on' ? 'reduce' : a.reduceMotion === 'off' ? 'full' : null)
  setOrRemove(root, 'data-text-size', a.textSize === 'default' ? null : a.textSize)
  setOrRemove(root, 'data-contrast', a.highContrast ? 'high' : null)
}

let state: Appearance = { ...DEFAULT_APPEARANCE }
const listeners = new Set<() => void>()

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage errors; the choice still applies for this visit.
  }
}

function update(next: Partial<Appearance>) {
  state = { ...state, ...next }
  applyAppearance(state)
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

export function setReduceMotion(reduceMotion: ReduceMotion) {
  store(REDUCE_MOTION_STORAGE_KEY, reduceMotion)
  update({ reduceMotion })
}

export function setTextSize(textSize: TextSize) {
  store(TEXT_SIZE_STORAGE_KEY, textSize)
  update({ textSize })
}

export function setHighContrast(highContrast: boolean) {
  store(HIGH_CONTRAST_STORAGE_KEY, String(highContrast))
  update({ highContrast })
}

/** Reads storage and applies it (on start-up, and in tests). */
export function initAppearance() {
  state = {
    accent: readAccent(),
    density: readDensity(),
    reduceMotion: readReduceMotion(),
    textSize: readTextSize(),
    highContrast: readHighContrast(),
  }
  applyAppearance(state)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getSnapshot = () => state

/** The current appearance and a way to listen for changes, for the account sync (INC-58). */
export const getAppearance = getSnapshot
export { subscribe as subscribeAppearance }

export function useAppearance() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return { ...current, setAccent, setDensity, setReduceMotion, setTextSize, setHighContrast }
}
