// [BW] Bluewind Studio: 6 màn trực quan của bản demo (Command Center, Video Radar, Video Factory, Ads & Revenue, Đội Wind,
// Brand DNA) lồng trong AIOS. Số liệu là mô phỏng 61 ngày, sinh bằng seed cố định; số thật nằm ở Bán hàng đa kênh, CRM, Chăm sóc Zalo.
import { useEffect, useRef } from 'react'
import { Navigate, NavLink, Outlet, useLocation } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Bot, Brain, Clapperboard, LayoutDashboard, LineChart, Radar, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { navText, type ShellKey } from '@/app/nav'

export const STUDIO_PAGES: { to: string; key: ShellKey; icon: typeof Radar; star?: boolean }[] = [
  { to: '/bluewind/center', key: 'nav.bw.center', icon: LayoutDashboard },
  { to: '/bluewind/radar', key: 'nav.bw.radar', icon: Radar, star: true },
  { to: '/bluewind/factory', key: 'nav.bw.factory', icon: Clapperboard, star: true },
  { to: '/bluewind/ads', key: 'nav.bw.ads', icon: LineChart, star: true },
  { to: '/bluewind/team', key: 'nav.bw.team', icon: Bot },
  { to: '/bluewind/brand', key: 'nav.bw.brand', icon: Brain },
]

export const StudioIndex = () => <Navigate to="/bluewind/center" replace />

export function StudioLayout() {
  const loc = useLocation()
  const locale = useLocale()
  const box = useRef<HTMLDivElement>(null)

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
      <div className="sticky top-0 z-30 border-b border-line bg-[#140f10]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center gap-1.5 overflow-x-auto px-6 py-2.5">
          <div className="mr-3 flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-wine-deep to-wine ring-1 ring-pink/30 shadow-[0_8px_24px_-10px_rgba(231,190,197,0.6)]">
              <span className="font-serif text-[12px] font-bold tracking-[0.06em] text-pink-soft">BN</span>
            </div>
            <div className="leading-tight">
              <div className="wordmark text-[12px] text-paper">BLUEWIND</div>
              <div className="text-[9.5px] font-medium tracking-[0.26em] text-pink-deep uppercase">Studio</div>
            </div>
          </div>
          {STUDIO_PAGES.map((p) => (
            <NavLink key={p.to} to={p.to} className="shrink-0">
              {({ isActive }) => (
                <span
                  className={cn(
                    'relative flex items-center gap-2 rounded-xl px-3 py-1.5 text-[12.5px] transition-colors',
                    isActive ? 'text-paper' : 'text-mute hover:bg-white/[0.04] hover:text-fg',
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="bw-studio-tab"
                      className="absolute inset-0 rounded-xl border border-pink/25 bg-gradient-to-r from-pink/15 to-pink/[0.03]"
                      transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }}
                    />
                  )}
                  <p.icon className={cn('relative h-3.5 w-3.5', isActive ? 'text-pink' : 'text-dim')} strokeWidth={1.8} />
                  <span className="relative">{navText(p.key, locale)}</span>
                  {p.star && <Sparkles className="relative h-3 w-3 text-gold/60" />}
                </span>
              )}
            </NavLink>
          ))}
          <div className="flex-1" />
          <span
            className="shrink-0 rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider whitespace-nowrap text-gold uppercase"
            title={
              locale === 'vi'
                ? 'Số liệu 61 ngày mô phỏng bằng seed cố định để trình diễn. Số thật: Bán hàng đa kênh, CRM, Chăm sóc Zalo.'
                : 'Simulated 61-day figures for demonstration. Real figures: Omnichannel sales, CRM, Zalo Care.'
            }
          >
            {locale === 'vi' ? 'Dữ liệu mô phỏng' : 'Simulated data'}
          </span>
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
