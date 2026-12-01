import { useSyncExternalStore } from 'react'
import { DEFAULT_DARK_VARS, DEFAULT_LIGHT_VARS, TWEAKCN_PRESETS, type ThemePreset, type ThemeVars } from './tweakcn-presets'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedMode = 'light' | 'dark'

export interface ThemeState {
  preset: string
  mode: ThemeMode
  resolvedMode: ResolvedMode
}

export const DEFAULT_PRESET_ID = 'claude'
export const DEFAULT_MODE: ThemeMode = 'light'

const KEY_PRESET = 'aios.theme.preset'
const KEY_MODE = 'aios.theme.mode'

const COMMON_KEYS = [
  'font-sans',
  'font-serif',
  'font-mono',
  'radius',
  'shadow-opacity',
  'shadow-blur',
  'shadow-spread',
  'shadow-offset-x',
  'shadow-offset-y',
  'letter-spacing',
  'spacing',
] as const

const FALLBACK_SANS = "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', sans-serif"
const FALLBACK_SERIF = 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif'
const FALLBACK_MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'

/** Đảm bảo font luôn có fallback hệ thống hỗ trợ tiếng Việt đầy đủ khi chạy offline. */
function withFontFallback(key: string, value: string): string {
  if (key === 'font-sans' && !value.includes('system-ui')) return value.replace(/,\s*sans-serif\s*$/i, '') + `, ${FALLBACK_SANS}`
  if (key === 'font-serif' && !value.includes('ui-serif')) return value.replace(/,\s*serif\s*$/i, '') + `, ${FALLBACK_SERIF}`
  if (key === 'font-mono' && !value.includes('ui-monospace')) return value.replace(/,\s*monospace\s*$/i, '') + `, ${FALLBACK_MONO}`
  return value
}

function getSystemMode(): ResolvedMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function resolveMode(mode: ThemeMode): ResolvedMode {
  return mode === 'system' ? getSystemMode() : mode
}

function loadState(): ThemeState {
  let preset = DEFAULT_PRESET_ID
  let mode: ThemeMode = DEFAULT_MODE
  try {
    const savedPreset = localStorage.getItem(KEY_PRESET)
    if (savedPreset && savedPreset in TWEAKCN_PRESETS) preset = savedPreset
    const savedMode = localStorage.getItem(KEY_MODE)
    if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'system') mode = savedMode
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage.
  }
  return { preset, mode, resolvedMode: resolveMode(mode) }
}

export function getPresetVars(presetId: string, mode: ResolvedMode): ThemeVars {
  const preset = TWEAKCN_PRESETS[presetId] ?? TWEAKCN_PRESETS[DEFAULT_PRESET_ID]
  const base = mode === 'dark' ? DEFAULT_DARK_VARS : DEFAULT_LIGHT_VARS
  const commonFromLight: ThemeVars = {}
  for (const k of COMMON_KEYS) {
    if (preset.styles.light[k] !== undefined) commonFromLight[k] = preset.styles.light[k]
  }
  return {
    ...base,
    ...commonFromLight,
    ...preset.styles[mode],
  }
}

