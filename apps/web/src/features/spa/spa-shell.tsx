import { PageIcon } from '@/components/page-header'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CalendarClock, Plus, Search, ShoppingBag, UserPlus } from 'lucide-react'
import { openCommandPalette } from '@/components/command-palette'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { spaCustomerI18n } from '@/i18n/spa-customer'
import './theme.css'

/**
 * Bọc mọi màn Lenxy SMP để token màu của spa chỉ có hiệu lực bên trong module.
 * Khung chính của AIOS (app-layout, [data-jarvis-main]) cắt tràn ở màn md trở lên, nên mỗi
 * trang phải tự có vùng cuộn: lớp ngoài là vùng cuộn dọc, lớp trong giữ padding.
 *
 * Thanh tác vụ nhanh ở đầu mọi màn (học từ HubSpot/Salesforce): ô tìm ⌘K (tìm cả khách khi đang
 * ở module spa) và nút Tạo mới — lễ tân đứng ở màn nào cũng thêm khách, đặt lịch, bán hàng được.
 */
export function SpaShell({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="spa-theme spa-page min-h-0 flex-1 overflow-y-auto overscroll-contain" role="region" aria-label={title}>
      <div className="p-3 pb-10 lg:p-5 lg:pb-10">
        <div data-workspace-title className="spa-masthead mb-4 flex flex-wrap items-center gap-3">
          <svg aria-hidden="true" className="spa-bloom" viewBox="-175 -160 350 188" fill="none" stroke="currentColor">
            {[-72, -48, -24, 0, 24, 48, 72].map(angle => (
              <g key={angle} transform={`rotate(${angle})`}>
                <path d="M0 0 Q-64 -66 0 -154 Q64 -66 0 0Z" />
                <path d="M0 0 Q-39 -78 0 -154 Q39 -78 0 0Z" opacity=".65" />
              </g>
            ))}
          </svg>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <PageIcon />
            <div className="min-w-0">
              <div className="spa-signature">Lenxy SMP</div>
              <h1 className="leading-tight wrap-anywhere">{title}</h1>
            </div>
          </div>
          <SpaQuickBar />
        </div>
        {children}
      </div>
    </div>
  )
}

function SpaQuickBar() {
  const t = spaCustomerI18n.useT()
  const item = 'flex items-center gap-2 text-[13px]'
  return (
    <div className="flex w-full min-w-0 items-center gap-2 md:w-[min(48%,480px)]">
      <button
        type="button"
        onClick={openCommandPalette}
        className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[9px] border px-3 text-left text-[13px] sm:max-w-[420px]"
        data-spa-search
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate">{t('quick.search')}</span>
        <kbd className="rounded border px-1.5 text-[11px]">⌘K</kbd>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border px-3 text-[13px] font-medium"
            data-spa-create
          >
            <Plus className="size-4" aria-hidden />
            {t('quick.new')}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[200px]">
          <DropdownMenuItem asChild>
            <Link to="/spa/customers?new=1" className={item}><UserPlus className="size-4" aria-hidden />{t('quick.newCustomer')}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/spa/appointments?new=1" className={item}><CalendarClock className="size-4" aria-hidden />{t('quick.newAppt')}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/spa/pos" className={item}><ShoppingBag className="size-4" aria-hidden />{t('quick.newOrder')}</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
