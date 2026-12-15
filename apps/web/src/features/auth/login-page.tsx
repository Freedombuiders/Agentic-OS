import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Loader2, LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LanguageSwitcher } from '@/components/language-switcher'
import { authI18n } from '@/i18n/auth'

const KNOWN = ['state_invalid', 'genbot_down', 'invalid_grant', 'failed', 'logged_out'] as const

/** Chỉ nhận đường dẫn nội bộ: bắt đầu bằng "/" và không phải "//" hay "/\". */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : '/'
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
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [codeError, setCodeError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetch('/api/auth/options')
      .then((r) => (r.ok ? (r.json() as Promise<{ passcode?: boolean }>) : Promise.reject(new Error('options'))))
      .then((o) => {
        if (!live) return
        if (!o.passcode && !err) window.location.assign(ssoUrl) // giữ hành vi một chạm như trước
        else setPasscode(Boolean(o.passcode))
      })
      .catch(() => live && setPasscode(false))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!code.trim()) return setCodeError(t('login.code.bad'))
    setBusy(true)
    setCodeError(null)
    try {
      const res = await fetch('/api/auth/passcode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code.trim(), next }) })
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

  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-5 bg-page p-6">
      <div className="absolute top-4 right-4">
        <LanguageSwitcher />
      </div>
      <div className="flex size-12 items-center justify-center rounded-[13px] bg-brand-tile text-lg font-extrabold text-brand-tile-foreground">MA</div>
      <div className="text-center">
        <p className="mb-1 text-sm font-semibold text-muted-foreground">MyAgenticOS</p>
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
          {passcode && (
            <>
              <div className="flex w-full max-w-xs items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                {t('login.or')}
                <span className="h-px flex-1 bg-border" />
              </div>
              <form onSubmit={submit} className="w-full max-w-xs space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="login-code">{t('login.code.label')}</Label>
                  <Input id="login-code" type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={code} onChange={(e) => setCode(e.target.value)} disabled={busy} aria-invalid={codeError ? true : undefined} />
                </div>
                {codeError && (
                  <p role="alert" className="text-sm text-destructive">
                    {codeError}
                  </p>
                )}
                <Button type="submit" variant="outline" className="w-full" disabled={busy}>
                  {busy ? t('login.code.submitting') : t('login.code.submit')}
                </Button>
              </form>
            </>
          )}
        </>
      )}
    </div>
  )
}
