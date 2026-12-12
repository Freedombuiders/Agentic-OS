import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { DreamVideo, ThumbnailTemplateId } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { dreamApi, fmtViews, thumbSrc } from '@/features/dream/dream-api'
import { ThumbnailsLibrary, jobsRefetchInterval } from './thumbnails-library'
import { TemplatesGrid } from './thumbnails-templates'
import { ThumbnailsPanel } from './thumbnails-panel'
import { thumbnailsApi } from './thumbnails-api'
import { thumbnailsI18n } from '@/i18n/learn'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type Tab = 'templates' | 'inspiration' | 'library'
type Sort = 'views' | 'newest'
const ALL_CREATORS = '__ALL__'

export function ThumbnailsPage() {
  const t = thumbnailsI18n.useT()
  const locale = useLocale()
  const [tab, setTab] = useState<Tab>('templates')
  const [creator, setCreator] = useState(ALL_CREATORS)
  const [sort, setSort] = useState<Sort>('views')
  const [selId, setSelId] = useState<string | null>(null)
  const [tpls, setTpls] = useState<ThumbnailTemplateId[]>([])
  const toggleTpl = (id: ThumbnailTemplateId) => setTpls((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))
  const jobs = useQuery({ queryKey: ['thumbnails', 'jobs'], queryFn: thumbnailsApi.jobs, refetchInterval: (q) => jobsRefetchInterval(q.state.data) })

  const videos = useQuery({ queryKey: ['thumbnails', 'dream'], queryFn: () => dreamApi.videos({ sort: 'views', limit: 120 }) })
  const withThumb = useMemo(() => (videos.data ?? []).filter((v) => v.thumbnail), [videos.data])
  const creators = useMemo(() => [...new Set(withThumb.map((v) => v.channelName))].sort(), [withThumb])
  const shown = useMemo(() => {
    const l = withThumb.filter((v) => creator === ALL_CREATORS || v.channelName === creator)
    return sort === 'views' ? [...l].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)) : [...l].sort((a, b) => (b.postedAt ?? '').localeCompare(a.postedAt ?? ''))
  }, [withThumb, creator, sort])
  const selected: DreamVideo | undefined = withThumb.find((v) => v.id === selId)

  return (
    <Page wide>
      <PageTitle
        title={t('title')}
        description={t('desc')}
        actions={
          <div className="flex w-fit gap-0.5 rounded-[9px] border bg-muted p-[2px]">
            {([['templates', t('tab.templates')], ['inspiration', t('tab.inspiration')], ['library', t('tab.library')]] as const).map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} className={cn('h-[26px] rounded-[6px] px-3 text-[12px] font-medium text-muted-foreground', tab === k && 'bg-card text-foreground shadow-xs')}>{label}{k === 'library' && (jobs.data?.length ?? 0) > 0 ? <span className="ml-1.5 rounded-full bg-violet-600 px-1.5 text-[10px] text-white">{jobs.data?.length}</span> : null}</button>
            ))}
          </div>
        }
      />

      <div className="flex flex-wrap gap-5">
        <div className="min-w-0 flex-[2_1_540px]">
          {tab === 'library' ? (
            <ThumbnailsLibrary jobs={jobs} />
          ) : tab === 'templates' ? (
            <TemplatesGrid selected={tpls} onToggle={toggleTpl} />
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {[ALL_CREATORS, ...creators].map((c) => (
                  <button key={c} onClick={() => setCreator(c)} className={cn('h-[30px] rounded-full border px-3 text-[12.5px] font-medium', creator === c ? 'border-violet-600 bg-violet-600 text-white' : 'bg-card text-muted-foreground')}>{c === ALL_CREATORS ? t('filter.all') : c}</button>
                ))}
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t('sort.aria')} className="ml-auto h-8 rounded-[9px] border bg-card px-2 text-[12.5px]">
                  <option value="views">{t('sort.views')}</option>
                  <option value="newest">{t('sort.newest')}</option>
                </select>
              </div>
              {videos.isLoading ? <p className="text-sm text-muted-foreground">{t('loading')}</p> : null}
              {!videos.isLoading && shown.length === 0 ? (
                <div className="rounded-[14px] border bg-card p-10 text-center text-sm text-muted-foreground shadow-xs">
                  {t('empty.before')}<Link to="/content/dream100" className="text-primary underline">Dream 100</Link>{t('empty.after')}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {shown.map((v) => (
                    <button key={v.id} onClick={() => setSelId(v.id)} className={cn('overflow-hidden rounded-[14px] border bg-card text-left shadow-xs', selId === v.id && 'ring-2 ring-violet-500')}>
                      <img src={thumbSrc(v.thumbnail as string)} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-video w-full bg-muted object-cover" />
                      <div className="p-3">
                        <div className="line-clamp-2 text-[13px] font-medium">{v.title}</div>
                        <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span className="truncate">{v.channelName}</span><span>{t('views', { views: fmtViews(v.views, locale) })}</span></div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <ThumbnailsPanel selected={selected} onClearSource={() => setSelId(null)} templates={tpls} onToggleTemplate={toggleTpl} onSent={() => setTab('library')} />
      </div>
    </Page>
  )
}
