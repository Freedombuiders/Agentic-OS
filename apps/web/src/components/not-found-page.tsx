import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-lg font-medium">Không có trang này</p>
      <Button asChild variant="outline">
        <Link to="/">Về Dashboard</Link>
      </Button>
    </div>
  )
}
