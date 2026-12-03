import { useSyncExternalStore } from 'react'

/** Founder OS chỉ có hai chế độ: Sáng và Tối (bảng màu cố định trong index.css). */
export type ThemeMode = 'light' | 'dark'

export interface ThemeState {
  mode: ThemeMode
}

const KEY_MODE = 'aios.theme.mode'
const OLD_KEYS = ['aios.theme.preset']

function loadMode(): ThemeMode {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k)
    const saved = localStorage.getItem(KEY_MODE)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage.
  }
  return 'light'
}

function applyMode(mode: ThemeMode) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', mode === 'dark')
  root.style.colorScheme = mode
  // Dọn biến CSS do hệ theme cũ (tweakcn) ghi thẳng lên <html>.
  root.removeAttribute('style')
  root.style.colorScheme = mode
}

let state: ThemeState = { mode: loadMode() }
const listeners = new Set<() => void>()

export function initTheme() {
  applyMode(state.mode)
}

export function setThemeMode(mode: ThemeMode) {
  if (mode === state.mode) return
  state = { mode }
  try { localStorage.setItem(KEY_MODE, mode) } catch { /* ignore */ }
  applyMode(mode)
  for (const fn of listeners) fn()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useTheme(): ThemeState {
  return useSyncExternalStore(subscribe, () => state, () => state)
}
