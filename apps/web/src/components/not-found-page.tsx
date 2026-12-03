import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { shellI18n } from '@/i18n/shell'

export function NotFoundPage() {
  const t = shellI18n.useT()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-lg font-medium">{t('notFound.title')}</p>
      <Button asChild variant="outline">
        <Link to="/">{t('notFound.backToHub')}</Link>
      </Button>
    </div>
  )
}
