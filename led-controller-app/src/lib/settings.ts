import { useCallback, useState } from 'react'

export type ThemeMode = 'auto' | 'light' | 'dark'
export type AccentKey = 'ocean' | 'violet' | 'forest' | 'sunset' | 'rose'
export type IconKey = 'bulb' | 'lamp' | 'fan' | 'plug' | 'zap' | 'cpu'

export const ACCENTS: { key: AccentKey; label: string; color: string }[] = [
  { key: 'ocean', label: 'Ocean', color: '#0ea5e9' },
  { key: 'violet', label: 'Violet', color: '#8b5cf6' },
  { key: 'forest', label: 'Forest', color: '#10b981' },
  { key: 'sunset', label: 'Sunset', color: '#f97316' },
  { key: 'rose', label: 'Rose', color: '#f43f5e' },
]

export interface Settings {
  mode: 'none' | 'demo' | 'device'
  address: string
  outputCount: 1 | 2
  names: [string, string]
  icons: [IconKey, IconKey]
  theme: ThemeMode
  accent: AccentKey
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'none',
  address: 'labdevice.local',
  outputCount: 2,
  names: ['LED 1', 'LED 2'],
  icons: ['bulb', 'lamp'],
  theme: 'auto',
  accent: 'ocean',
}

const KEY = 'lab.settings.v1'

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch { /* ignore corrupt storage */ }
  return DEFAULT_SETTINGS
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch }
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])
  return [settings, update] as const
}
