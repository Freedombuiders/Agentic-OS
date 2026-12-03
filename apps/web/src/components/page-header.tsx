import type { ReactNode } from 'react'

/** Thanh công cụ gọn đầu trang (chỉ hiện khi có actions); tiêu đề trang đã nằm trên SiteHeader. */
export function PageHeader({ description, actions }: { title?: string; description?: string; actions?: ReactNode }) {
  if (!actions) return null
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 pt-3 lg:px-6">
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : <div />}
      <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  )
}
