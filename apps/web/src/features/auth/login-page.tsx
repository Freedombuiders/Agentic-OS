import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Loader2, LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LanguageSwitcher } from '@/components/language-switcher'
import { authI18n } from '@/i18n/auth'
import { appInitials, useAppName } from '@/lib/app-name'

const KNOWN = ['state_invalid', 'genbot_down', 'invalid_grant', 'failed', 'logged_out', 'not_staff', 'email_unverified', 'staff_blocked', 'access_denied'] as const

/** Chỉ nhận đường dẫn nội bộ: bắt đầu bằng "/" và không phải "//" hay "/\". */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : '/'
}

/** Logo chữ G của Google (4 màu), vẽ tay để khỏi tải ảnh ngoài. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/** Trang công khai /login (link cũ /dang-nhap chuyển về đây): GenBot SSO, và (nếu bật) đăng nhập bằng mã. Không cần khung ứng dụng. */
export function LoginPage() {
  const t = authI18n.useT()
  const [params] = useSearchParams()
  const err = params.get('error')
  const next = safeNext(params.get('next'))
  const ssoUrl = `/api/auth/login?next=${encodeURIComponent(next)}`
  const known = (KNOWN as readonly string[]).includes(err ?? '')
  const message = err ? t(known ? (`login.err.${err}` as 'login.err.failed') : 'login.err.unknown') : null

  // null = đang hỏi server; false/true = có/không đăng nhập bằng mã. Lỗi mạng coi như không có mã nhưng vẫn hiện nút GenBot.
  const [passcode, setPasscode] = useState<boolean | null>(null)
  // Đăng nhập Google cho nhân viên spa (Better Auth); server báo có/không qua /api/auth/options.
  const [google, setGoogle] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [username, setUsername] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [codeError, setCodeError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetch('/api/auth/options')
      .then((r) => (r.ok ? (r.json() as Promise<{ passcode?: boolean; google?: boolean }>) : Promise.reject(new Error('options'))))
      .then((o) => {
        if (!live) return
        if (!o.passcode && !o.google && !err) window.location.assign(ssoUrl) // giữ hành vi một chạm như trước
        else {
          setGoogle(Boolean(o.google))
          setPasscode(Boolean(o.passcode))
        }
      })
      .catch(() => live && setPasscode(false))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Nhân viên spa: Better Auth trả URL Google, quay về /spa (hoặc trang đang mở dở trong /spa). */
  async function signInWithGoogle() {
    if (googleBusy) return
    setGoogleBusy(true)
    try {
      const res = await fetch('/api/auth/ba/sign-in/social', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'google', callbackURL: next.startsWith('/spa') ? next : '/spa', errorCallbackURL: '/login' }),
      })
      const body = (await res.json().catch(() => null)) as { url?: string } | null
      if (res.ok && body?.url) return window.location.assign(body.url)
    } catch {
      /* báo lỗi bên dưới */
    }
    setGoogleBusy(false)
    setCodeError(t('login.google.failed'))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!code.trim()) return setCodeError(t(username.trim() ? 'login.password.bad' : 'login.code.bad'))
    setBusy(true)
    setCodeError(null)
    try {
      // Có tài khoản → đăng nhập tài khoản + mật khẩu (nhân viên); bỏ trống → đăng nhập bằng mã như cũ.
      const user = username.trim()
      const res = user
        ? await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: code.trim(), next }) })
        : await fetch('/api/auth/passcode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code.trim(), next }) })
      const body = (await res.json().catch(() => null)) as { next?: string; error?: string; retryAfterSec?: number } | null
      if (res.ok) return window.location.assign(safeNext(body?.next ?? next))
      if (res.status === 429) setCodeError(body?.error || t('login.code.limited', { min: Math.max(1, Math.ceil((body?.retryAfterSec ?? 60) / 60)) }))
      else if (res.status === 401) setCodeError(body?.error || t('login.code.invalid'))
      else if (res.status === 403) setCodeError(body?.error || t('login.code.disabled'))
      else if (res.status === 400) setCodeError(body?.error || t('login.code.bad'))
      else setCodeError(t('login.code.failed'))
    } catch {
      setCodeError(t('login.code.failed'))
    }
    setBusy(false)
  }

  const appName = useAppName()

  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-5 bg-page p-6">
      <div className="absolute top-4 right-4">
        <LanguageSwitcher />
      </div>
      <div className="flex size-12 items-center justify-center rounded-[13px] bg-gradient-to-br from-violet-500 to-violet-700 text-lg font-extrabold text-white">{appInitials(appName)}</div>
      <div className="text-center">
        <p className="mb-1 text-sm font-semibold text-muted-foreground" data-testid="login-app-name">{appName}</p>
        <h1 className="text-xl font-semibold">{t('login.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('login.subtitle')}</p>
      </div>
      {message && (
        <p role="alert" className="rounded-lg border bg-card px-4 py-2.5 text-center text-sm">
          {message}
        </p>
      )}
      {passcode === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t('login.checking')}
        </p>
      ) : (
        <>
          <Button onClick={() => window.location.assign(ssoUrl)}>
            <LogIn className="size-4" aria-hidden />
            {t('login.button')}
          </Button>
          {google && (
            <>
              <div className="flex w-full max-w-xs items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                {t('login.or')}
                <span className="h-px flex-1 bg-border" />
              </div>
              <div className="flex w-full max-w-xs flex-col items-center gap-2">
                <Button variant="outline" className="w-full" disabled={googleBusy} onClick={() => void signInWithGoogle()}>
                  {googleBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <GoogleMark />}
                  {t('login.google')}
                </Button>
                <p className="text-center text-xs text-muted-foreground">{t('login.google.hint')}</p>
              </div>
            </>
          )}
          {passcode && (
            <>
              <div className="flex w-full max-w-xs items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                {t('login.or')}
                <span className="h-px flex-1 bg-border" />
              </div>
              <form onSubmit={submit} className="w-full max-w-xs space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="login-username">{t('login.user.label')}</Label>
                  <Input id="login-username" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus value={username} onChange={(e) => setUsername(e.target.value)} disabled={busy} placeholder={t('login.user.placeholder')} />
                  <p className="text-xs text-muted-foreground">{t('login.user.hint')}</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="login-code">{username.trim() ? t('login.password.label') : t('login.code.label')}</Label>
                  <Input id="login-code" type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} disabled={busy} aria-invalid={codeError ? true : undefined} />
                </div>
                {codeError && (
                  <p role="alert" className="text-sm text-destructive">
                    {codeError}
                  </p>
                )}
                <Button type="submit" variant="outline" className="w-full" disabled={busy}>
                  {busy ? t('login.code.submitting') : username.trim() ? t('login.password.submit') : t('login.code.submit')}
                </Button>
              </form>
            </>
          )}
        </>
      )}
    </div>
  )
}
