import { Link, useLocation, useNavigate } from 'react-router'
import { Bot, Moon, Search, Sun, AudioLines } from 'lucide-react'
import { useJarvis } from '@/features/jarvis/jarvis-context'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { findNavEntry, EXTRA_PAGES, type ShellKey } from '@/app/nav'
import { openCommandPalette } from '@/components/command-palette'
import { setLocale, useLocale } from '@/lib/i18n'
import { shellI18n } from '@/i18n/shell'
import { useSystemSummary } from '@/lib/system-summary'
import { setThemeMode, useTheme } from '@/lib/theme'

/** Tên trang cho các đường dẫn chi tiết không nằm trong menu. */
function detailCrumb(pathname: string): { parentKey?: ShellKey; titleKey: ShellKey } | null {
  if (/^\/runs\/[^/]+/.test(pathname)) return { parentKey: 'nav.runs', titleKey: 'nav.detail.runDetail' }
  if (/^\/skills\/[^/]+/.test(pathname)) return { parentKey: 'nav.skills', titleKey: 'nav.detail.runSkill' }
  if (/^\/kol\/[^/]+/.test(pathname)) return { parentKey: 'nav.kol', titleKey: 'nav.detail.kol' }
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
  const locale = useLocale()
  const dark = mode === 'dark'
  const themeLabel = t(dark ? 'header.themeLight' : 'header.themeDark')
  const languageLabel = locale === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'
  const connections = t('header.connectedOf', { connected: sys.connected, total: sys.total }) + ' ' + t('header.connectedSuffix')
  const tool = 'inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:size-9'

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
    <header className="sticky top-0 z-10 flex h-(--header-height) shrink-0 items-center border-b bg-card px-2 lg:gap-1 lg:px-5">
      <SidebarTrigger aria-label={t('header.menu')} className="size-10 lg:mr-1 lg:-ml-2 lg:size-9" />
      <nav aria-label={t('header.breadcrumb')} className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
        {parent && (
          <>
            <span className="hidden truncate text-muted-foreground lg:block">{parent}</span>
            <span aria-hidden className="hidden text-muted-foreground lg:block">›</span>
          </>
        )}
        <span title={title} className="truncate font-semibold">{title}</span>
      </nav>

      <button
        type="button"
        onClick={openCommandPalette}
        aria-label={t('header.searchPlaceholder')}
        className={`${tool} lg:mr-3 lg:w-auto lg:gap-2 lg:border lg:bg-background lg:px-3 xl:w-80`}
      >
        <Search className="size-4" />
        <span className="hidden flex-1 text-left text-[13px] lg:block">{t('header.search')}</span>
        <kbd className="hidden rounded border bg-card px-1.5 text-xs xl:block">⌘ K</kbd>
      </button>

      <Link to="/connections" title={connections} aria-label={connections} className={`${tool} lg:w-auto lg:gap-2 lg:px-2`}>
        <Bot className="size-[18px]" />
        <span className="hidden text-xs font-medium tabular-nums lg:inline">{connections}</span>
      </Link>

      <button
        type="button"
        onClick={() => (status?.bot.exists || status?.ceo?.id ? toggleDock() : navigate('/jarvis'))}
        className="relative inline-flex size-10 shrink-0 items-center justify-center gap-1.5 sm:w-auto rounded-lg px-2 text-[13px] font-medium transition-colors hover:bg-muted lg:h-9"
      >
        <span className={`size-2 rounded-full bg-nav-accent max-sm:absolute max-sm:top-1.5 max-sm:right-1.5 ${call ? 'motion-safe:animate-pulse ring-4 ring-nav-accent/20' : ''}`} />
        <AudioLines className="size-4 sm:hidden" aria-hidden />
        <span className="max-sm:sr-only">Jarvis</span>
      </button>

      <span className="mx-1 hidden h-5 border-l sm:block" />
      <button type="button" title={languageLabel} aria-label={languageLabel}
        onClick={() => setLocale(locale === 'vi' ? 'en' : 'vi')}
        className={`${tool} text-xs font-semibold uppercase`}>
        {locale}
      </button>
      <button type="button" title={themeLabel} aria-label={themeLabel}
        onClick={() => setThemeMode(dark ? 'light' : 'dark')} className={tool}>
        {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
      </button>
    </header>
  )
}
