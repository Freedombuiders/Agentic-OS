import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PlatformIcon } from '@/components/social-icons'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, Star, UserRound } from 'lucide-react'
import { Page } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { kolI18n } from '@/i18n/kol'
import { cn } from '@/lib/utils'
import { useCastLive } from '@/features/studio/cast/cast-api'
import { useMarketingWorkspace } from '@/features/marketing/workspace/workspace-api'
import { kolImageUrl } from './kol-api'
import { KolGallery, KolFacts } from './kol-gallery'
import { KolStudio } from './kol-studio'
import { KolGrowthTab } from './kol-growth-tab'
import { KolVideosTab } from './kol-videos-tab'

const TABS = [{ id: 'overview', labelKey: 'kol.tab.overview' }, { id: 'studio', labelKey: 'kol.tab.studio' }, { id: 'videos', labelKey: 'kol.tab.videos' }, { id: 'growth', labelKey: 'kol.tab.growth' }] as const

export function KolPage() {
  const t = kolI18n.useT()
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((x) => x.id === params.get('tab')) ? params.get('tab')! : 'overview'
  const cast = useCastLive()
  const kol = cast.data?.find((c) => c.id === id)
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild><Link to="/kol"><ArrowLeft aria-hidden />{t('kol.back')}</Link></Button>
        {kol && <nav aria-label={kol.name} className="flex w-fit max-w-full flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">
          {TABS.map((x) => (
            <button key={x.id} type="button" aria-pressed={tab === x.id} onClick={() => setParams({ tab: x.id })}
              className={cn('rounded-[8px] px-2 sm:px-3 py-1.5 text-sm transition-colors', tab === x.id ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
              {t(x.labelKey)}
            </button>
          ))}
        </nav>}
      </div>
      {cast.isPending ? <Skeleton className="h-20" /> : !kol ? (
        <p className="text-sm text-muted-foreground">{t('kol.notFound')}</p>
      ) : (
        <>
          <section className="@container space-y-4 rounded-2xl border bg-card p-3 shadow-sm sm:p-5">
            <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-muted ring-1 ring-border">
                  {kol.hasImage && !imgFailed
                    ? <img src={kolImageUrl(kol.id)} alt="" className="size-full object-cover object-top" onError={() => setImgFailed(true)} />
                    : <UserRound className="size-6 text-muted-foreground" />}
                </span>
                <h1 className="text-xl font-bold tracking-tight wrap-anywhere sm:text-2xl">{kol.name}</h1>
              </div>
              <KolBrands kolId={kol.id} />
              <KolChannels kolId={kol.id} />
            </header>
            <KolFacts kol={kol} />
            {tab === 'overview' && <KolGallery key={kol.id} kol={kol} />}
          </section>
          {tab === 'studio' && <KolStudio key={kol.id} kol={kol} />}
          {(tab === 'overview' || tab === 'videos') && <KolVideosTab key={kol.id + tab} kolId={kol.id} overview={tab === 'overview'} />}
          {tab === 'growth' && <KolGrowthTab kolId={kol.id} />}
        </>
      )}
    </Page>
  )
}

/** Thương hiệu đang dùng KOL (đọc từ hồ sơ thương hiệu). */
function KolBrands({ kolId }: { kolId: string }) {
  const t = kolI18n.useT()
  const ws = useMarketingWorkspaceBrands(kolId)
  if (!ws.length) return null
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">{t('kol.brands')}:</span>
      {ws.map((b) => (
        <Link key={b.id} to={`/brands?tab=brands&brand=${encodeURIComponent(b.id)}`} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 hover:border-primary/50">
          {b.main && <Star className="size-3 fill-current text-primary" aria-label={t('kol.mainKol')} />}{b.name}
        </Link>
      ))}
    </div>
  )
}

function useMarketingWorkspaceBrands(kolId: string) {
  const q = useMarketingWorkspace()
  return (q.data?.workspace.catalog.brands ?? []).filter((b) => b.kolIds.includes(kolId)).map((b) => ({ id: b.id, name: b.name, main: b.defaultKolId === kolId }))
}

function KolChannels({ kolId }: { kolId: string }) {
  const channels = useQuery({
    queryKey: ['kol-channels', kolId],
    queryFn: () => api<{ id: string; name: string; platform: string }[]>('/channels/by-kol/' + encodeURIComponent(kolId)),
  })
  if (!channels.data?.length) return null
  return <div className="mt-2 flex flex-wrap gap-2">
    {channels.data.map(c => <Link key={c.id} to={'/channels/' + encodeURIComponent(c.id)} className="flex max-w-full items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs hover:text-primary">
      <PlatformIcon platform={c.platform} colored /><span className="truncate">{c.name}</span>
    </Link>)}
  </div>
}
