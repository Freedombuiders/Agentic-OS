// Đăng nhập bằng GenBot phía trình duyệt: lấy người dùng hiện tại, chuyển sang đăng nhập khi 401, báo khi 403 admin_only.
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { authI18n } from '@/i18n/auth'

export type Role = 'admin' | 'member'

export interface Me {
  user: { kind: 'owner' | 'person'; email: string | null; name: string | null; role: Role }
  /** true = chủ máy đang dùng thẳng trên máy này, không có phiên đăng nhập. */
  local: boolean
  /** Cách đăng nhập của phiên hiện tại. */
  method: 'local' | 'sso' | 'passcode' | 'google'
  genbotPeopleUrl?: string
}

/** Trang quản lý người dùng của GenBot (bản GenBot). Đổi ở đây nếu địa chỉ thay đổi; server có thể ghi đè qua /api/auth/me. */
export const GENBOT_PEOPLE_URL = 'https://app.genbot.io/account'

export const LOGIN_PAGE = '/login'
let redirecting = false

/** Chuyển trình duyệt sang trang đăng nhập (một lần; trang đó quyết định GenBot hay mã), quay lại trang đang mở sau khi xong. */
export function redirectToLogin() {
  if (redirecting || window.location.pathname === LOGIN_PAGE) return
  redirecting = true
  const next = window.location.pathname + window.location.search
  window.location.assign(`${LOGIN_PAGE}?next=${encodeURIComponent(next)}`)
}

/** Xử lý phản hồi API chung: 401 → đăng nhập lại, 403 admin_only → báo. Không đọc gì ngoài mã lỗi. */
export async function handleAuthResponse(res: Response): Promise<void> {
  if (res.status !== 401 && res.status !== 403) return
  const code = ((await res.clone().json().catch(() => null)) as { code?: string } | null)?.code
  if (res.status === 401 && (code === 'unauthenticated' || code === 'genbot_unreachable')) redirectToLogin()
  // Nhân viên spa đăng nhập Google chỉ dùng được /api/spa: lỡ mở màn khác thì đưa về /spa.
  if (res.status === 403 && code === 'spa_only' && !window.location.pathname.startsWith('/spa')) window.location.assign('/spa')
  if (res.status === 403 && code === 'admin_only') toast.error(authI18n.t('auth.adminOnly.toast'), { id: 'admin-only' })
}

/** Bọc window.fetch để mọi lời gọi /api (kể cả fetch trực tiếp ngoài lib/api.ts) đều được xử lý 401/403. */
export function installAuthFetch() {
  const orig = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const res = await orig(input, init)
    try {
      const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const path = new URL(raw, window.location.origin).pathname
      if (path.startsWith('/api/') && !path.startsWith('/api/auth/')) void handleAuthResponse(res)
    } catch {
      /* bỏ qua */
    }
    return res
  }
}

export const ME_KEY = ['auth', 'me'] as const

export async function fetchMe(): Promise<Me | null> {
  const res = await fetch('/api/auth/me')
  if (res.status === 401) return null
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as Me
}

export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 60_000, retry: false })
}

/** Vai trò hiện tại; chưa biết thì coi như thành viên (ẩn mục quản trị) cho tới khi có kết quả. */
export function useRole(): Role {
  return useMe().data?.user.role ?? 'member'
}
