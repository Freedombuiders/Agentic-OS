// [BW] Thanh tab của một mục menu đã gộp: mỗi mục con là một tab ở đầu trang
// (vd. Tổng quan = Hôm nay · Điều hành · Command Center; Đội bot = Danh sách bot · Thành phố Bot · Đội nhân sự AI).
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { cn } from '@/lib/utils'
import { childActive, findNavItem } from '@/app/nav'
import { shellI18n } from '@/i18n/shell'

export function SectionTabs({ dark = false, className }: { dark?: boolean; className?: string }) {
  const { pathname, search } = useLocation()
  const t = shellI18n.useT()
  const item = findNavItem(pathname)
  if (!item?.children || item.children.length < 2) return null
  return (
    <nav aria-label={t(item.titleKey)} className={cn('flex min-w-0 items-center gap-1 overflow-x-auto', className)}>
      {item.children.map((c) => {
        const on = childActive(c.to, pathname, search)
        return (
          <Link
            key={c.to}
            to={c.to}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[12.5px] whitespace-nowrap transition-colors',
              dark
                ? on
                  ? 'bg-pink/15 font-medium text-paper ring-1 ring-pink/25 ring-inset'
                  : 'text-mute hover:bg-white/[0.05] hover:text-fg'
                : on
                  ? 'bg-sidebar-active font-semibold text-sidebar-active-foreground ring-1 ring-sidebar-active-border ring-inset'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {t(c.titleKey)}
            {c.sim && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[10px] leading-4 font-medium',
                  dark ? 'bg-gold/15 text-gold' : 'bg-muted text-muted-foreground',
                )}
              >
                {t('nav.simTag')}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

/** Bọc một trang thật thuộc mục gộp: thanh tab ở trên, trang giữ nguyên bên dưới. */
export function WithSectionTabs({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b bg-topbar/70 px-3 py-1.5 lg:px-5">
        <SectionTabs />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
