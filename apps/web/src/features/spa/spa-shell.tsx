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
 * Không vẽ tiêu đề trong trang: thanh header trên cùng của AIOS đã hiện tên trang;
 * `title` chỉ còn làm nhãn cho trình đọc màn hình.
 *
 * Thanh tác vụ nhanh ở đầu mọi màn (học từ HubSpot/Salesforce): ô tìm ⌘K (tìm cả khách khi đang
 * ở module spa) và nút Tạo mới — lễ tân đứng ở màn nào cũng thêm khách, đặt lịch, bán hàng được.
 */
export function SpaShell({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="spa-theme spa-page min-h-0 flex-1 overflow-y-auto overscroll-contain" role="region" aria-label={title}>
      <div className="p-5">
        <SpaQuickBar />
        {children}
      </div>
    </div>
  )
}

function SpaQuickBar() {
  const t = spaCustomerI18n.useT()
  const item = 'flex items-center gap-2 text-[13px]'
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={openCommandPalette}
        className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[9px] border px-3 text-left text-[13px] sm:max-w-[420px]"
        style={{ borderColor: 'var(--spa-border)', background: 'var(--spa-surface)', color: 'var(--spa-fg-muted)' }}
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate">{t('quick.search')}</span>
        <kbd className="rounded border px-1.5 text-[11px]" style={{ borderColor: 'var(--spa-border)' }}>⌘K</kbd>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border px-3 text-[13px] font-medium"
            style={{ background: 'var(--spa-gold-fill)', color: 'var(--spa-on-gold)', borderColor: 'var(--spa-gold-fill)' }}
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
