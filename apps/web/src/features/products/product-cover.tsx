import { AppWindow, Briefcase, GraduationCap, Loader2, MessagesSquare, Package, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { productsI18n } from '@/i18n/products'
import { cn } from '@/lib/utils'
import { useCoverJob, useStartCover } from './products-api'

const TYPE_ICON = { 'phan-mem': AppWindow, 'khoa-hoc': GraduationCap, coaching: MessagesSquare, 'dich-vu': Briefcase } as const

/** Ảnh bìa 16:9 của sản phẩm; chưa có ảnh thì hiện khung màu theo loại. `children` đè lên góc ảnh. */
export function ProductCover({
  slug, loai, anh, ten, showAction = false, className, imgClassName, children,
}: {
  slug: string
  loai: string
  anh: string | null
  ten: string
  showAction?: boolean
  className?: string
  imgClassName?: string
  children?: React.ReactNode
}) {
  const t = productsI18n.useT()
  const job = useCoverJob(slug).data
  const start = useStartCover()
  const running = job?.status === 'running'
  const Icon = TYPE_ICON[loai as keyof typeof TYPE_ICON] ?? Package
  return (
    <div className={cn('relative aspect-[16/9] w-full overflow-hidden bg-muted', className)}>
      {anh ? (
        <img src={anh} alt={ten} loading="lazy"
          className={cn('size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]', imgClassName)} />
      ) : (
        <div className="flex size-full items-center justify-center bg-gradient-to-br from-tint to-muted">
          <Icon className="size-14 text-tint-foreground/60" strokeWidth={1.5} />
          {showAction && !running ? (
            <Button variant="ghost" size="xs" disabled={start.isPending}
              className="absolute right-2 bottom-2 bg-background/70 backdrop-blur-sm hover:bg-background"
              onClick={(e) => { e.stopPropagation(); start.mutate({ slug }) }}>
              <Sparkles /> {t('products.cover.create')}
            </Button>
          ) : null}
        </div>
      )}
      {running ? (
        <div className="absolute inset-0 flex animate-pulse items-center justify-center gap-2 bg-muted/80 text-sm text-primary backdrop-blur-[2px]">
          <Loader2 className="size-4 animate-spin" /> {t('products.cover.drawing')}
        </div>
      ) : null}
      {children}
    </div>
  )
}
