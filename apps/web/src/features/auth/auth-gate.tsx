import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { authI18n } from '@/i18n/auth'
import { redirectToLogin, useMe } from '@/lib/auth'

function FullScreen({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-3 bg-page p-6 text-center text-sm text-muted-foreground">{children}</div>
}

/** Cổng đăng nhập: gọi /api/auth/me khi mở app; 401 thì chuyển sang đăng nhập bằng GenBot. */
export function AuthGate({ children }: { children: ReactNode }) {
  const t = authI18n.useT()
  const me = useMe()
  const unauthenticated = me.isSuccess && me.data === null
  useEffect(() => {
    if (unauthenticated) redirectToLogin()
  }, [unauthenticated])
  // Nhân viên spa (đăng nhập Google) chỉ được vào Lenxy SMP; server chặn phần còn lại bằng 403 spa_only.
  const spaOnly = me.data?.method === 'google' && !window.location.pathname.startsWith('/spa')
  useEffect(() => {
    if (spaOnly) window.location.replace('/spa')
  }, [spaOnly])

  if (me.isError) {
    return (
      <FullScreen>
        <p>{t('auth.loadError')}</p>
        <Button variant="outline" onClick={() => void me.refetch()}>
          {t('auth.retry')}
        </Button>
      </FullScreen>
    )
  }
  if (!me.isSuccess || unauthenticated || spaOnly) {
    return (
      <FullScreen>
        <Loader2 className="size-5 animate-spin" aria-hidden />
        <p>{t('auth.redirecting')}</p>
      </FullScreen>
    )
  }
  return <>{children}</>
}
