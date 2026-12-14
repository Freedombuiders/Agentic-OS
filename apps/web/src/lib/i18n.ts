import { useCallback, useSyncExternalStore } from 'react'
import { getAppName, useAppName } from '@/lib/app-name'

/** Ngôn ngữ giao diện hỗ trợ: Tiếng Anh (en) và Tiếng Việt (vi). */
export type Locale = 'en' | 'vi'

export type MessageParams = Record<string, string | number>

export interface MessageEntry {
  en: string
  vi: string
}

export type Messages = Record<string, MessageEntry>

const STORAGE_KEY = 'aios.locale'

function loadLocale(): Locale {
  if (typeof window === 'undefined') return 'en'
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'vi') return saved
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage.
  }
  return 'en'
}

function applyLocale(locale: Locale) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
}

let currentLocale: Locale = loadLocale()
const listeners = new Set<() => void>()

export function initLocale() {
  applyLocale(currentLocale)
}

export function getLocale(): Locale {
  return currentLocale
}

export function setLocale(next: Locale) {
  if (next !== 'en' && next !== 'vi') return
  if (next === currentLocale) return
  currentLocale = next
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // ignore
  }
  applyLocale(next)
  for (const fn of listeners) fn()
}

export function toggleLocale(): Locale {
  const next: Locale = currentLocale === 'en' ? 'vi' : 'en'
  setLocale(next)
  return next
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Hook reactive: component tự re-render ngay khi đổi ngôn ngữ EN/VI. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, () => 'en' as Locale)
}

/** Trả về mã locale cho Intl (toLocaleString, toLocaleDateString, ...). */
export function intlLocale(locale: Locale = currentLocale): string {
  return locale === 'vi' ? 'vi-VN' : 'en-US'
}

/** Chèn tham số {key} vào chuỗi dịch. `{app}` luôn được thay bằng tên app hiện tại (Settings › Chung). */
export function interpolate(template: string, params?: MessageParams): string {
  let out = template.includes('{app}') && params?.app === undefined ? template.replaceAll('{app}', getAppName()) : template
  if (!params) return out
  for (const [k, v] of Object.entries(params)) {
    out = out.replaceAll(`{${k}}`, String(v))
  }
  return out
}

/** Chọn chuỗi theo ngôn ngữ (dùng cho helper không phải React component). */
export function tx(en: string, vi: string, params?: MessageParams, locale: Locale = currentLocale): string {
  return interpolate(locale === 'vi' ? vi : en, params)
}

/** Hook reactive để chọn nhanh chuỗi song ngữ EN/VI kèm tham số. */
export function useTx() {
  const locale = useLocale()
  const appName = useAppName() // đổi tên app thì hàm mới → component vẽ lại với {app} mới
  return useCallback(
    (en: string, vi: string, params?: MessageParams) => interpolate(locale === 'vi' ? vi : en, params),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, appName],
  )
}

/**
 * Tạo bộ dịch có kiểm tra kiểu chặt chẽ cho từng module/feature.
 * Mỗi key bắt buộc có cả `en` và `vi` nên TypeScript sẽ bắt lỗi ngay nếu thiếu bản dịch.
 */
export function createI18n<const M extends Messages>(messages: M) {
  type Key = keyof M & string

  function t(key: Key, params?: MessageParams, locale: Locale = currentLocale): string {
    const entry = messages[key]
    if (!entry) return key
    const raw = locale === 'vi' ? entry.vi : entry.en
    return interpolate(raw, params)
  }

  function useT() {
    const locale = useLocale()
    const appName = useAppName() // đổi tên app thì hàm mới → component vẽ lại với {app} mới
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return useCallback((key: Key, params?: MessageParams) => t(key, params, locale), [locale, appName])
  }

  return { messages, t, useT }
}
