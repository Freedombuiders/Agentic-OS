import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { PageHeader } from '@/components/page-header'
import { ScopeBar } from '@/components/scope-bar'
import { kaneI18n } from '@/i18n/kane'
import { cn } from '@/lib/utils'
import { AlertTriangle } from 'lucide-react'
import { useBoard, useIdeas, useKaneHealth } from './kane-api'
import { KaneSettingsButton } from './settings-dialog'

export const HUB_TABS = [
  { id: 'dream100', label: 'Dream 100', labelKey: 'hub.tab.dream100' },
  { id: 'format', label: 'Formats', labelKey: 'hub.tab.format' },
  { id: 'ideas', label: 'Ideas', labelKey: 'hub.tab.ideas' },
  { id: 'production', label: 'Production', labelKey: 'hub.tab.production' },
  { id: 'calendar', label: 'Calendar', labelKey: 'hub.tab.calendar' },
  { id: 'results', label: 'Results', labelKey: 'hub.tab.results' },
  { id: 'audit', label: 'Audit', labelKey: 'hub.tab.audit' },
] as const

export function ContentHub() {
  const t = kaneI18n.useT()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const ideas = useIdeas()
  const health = useKaneHealth()
  const board = useBoard()
  const current = HUB_TABS.find((tab) => pathname === `/content/${tab.id}`)?.id ?? 'production'
  const inbox = (ideas.data ?? []).filter((i) => i.status === 'inbox').length
  const active = (board.data?.jobs ?? []).filter((j) => j.stage !== 'ranked' && j.stage !== 'discarded').length
  const broken = Object.entries(health.data?.roles ?? {}).filter(([, r]) => !r.ok)
  const count: Record<string, number> = { 'ideas': inbox, 'production': active }
  return (
    <>
      <PageHeader
        title={t('hub.title')}
        description={t('hub.desc')}
        actions={
          <div className="flex max-w-full items-center gap-2">
          <KaneSettingsButton />
          <nav aria-label={t('hub.navAria')} className="max-w-full overflow-x-auto">
            <ol className="flex w-max items-center gap-1 rounded-[10px] border bg-card p-1 shadow-2xs">
              {HUB_TABS.map((tab, i) => {
                const on = tab.id === current
                return (
                  <li key={tab.id} className="flex items-center gap-1">
                    {i > 0 ? <span className="h-px w-2.5 bg-wire" aria-hidden /> : null}
                    <button type="button" aria-current={on ? 'step' : undefined} onClick={() => navigate(`/content/${tab.id}`)}
                      className={cn('flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium transition-colors', on ? 'bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-muted')}>
                      <span className={cn('flex size-4 items-center justify-center rounded-full text-[10px] font-semibold', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{i + 1}</span>
                      {t(tab.labelKey)}
                      {count[tab.id] ? <span className="rounded-full bg-primary px-1.5 text-[10.5px] font-semibold text-primary-foreground" aria-label={t('hub.itemsAria', { count: count[tab.id] })}>{count[tab.id]}</span> : null}
                    </button>
                  </li>
                )
              })}
            </ol>
          </nav>
          </div>
        }
      />
      {broken.length ? (
        <div role="alert" className="mx-3 mt-2.5 flex flex-wrap items-start gap-2 rounded-[14px] border border-warn-border bg-warn px-3 py-2 text-sm text-warn-foreground lg:mx-5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('hub.healthTitle', { roles: broken.map(([k]) => t(`settings.role.${k as 'writer'}`)).join(', ') })}</p>
            <p className="text-xs">{broken[0]![1].error}</p>
          </div>
        </div>
      ) : null}
      <div className="px-3 pt-2.5 lg:px-5"><ScopeBar /></div>
      <div className="flex min-h-0 flex-1 flex-col px-3 pt-2.5 pb-2 lg:px-5 [&>*]:min-h-0">
        <Outlet />
      </div>
    </>
  )
}

/** /dream cũ → /content/dream100, giữ nguyên query string. */
export function DreamRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/content/dream100${search}`} replace />
}
