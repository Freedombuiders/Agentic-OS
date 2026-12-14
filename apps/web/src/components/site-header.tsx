import { Link, useLocation, useNavigate } from 'react-router'
import { Bot, Moon, Search, Sun } from 'lucide-react'
import { useJarvis } from '@/features/jarvis/jarvis-context'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { findNavEntry, EXTRA_PAGES, type ShellKey } from '@/app/nav'
import { openCommandPalette } from '@/components/command-palette'
import { LanguageSwitcher } from '@/components/language-switcher'
import { shellI18n } from '@/i18n/shell'
import { useSystemSummary } from '@/lib/system-summary'
import { setThemeMode, useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

/** Tên trang cho các đường dẫn chi tiết không nằm trong menu. */
function detailCrumb(pathname: string): { parentKey?: ShellKey; titleKey: ShellKey } | null {
  if (/^\/runs\/[^/]+/.test(pathname)) return { parentKey: 'nav.runs', titleKey: 'nav.detail.runDetail' }
  if (/^\/skills\/[^/]+/.test(pathname)) return { parentKey: 'nav.skills', titleKey: 'nav.detail.runSkill' }
  if (/^\/kol\/[^/]+/.test(pathname)) return { parentKey: 'nav.videoStudio.characters', titleKey: 'nav.detail.kol' }
  const extra = EXTRA_PAGES.find((p) => pathname.startsWith(p.to))
  if (extra) return { parentKey: extra.parentKey, titleKey: extra.titleKey }
  return null
}

export function SiteHeader() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { status, call, toggleDock } = useJarvis()
  const { mode } = useTheme()
  const sys = useSystemSummary()
  const t = shellI18n.useT()
  const calling = !!call

  const current = findNavEntry(pathname)
  const detail = detailCrumb(pathname)
  const tab = new URLSearchParams(search).get('tab') ?? ''
  const tabOf = (to: string) => new URLSearchParams(to.split('?')[1] ?? '').get('tab') ?? ''
  const sub =
    current?.item.children?.find((c) => c.to.split('?')[0] === pathname && tabOf(c.to) === tab) ??
    current?.item.children?.find((c) => c.to.split('?')[0] === pathname)

  let parent: string | null = null
  let title = t('nav.notFound')
  if (detail) {
    parent = detail.parentKey ? t(detail.parentKey) : null
    title = t(detail.titleKey)
  } else if (pathname === '/care' && tab === 'broadcasts') {
    parent = t('nav.zaloCare')
    title = t('nav.broadcasts')
  } else if (current) {
    if (sub && sub.title !== current.item.title && current.item.children?.[0]?.to !== sub.to) {
      parent = t(current.item.titleKey)
      title = t(sub.titleKey)
    } else {
      title = t(current.item.titleKey)
    }
  }

  return (
    <header className="sticky top-0 z-10 flex min-h-[48px] shrink-0 flex-wrap items-center gap-2 border-b bg-topbar px-3 py-1.5 backdrop-blur-md lg:px-5">
      <SidebarTrigger className="-ml-1 md:hidden" />
      <nav aria-label={t('header.breadcrumb')} className="flex min-w-0 flex-[1_1_140px] items-center gap-1.5 text-[13px]">
        {parent && (
          <>
            <span className="truncate text-muted-foreground">{parent}</span>
            <span aria-hidden className="text-muted-foreground">›</span>
          </>
        )}
        <span className="truncate font-medium">{title}</span>
      </nav>

      <button
        type="button"
        onClick={openCommandPalette}
        className="hidden h-8 min-w-[180px] flex-[0_1_300px] items-center gap-2 rounded-[8px] border border-input bg-card px-2.5 text-[12.5px] text-muted-foreground hover:border-ring/50 sm:flex"
      >
        <Search className="size-[14px]" />
        <span className="flex-1 truncate text-left">{t('header.searchPlaceholder')}</span>
        <span className="flex gap-[3px]">
          <kbd className="rounded border border-input px-1 text-[10px]">⌘</kbd>
          <kbd className="rounded border border-input px-1 text-[10px]">K</kbd>
        </span>
      </button>

      <Link
        to="/connections"
        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-input bg-card pr-2.5 pl-1.5 text-[12.5px] hover:border-ring/50"
      >
        <span className="flex size-5 items-center justify-center rounded-[5px] bg-ink-tile text-white">
          <Bot className="size-3" />
        </span>
        <span>
          <b className="font-semibold">{t('header.connectedOf', { connected: sys.connected, total: sys.total })}</b> {t('header.connectedSuffix')}
        </span>
      </Link>

      <button
        type="button"
        onClick={() => (status?.bot.exists || status?.ceo?.id ? toggleDock() : navigate('/jarvis'))}
        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-input bg-card px-2.5 text-[12.5px] font-medium hover:border-ring/50"
      >
        <span className="relative flex size-2.5">
          {calling && <span className="absolute inset-0 animate-ping rounded-full bg-orange-400/70" />}
          <span className="relative size-2.5 rounded-full bg-gradient-to-br from-orange-400 to-orange-700" />
        </span>
        Jarvis
      </button>

      <LanguageSwitcher />

      <div role="group" aria-label={t('header.theme')} className="flex gap-0.5 rounded-[9px] border bg-muted p-[2px]">
        {([['light', t('header.themeLight'), Sun], ['dark', t('header.themeDark'), Moon]] as const).map(([m, label, Icon]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setThemeMode(m)}
            className={cn(
              'inline-flex h-[26px] items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium',
              mode === m ? 'bg-card text-foreground shadow-xs dark:bg-popover' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-[13px]" />
            {label}
          </button>
        ))}
      </div>
    </header>
  )
}
