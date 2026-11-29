import { useCallback, useEffect, useState } from 'react'

export type ThemePreference = 'dark' | 'light' | 'system'
export type FontChoice = 'geist' | 'instrument' | 'newsreader' | 'system'
export type AccentChoice = 'teal' | 'amber' | 'violet' | 'rose' | 'blue'

export interface Appearance {
  theme: ThemePreference
  font: FontChoice
  accent: AccentChoice
  reduceMotion: boolean
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: 'dark',
  font: 'geist',
  accent: 'teal',
  reduceMotion: false,
}

const STORAGE_KEY = 'lodestar-appearance'
const LEGACY_THEME_KEY = 'lodestar-theme'

function isTheme(value: unknown): value is ThemePreference {
  return value === 'dark' || value === 'light' || value === 'system'
}

function isFont(value: unknown): value is FontChoice {
  return value === 'geist' || value === 'instrument' || value === 'newsreader' || value === 'system'
}

function isAccent(value: unknown): value is AccentChoice {
  return value === 'teal' || value === 'amber' || value === 'violet' || value === 'rose' || value === 'blue'
}

export function readAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      return {
        theme: isTheme(parsed.theme) ? parsed.theme : DEFAULT_APPEARANCE.theme,
        font: isFont(parsed.font) ? parsed.font : DEFAULT_APPEARANCE.font,
        accent: isAccent(parsed.accent) ? parsed.accent : DEFAULT_APPEARANCE.accent,
        reduceMotion: parsed.reduceMotion === true,
      }
    }
    const legacy = localStorage.getItem(LEGACY_THEME_KEY)
    if (legacy === 'light' || legacy === 'dark') {
      return { ...DEFAULT_APPEARANCE, theme: legacy }
    }
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
  return DEFAULT_APPEARANCE
}

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : true
}

function apply(appearance: Appearance, effectiveTheme: 'dark' | 'light'): void {
  const root = document.documentElement
  root.dataset.theme = effectiveTheme
  root.dataset.font = appearance.font
  root.dataset.accent = appearance.accent
  root.dataset.motion = appearance.reduceMotion ? 'reduced' : 'full'
  root.style.colorScheme = effectiveTheme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', effectiveTheme === 'light' ? '#f7f4ed' : '#0b0e11')
}

export function useAppearance(): {
  appearance: Appearance
  effectiveTheme: 'dark' | 'light'
  setTheme: (theme: ThemePreference) => void
  setFont: (font: FontChoice) => void
  setAccent: (accent: AccentChoice) => void
  setReduceMotion: (reduce: boolean) => void
  toggleTheme: () => void
  reset: () => void
} {
  const [appearance, setAppearance] = useState<Appearance>(readAppearance)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent): void => setSystemDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const effectiveTheme: 'dark' | 'light' =
    appearance.theme === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : appearance.theme

  useEffect(() => {
    apply(appearance, effectiveTheme)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance))
      localStorage.setItem(LEGACY_THEME_KEY, effectiveTheme)
    } catch {
      // The visual change still applies for this session.
    }
  }, [appearance, effectiveTheme])

  const setTheme = useCallback((theme: ThemePreference) => {
    setAppearance((value) => ({ ...value, theme }))
  }, [])

  const setFont = useCallback((font: FontChoice) => {
    setAppearance((value) => ({ ...value, font }))
  }, [])

  const setAccent = useCallback((accent: AccentChoice) => {
    setAppearance((value) => ({ ...value, accent }))
  }, [])

  const setReduceMotion = useCallback((reduceMotion: boolean) => {
    setAppearance((value) => ({ ...value, reduceMotion }))
  }, [])

  const toggleTheme = useCallback(() => {
    setAppearance((value) => ({
      ...value,
      theme: effectiveTheme === 'dark' ? 'light' : 'dark',
    }))
  }, [effectiveTheme])

  const reset = useCallback(() => setAppearance(DEFAULT_APPEARANCE), [])

  return {
    appearance,
    effectiveTheme,
    setTheme,
    setFont,
    setAccent,
    setReduceMotion,
    toggleTheme,
    reset,
  }
}
