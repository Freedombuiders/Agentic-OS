import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Đầu trang gọn một hàng: tiêu đề + mô tả ngắn cùng dòng, nút/tab bên phải để nhường diện tích cho nội dung chính.
 * Không có title thì chỉ là thanh công cụ gọn (giữ tương thích các màn cũ).
 */
export function PageHeader({ title, description, actions, className }: { title?: string; description?: string; actions?: ReactNode; className?: string }) {
  if (!title && !actions && !description) return null
  return (
    <div className={cn('flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 pt-2.5 pb-0 lg:px-5', className)}>
      {(title || description) && (
        <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
          {title && <h1 className="shrink-0 text-[18px] leading-tight font-semibold tracking-[-0.015em]" title={description}>{title}</h1>}
          {description && <p className={cn('min-w-0 truncate text-xs text-muted-foreground', title && 'hidden lg:block')} title={description}>{description}</p>}
        </div>
      )}
      {actions && <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  )
}

/** Khung trang: cuộn dọc, nội dung tràn hết chiều rộng (chủ yêu cầu không giới hạn bề rộng). `wide` giữ để tương thích, không còn tác dụng. */
export function Page({ children, className }: { children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className={cn('flex w-full flex-col gap-3.5 px-3 pt-3 pb-10 lg:px-5', className)}>
        {children}
      </div>
    </div>
  )
}

/** Tiêu đề trong khung Page (gọn một hàng, tối ưu diện tích cho phần nội dung chính). */
export function PageTitle({ title, description, actions, className }: { title: string; description?: ReactNode; actions?: ReactNode; className?: string }) {
  const stringDesc = typeof description === 'string' ? description : undefined
  return (
    <div className={cn('flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5', className)}>
      <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
        <h1 className="shrink-0 text-[18px] leading-tight font-semibold tracking-[-0.015em]" title={stringDesc}>{title}</h1>
        {description ? (
          stringDesc ? (
            <p className="hidden min-w-0 truncate text-xs text-muted-foreground lg:block" title={stringDesc}>{stringDesc}</p>
          ) : (
            <div className="min-w-0 text-xs text-muted-foreground">{description}</div>
          )
        ) : null}
      </div>
      {actions && <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  )
}