function buildShadows(vars: ThemeVars): Record<string, string> {
  const shadowColor = vars['shadow-color'] || 'oklch(0 0 0)'
  const offsetX = vars['shadow-offset-x'] || '0px'
  const offsetY = vars['shadow-offset-y'] || '1px'
  const blur = vars['shadow-blur'] || '3px'
  const spread = vars['shadow-spread'] || '0px'
  const opacity = Number.parseFloat(vars['shadow-opacity'] || '0.1')
  const safeOpacity = Number.isFinite(opacity) ? opacity : 0.1
  const spreadNum = Number.parseFloat(spread)
  const spread2 = `${(Number.isFinite(spreadNum) ? spreadNum : 0) - 1}px`

  const color = (mult: number) => {
    const a = Math.min(1, Math.max(0, safeOpacity * mult)).toFixed(2)
    return `rgb(from ${shadowColor} r g b / ${a})`
  }
  const layer2 = (y: string, b: string) => `${offsetX} ${y} ${b} ${spread2} ${color(1)}`
  const base1 = `${offsetX} ${offsetY} ${blur} ${spread} ${color(1)}`

  return {
    'shadow-2xs': `${offsetX} ${offsetY} ${blur} ${spread} ${color(0.5)}`,
    'shadow-xs': `${offsetX} ${offsetY} ${blur} ${spread} ${color(0.5)}`,
    'shadow-sm': `${base1}, ${layer2('1px', '2px')}`,
    shadow: `${base1}, ${layer2('1px', '2px')}`,
    'shadow-md': `${base1}, ${layer2('2px', '4px')}`,
    'shadow-lg': `${base1}, ${layer2('4px', '6px')}`,
    'shadow-xl': `${base1}, ${layer2('8px', '10px')}`,
    'shadow-2xl': `${offsetX} ${offsetY} ${blur} ${spread} ${color(2.5)}`,
  }
}

function applyThemeToDom(s: ThemeState) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', s.resolvedMode === 'dark')
  root.style.colorScheme = s.resolvedMode

  const vars = getPresetVars(s.preset, s.resolvedMode)
  for (const [key, rawValue] of Object.entries(vars)) {
    const value = key.startsWith('font-') ? withFontFallback(key, rawValue) : rawValue
    root.style.setProperty(`--${key}`, value)
  }
  root.style.setProperty('--tracking-normal', vars['letter-spacing'] || '0em')

  const shadows = buildShadows(vars)
  for (const [name, value] of Object.entries(shadows)) {
    root.style.setProperty(`--${name}`, value)
  }
}

let state: ThemeState = loadState()
const listeners = new Set<() => void>()
let initialized = false

function emit() {
  for (const fn of listeners) fn()
}

export function initTheme() {
  applyThemeToDom(state)
  if (initialized || typeof window === 'undefined' || !window.matchMedia) return
  initialized = true
  const mql = window.matchMedia('(prefers-color-scheme: dark)')
  mql.addEventListener('change', () => {
    if (state.mode !== 'system') return
    state = { ...state, resolvedMode: getSystemMode() }
    applyThemeToDom(state)
    emit()
  })
}

export function setThemePreset(preset: string) {
  if (!(preset in TWEAKCN_PRESETS) || preset === state.preset) return
  state = { ...state, preset }
  try { localStorage.setItem(KEY_PRESET, preset) } catch { /* ignore */ }
  applyThemeToDom(state)
  emit()
}

export function setThemeMode(mode: ThemeMode) {
  const resolvedMode = resolveMode(mode)
  if (mode === state.mode && resolvedMode === state.resolvedMode) return
  state = { ...state, mode, resolvedMode }
  try { localStorage.setItem(KEY_MODE, mode) } catch { /* ignore */ }
  applyThemeToDom(state)
  emit()
}

export function resetTheme() {
  state = { preset: DEFAULT_PRESET_ID, mode: DEFAULT_MODE, resolvedMode: resolveMode(DEFAULT_MODE) }
  try {
    localStorage.removeItem(KEY_PRESET)
    localStorage.removeItem(KEY_MODE)
  } catch { /* ignore */ }
  applyThemeToDom(state)
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useTheme(): ThemeState {
  return useSyncExternalStore(subscribe, () => state, () => state)
}

export interface PresetEntry {
  id: string
  preset: ThemePreset
}

/** Đưa Claude (mặc định của app) và Default lên đầu, giữ nguyên toàn bộ các preset còn lại của tweakcn. */
export const TWEAKCN_PRESET_LIST: PresetEntry[] = [
  { id: 'claude', preset: TWEAKCN_PRESETS.claude },
  { id: 'default', preset: TWEAKCN_PRESETS.default },
  ...Object.entries(TWEAKCN_PRESETS)
    .filter(([id]) => id !== 'claude' && id !== 'default')
    .map(([id, preset]) => ({ id, preset })),
]
