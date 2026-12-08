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
      <div className="sticky top-0 z-30 border-b border-line bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-6 py-2">
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[10px] bg-gradient-to-br from-wine-deep to-wine ring-1 ring-pink/30 shadow-[0_8px_24px_-10px_rgba(140,70,85,0.6)]">
              <span className="font-serif text-[11px] font-bold tracking-[0.06em] text-[#f3d3d8]">BN</span>
            </div>
            <span className="wordmark text-[11.5px] text-paper">BLUEWIND</span>
          </div>
          <SectionTabs className="flex-1" />
          {live ? (
            <span className="shrink-0 rounded-full border border-sage/40 bg-sage/15 px-2.5 py-1 text-[10px] font-semibold tracking-wider whitespace-nowrap text-sage-bright uppercase">
              {locale === 'vi' ? 'Dữ liệu thật' : 'Live data'}
            </span>
          ) : (
          <span
            className="shrink-0 rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider whitespace-nowrap text-gold uppercase"
            title={
              locale === 'vi'
                ? 'Số liệu 61 ngày mô phỏng bằng seed cố định để trình diễn. Số thật: Đơn hàng & tồn kho, Khách hàng (CRM), Chăm sóc Zalo.'
                : 'Simulated 61-day figures for demonstration. Real figures: Orders & stock, Customers (CRM), Zalo Care.'
            }
          >
            {locale === 'vi' ? 'Dữ liệu mô phỏng' : 'Simulated data'}
          </span>
          )}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-[1440px] px-6 py-7"
        >
          <Outlet />
        </motion.main>
      </AnimatePresence>
    </div>
  )
}
