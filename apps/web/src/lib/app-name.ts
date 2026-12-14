// Tên hiển thị của app (đổi ở Settings › Chung). Server lưu ở /api/branding; web giữ một bản trong bộ nhớ + localStorage
// để lần mở sau hiện đúng tên ngay, không chớp tên mặc định. Đổi tên thì mọi chỗ dùng useAppName / chuỗi i18n có {app}
// và tiêu đề tab cập nhật ngay, không cần build lại.
import { useSyncExternalStore } from 'react'
import { DEFAULT_APP_NAME, type Branding } from '@aios/shared'

const STORAGE_KEY = 'aios.appName'

function loadCached(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY)?.trim() || DEFAULT_APP_NAME
  } catch {
    return DEFAULT_APP_NAME
  }
}

let current: string = typeof window === 'undefined' ? DEFAULT_APP_NAME : loadCached()
const listeners = new Set<() => void>()

export function getAppName(): string {
  return current
}

export function setAppNameLocal(name: string) {
  const next = name.trim() || DEFAULT_APP_NAME
  try {
    if (next === DEFAULT_APP_NAME) window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // trình duyệt chặn localStorage: chỉ giữ trong bộ nhớ
  }
  if (typeof document !== 'undefined') document.title = next
  if (next === current) return
  current = next
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Hook reactive: component vẽ lại ngay khi đổi tên app. */
export function useAppName(): string {
  return useSyncExternalStore(subscribe, getAppName, () => DEFAULT_APP_NAME)
}

/** Chữ viết tắt cho ô logo: hai chữ đầu của hai từ đầu ("Lenxy SPA OS" → "LS"). */
export function appInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const s = words.length >= 2 ? words[0]![0]! + words[1]![0]! : (words[0] ?? '').slice(0, 2)
  return s.toUpperCase() || 'OS'
}

/** Đọc tên từ server (công khai, đọc được cả ở trang đăng nhập). Gọi một lần khi web khởi động. */
export async function loadAppName(): Promise<void> {
  if (typeof document !== 'undefined') document.title = current
  try {
    const res = await fetch('/api/branding')
    if (!res.ok) return
    const b = (await res.json()) as Branding
    if (typeof b?.appName === 'string') setAppNameLocal(b.appName)
  } catch {
    // server chưa chạy: giữ tên đang có
  }
}
