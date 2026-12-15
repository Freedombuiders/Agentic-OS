// /kol/:id: hồ sơ KOL (nhân vật thư viện cast). Tab: Video (?tab=videos, mặc định) và Growth (?tab=growth).
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, Star, UserRound } from 'lucide-react'
import { Page } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { kolI18n } from '@/i18n/kol'
import { cn } from '@/lib/utils'
import { useCast } from '@/features/studio/cast/cast-api'
import { useMarketingWorkspace } from '@/features/marketing/workspace/workspace-api'
import { kolImageUrl } from './kol-api'
import { KolGrowthTab } from './kol-growth-tab'
import { KolVideosTab } from './kol-videos-tab'

const TABS = [{ id: 'videos', labelKey: 'kol.tab.videos' }, { id: 'growth', labelKey: 'kol.tab.growth' }] as const

export function KolPage() {
  const t = kolI18n.useT()
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((x) => x.id === params.get('tab')) ? params.get('tab')! : 'videos'
  const cast = useCast()
  const kol = cast.data?.find((c) => c.id === id)
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <Page>
      <div><Button variant="ghost" size="sm" asChild><Link to="/kol"><ArrowLeft aria-hidden />{t('kol.back')}</Link></Button></div>
      {cast.isPending ? <Skeleton className="h-20" /> : !kol ? (
        <p className="text-sm text-muted-foreground">{t('kol.notFound')}</p>
      ) : (
        <>
          <header className="flex items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border bg-muted">
              {kol.hasImage && !imgFailed
                ? <img src={kolImageUrl(kol.id)} alt={kol.name} className="size-full object-cover object-top" onError={() => setImgFailed(true)} />
                : <UserRound className="size-7 text-muted-foreground" />}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold">{kol.name}</h1>
              <p className="line-clamp-2 text-sm text-muted-foreground">{kol.role || t('kol.noRole')}</p>
              <KolBrands kolId={kol.id} />
            </div>
          </header>
          <nav aria-label={kol.name} className="inline-flex w-fit gap-0.5 rounded-[10px] border bg-muted p-[3px]">
            {TABS.map((x) => (
              <button key={x.id} type="button" aria-pressed={tab === x.id} onClick={() => setParams({ tab: x.id })}
                className={cn('rounded-[8px] px-3 py-1.5 text-sm transition-colors', tab === x.id ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
                {t(x.labelKey)}
              </button>
            ))}
          </nav>
          {tab === 'videos' && <KolVideosTab kolId={kol.id} />}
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
