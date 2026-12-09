import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import {
  useTheme,
  applyTheme,
  initTheme,
  readThemeChoice,
  resolveTheme,
  setThemeChoice,
  THEME_STORAGE_KEY,
} from './useTheme'

type Listener = () => void

/** A fake prefers-color-scheme query whose value can be changed during a test. */
function mockSystemTheme(initialLight: boolean) {
  const listeners = new Set<Listener>()
  const query = {
    matches: initialLight,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  }
  // jsdom has no matchMedia; define it for this test.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => query as unknown as MediaQueryList),
  })
  return {
    set(light: boolean) {
      query.matches = light
      listeners.forEach((l) => l())
    },
  }
}

const html = () => document.documentElement

describe('useTheme (INC-51)', () => {
  beforeEach(() => {
    localStorage.clear()
    html().className = ''
    html().removeAttribute('data-theme')
    mockSystemTheme(false)
    initTheme()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('follows the system setting when nothing is stored', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.choice).toBe('system')
    expect(result.current.theme).toBe('aurora-dark')
    expect(html()).toHaveAttribute('data-theme', 'aurora-dark')
    expect(html().classList.contains('dark')).toBe(true)
  })

  it('carries over the old dark and light values', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    expect(readThemeChoice()).toBe('aurora-light')
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    expect(readThemeChoice()).toBe('aurora-dark')
  })

  it('ignores an unknown stored value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'neon')
    expect(readThemeChoice()).toBe('system')
  })

  it.each(['aurora-dark', 'aurora-light', 'midnight', 'sunset', 'forest'] as const)(
    'applies %s instantly and stores it',
    (id) => {
      const { result } = renderHook(() => useTheme())
      act(() => result.current.setChoice(id))
      expect(result.current.theme).toBe(id)
      expect(html()).toHaveAttribute('data-theme', id)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(id)
    },
  )

  it('marks Aurora Light and Sunset as light themes', () => {
    applyTheme('sunset')
    expect(html().classList.contains('theme-light')).toBe(true)
    expect(html().classList.contains('dark')).toBe(false)
    applyTheme('forest')
    expect(html().classList.contains('theme-light')).toBe(false)
    expect(html().classList.contains('dark')).toBe(true)
  })

  it('updates live when the system setting changes, only while System is chosen', () => {
    const system = mockSystemTheme(false)
    initTheme()
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('aurora-dark')

    act(() => system.set(true))
    expect(result.current.theme).toBe('aurora-light')
    expect(html()).toHaveAttribute('data-theme', 'aurora-light')

    act(() => result.current.setChoice('midnight'))
    act(() => system.set(false))
    expect(result.current.theme).toBe('midnight')
  })

  it('keeps every hook in step', () => {
    const a = renderHook(() => useTheme())
    const b = renderHook(() => useTheme())
    act(() => setThemeChoice('forest'))
    expect(a.result.current.theme).toBe('forest')
    expect(b.result.current.theme).toBe('forest')
  })

  it('the quick toggle switches between Aurora Dark and Aurora Light', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setChoice('midnight'))
    act(() => result.current.toggleTheme())
    expect(result.current.theme).toBe('aurora-light')
    act(() => result.current.toggleTheme())
    expect(result.current.theme).toBe('aurora-dark')
  })

  it('resolveTheme maps System to the OS setting', () => {
    expect(resolveTheme('system', true)).toBe('aurora-light')
    expect(resolveTheme('system', false)).toBe('aurora-dark')
    expect(resolveTheme('sunset', false)).toBe('sunset')
  })
})
