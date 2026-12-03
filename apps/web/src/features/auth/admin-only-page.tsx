import { Link } from 'react-router'
import { ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { authI18n } from '@/i18n/auth'

/** Hiện khi thành viên mở thẳng một trang chỉ dành cho quản trị. */
export function AdminOnlyPage() {
  const t = authI18n.useT()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <ShieldAlert className="size-8 text-muted-foreground" aria-hidden />
      <p className="text-lg font-medium">{t('auth.adminOnly.title')}</p>
      <p className="text-sm text-muted-foreground">{t('auth.adminOnly.body')}</p>
      <Button asChild variant="outline">
        <Link to="/">{t('auth.adminOnly.back')}</Link>
      </Button>
    </div>
  )
}
