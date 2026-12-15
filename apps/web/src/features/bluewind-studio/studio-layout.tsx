// [BW] Các màn trực quan của bản demo (Command Center, Radar video win, Xưởng video AI, Ads & Doanh thu, Đội nhân sự AI, Brand DNA),
// nằm ở /bluewind/* và được xếp vào đúng phòng ban trên menu (xem NAV). Nền sáng như phần còn lại của AIOS; thanh tab trên cùng là các mục con
// của mục menu chứa màn đó, để qua lại với trang thật cùng nhóm. Số liệu mô phỏng 61 ngày, sinh bằng seed cố định.
import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { useLocale } from '@/lib/i18n'
import { SectionTabs } from '@/components/section-tabs'
import { useCalibration } from './lib/use-days'

export const StudioIndex = () => <Navigate to="/" replace />

export function StudioLayout() {
  const loc = useLocation()
  const locale = useLocale()
  // Màn đọc dữ liệu thật (Thư viện video, Radar đối thủ, KOL AI) thì không gắn nhãn "mô phỏng".
  const live = /^\/bluewind\/(factory|radar|kol)\/?$/.test(loc.pathname)
  const box = useRef<HTMLDivElement>(null)
  // Tải sổ đơn một lần cho cả vùng Studio: trả lời mô phỏng của agent cũng đọc cùng số với Command Center.
  useCalibration()

  // Link có #mục (vd. /bluewind/team#approvals) thì cuộn tới mục đó; đổi màn thì về đầu trang.
  useEffect(() => {
    if (loc.hash) {
      const el = document.querySelector(loc.hash)
      if (el) {
        const t = setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 160)
        return () => clearTimeout(t)
      }
    } else box.current?.scrollTo({ top: 0 })
  }, [loc.pathname, loc.hash])

  return (
    <div ref={box} className="bw-studio min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="sticky top-0 z-30 border-b border-border bg-topbar backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-1.5 lg:px-5">
          <SectionTabs className="min-w-0 flex-1" />
          {live ? (
            <span className="shrink-0 rounded-full border border-sage/35 bg-ok px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-ok-foreground">
              {locale === 'vi' ? 'Dữ liệu thật' : 'Live data'}
            </span>
          ) : (
            <span
              className="shrink-0 rounded-full border border-warn-border bg-warn px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-warn-foreground"
              title={
                locale === 'vi'
                  ? 'Số liệu 61 ngày mô phỏng bằng seed cố định để trình diễn. Số thật: Đơn hàng & tồn kho, Khách hàng (CRM), Chăm sóc Zalo.'
                  : 'Simulated 61-day figures for demonstration. Real figures: Orders & stock, Customers (CRM), Zalo Care.'
              }
            >
              {locale === 'vi' ? 'Dữ liệu mẫu' : 'Sample data'}
            </span>
          )}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-[1440px] px-3 py-4 pb-16 lg:px-5 lg:py-5"
        >
          <Outlet />
        </motion.main>
      </AnimatePresence>
    </div>
  )
}
