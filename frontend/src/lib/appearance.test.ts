import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  ACCENT_STORAGE_KEY,
  DENSITY_STORAGE_KEY,
  initAppearance,
  readAccent,
  readDensity,
  useAppearance,
} from './appearance'

const html = () => document.documentElement

describe('appearance store (INC-55)', () => {
  beforeEach(() => {
    localStorage.clear()
    html().removeAttribute('data-accent')
    html().removeAttribute('data-density')
    initAppearance()
  })

  it('defaults to the theme accent and comfortable density, with no attributes', () => {
    const { result } = renderHook(() => useAppearance())
    expect(result.current.accent).toBe('default')
    expect(result.current.density).toBe('comfortable')
    expect(html()).not.toHaveAttribute('data-accent')
    expect(html()).not.toHaveAttribute('data-density')
  })

  it('applies and stores an accent, and default removes it again', () => {
    const { result } = renderHook(() => useAppearance())
    act(() => result.current.setAccent('teal'))
    expect(html()).toHaveAttribute('data-accent', 'teal')
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('teal')
    expect(result.current.accent).toBe('teal')

    act(() => result.current.setAccent('default'))
    expect(html()).not.toHaveAttribute('data-accent')
  })

  it('applies and stores compact density', () => {
    const { result } = renderHook(() => useAppearance())
    act(() => result.current.setDensity('compact'))
    expect(html()).toHaveAttribute('data-density', 'compact')
    expect(localStorage.getItem(DENSITY_STORAGE_KEY)).toBe('compact')
  })

  it('ignores unknown stored values', () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, 'neon')
    localStorage.setItem(DENSITY_STORAGE_KEY, 'tiny')
    expect(readAccent()).toBe('default')
    expect(readDensity()).toBe('comfortable')
  })

  it('restores stored choices on start-up', () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, 'orange')
    localStorage.setItem(DENSITY_STORAGE_KEY, 'compact')
    initAppearance()
    expect(html()).toHaveAttribute('data-accent', 'orange')
    expect(html()).toHaveAttribute('data-density', 'compact')
  })
})
