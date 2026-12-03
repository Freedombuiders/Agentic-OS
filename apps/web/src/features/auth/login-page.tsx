import { useSearchParams } from 'react-router'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LanguageSwitcher } from '@/components/language-switcher'
import { authI18n } from '@/i18n/auth'

const KNOWN = ['state_invalid', 'genbot_down', 'invalid_grant', 'failed', 'logged_out'] as const

/** Trang công khai /dang-nhap: hiện lý do (?error=) bằng chữ thường và nút đăng nhập lại. Không cần khung ứng dụng. */
export function LoginPage() {
  const t = authI18n.useT()
  const [params] = useSearchParams()
  const err = params.get('error')
  const known = (KNOWN as readonly string[]).includes(err ?? '')
  const message = err ? t(known ? (`login.err.${err}` as 'login.err.failed') : 'login.err.unknown') : null
  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-5 bg-page p-6">
      <div className="absolute top-4 right-4">
        <LanguageSwitcher />
      </div>
      <div className="flex size-12 items-center justify-center rounded-[13px] bg-gradient-to-br from-violet-500 to-violet-700 text-lg font-extrabold text-white">FO</div>
      <div className="text-center">
        <h1 className="text-xl font-semibold">{t('login.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('login.subtitle')}</p>
      </div>
      {message && (
        <p role="alert" className="rounded-lg border bg-card px-4 py-2.5 text-center text-sm">
          {message}
        </p>
      )}
      <Button onClick={() => window.location.assign('/api/auth/login')}>
        <LogIn className="size-4" aria-hidden />
        {t('login.button')}
      </Button>
    </div>
  )
}
