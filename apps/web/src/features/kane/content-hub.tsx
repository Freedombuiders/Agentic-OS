import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { PageHeader } from '@/components/page-header'
import { kaneI18n } from '@/i18n/kane'
import { cn } from '@/lib/utils'
import { useBoard, useIdeas } from './kane-api'

export const HUB_TABS = [
  { id: 'dream100', label: 'Dream 100', labelKey: 'hub.tab.dream100' },
  { id: 'format', label: 'Formats', labelKey: 'hub.tab.format' },
  { id: 'y-tuong', label: 'Ideas', labelKey: 'hub.tab.ideas' },
  { id: 'san-xuat', label: 'Production', labelKey: 'hub.tab.production' },
  { id: 'ket-qua', label: 'Results', labelKey: 'hub.tab.results' },
] as const

export function ContentHub() {
  const t = kaneI18n.useT()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const ideas = useIdeas()
  const board = useBoard()
  const current = HUB_TABS.find((tab) => pathname === `/content/${tab.id}`)?.id ?? 'san-xuat'
  const inbox = (ideas.data ?? []).filter((i) => i.status === 'inbox').length
  const active = (board.data?.jobs ?? []).filter((j) => j.stage !== 'ranked' && j.stage !== 'discarded').length
  const count: Record<string, number> = { 'y-tuong': inbox, 'san-xuat': active }
  return (
    <>
      <PageHeader
        title={t('hub.title')}
        description={t('hub.desc')}
        actions={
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
        }
      />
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
