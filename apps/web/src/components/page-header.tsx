import { useLocation } from 'react-router'
import { findNavItem } from '@/app/nav'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function PageIcon() {
  const { pathname } = useLocation()
  const Icon = findNavItem(pathname)?.icon
  if (!Icon) return null
  return <span aria-hidden className="workspace-icon"><Icon className="size-[22px]" strokeWidth={1.8} /></span>
}

/**
 * Tiêu đề và mô tả cùng cột. Các thao tác xuống hàng khi không đủ chỗ.
 * Không có title thì chỉ là thanh công cụ gọn (giữ tương thích các màn cũ).
 */
export function PageHeader({ title, description, actions, className }: { title?: string; description?: string; actions?: ReactNode; className?: string }) {
  if (!title && !actions && !description) return null
  return (
    <div data-workspace-title className={cn('flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 px-3 pt-4 pb-0 lg:px-5', className)}>
      {title && <PageIcon />}
      {(title || description) && (
        <div className="flex min-w-0 flex-[1_1_13rem] flex-col gap-1">
          {title && <h1 className="text-xl leading-tight font-semibold tracking-tight text-balance lg:text-[22px]" title={description}>{title}</h1>}
          {description && <p className={cn('min-w-0 text-[13px] leading-5 text-muted-foreground', title && 'hidden lg:block')} title={description}>{description}</p>}
        </div>
      )}
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:ml-auto">{actions}</div>}
    </div>
  )
}

/** Khung trang: cuộn dọc, nội dung tràn hết chiều rộng (chủ yêu cầu không giới hạn bề rộng). `wide` giữ để tương thích, không còn tác dụng. */
export function Page({ children, className }: { children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
      <div className={cn('flex w-full flex-col gap-4 px-3 pt-4 pb-10 lg:px-5', className)}>
        {children}
      </div>
    </div>
  )
}

/** Tiêu đề trong khung Page. */
export function PageTitle({ title, description, actions, className }: { title: string; description?: ReactNode; actions?: ReactNode; className?: string }) {
  const stringDesc = typeof description === 'string' ? description : undefined
  return (
    <div data-workspace-title className={cn('flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3', className)}>
      <PageIcon />
      <div className="flex min-w-0 flex-[1_1_13rem] flex-col gap-1">
        <h1 className="text-xl leading-tight font-semibold tracking-tight text-balance lg:text-[22px]" title={stringDesc}>{title}</h1>
        {description ? (
          stringDesc ? (
            <p className="hidden min-w-0 text-[13px] leading-5 text-muted-foreground lg:block" title={stringDesc}>{stringDesc}</p>
          ) : (
            <div className="min-w-0 text-xs text-muted-foreground">{description}</div>
          )
        ) : null}
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:ml-auto">{actions}</div>}
    </div>
  )
}
