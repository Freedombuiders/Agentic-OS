// Tab Videos: danh sách video theo công thức 8 bước, lọc theo sản phẩm, tạo video, mở chi tiết.
import { useState } from 'react'
import { Clapperboard, Plus } from 'lucide-react'
import { BW_CONCEPTS } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { bluewindI18n } from '@/i18n/bluewind'
import { PanelHead } from '../studio/flow/ui'
import { useProducts, useVideos } from './bluewind-api'
import { Chip, EmptyBox, ErrorLine, StepBar, useBwLabels } from './bluewind-parts'
import { VideoDetail, VideoStatusChip } from './video-detail'
import { VideoDialog } from './video-dialog'

const ALL = '__all'

export function VideosTab() {
  const t = bluewindI18n.useT()
  const labels = useBwLabels()
  const products = useProducts()
  const [filter, setFilter] = useState<string>(ALL)
  const list = useVideos(filter === ALL ? undefined : filter)
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const videos = list.data ?? []
  const productOf = (id: string) => (products.data ?? []).find((p) => p.id === id) ?? null
  const opened = openId ? videos.find((v) => v.id === openId) ?? null : null

  return (
    <div className="space-y-4">
      <PanelHead icon={<Clapperboard />} title={t('tab.videos')} desc={t('videos.desc')}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger size="sm" className="w-44" aria-label={t('videos.filterProduct')}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('videos.allProducts')}</SelectItem>
                {(products.data ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button onClick={() => setCreating(true)}><Plus />{t('videos.new')}</Button>
          </div>
        } />

      {list.isError ? <ErrorLine title={t('videos.loadFailed')} error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-[14px]" />)}</div> : null}
      {list.data && videos.length === 0 ? (
        <EmptyBox icon={<Clapperboard />} title={t('videos.emptyTitle')} desc={t('videos.emptyDesc')}>
          <Button onClick={() => setCreating(true)}><Plus />{t('videos.new')}</Button>
        </EmptyBox>
      ) : null}

      {videos.length > 0 ? (
        <div className="overflow-hidden rounded-[14px] border bg-card shadow-xs">
          <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_9rem_minmax(0,0.9fr)] gap-3 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground lg:grid">
            <span>{t('videos.col.title')}</span><span>{t('videos.col.concept')}</span><span>{t('videos.col.color')}</span><span>{t('videos.col.step')}</span><span>{t('videos.col.result')}</span>
          </div>
          {videos.map((v) => {
            const product = productOf(v.productId)
            const concept = BW_CONCEPTS.find((c) => c.id === v.conceptId)
            const color = product?.colors.find((c) => c.id === v.colorId)
            const sec = v.qc ? v.qc.durationSec : v.scenes.reduce((n, s) => n + s.durationSec, 0)
            const errors = v.lint?.issues.filter((i) => i.severity === 'error').length ?? 0
            return (
              <button key={v.id} type="button" onClick={() => setOpenId(v.id)}
                className="grid w-full grid-cols-1 items-center gap-x-3 gap-y-1.5 border-b px-4 py-3 text-left last:border-b-0 hover:bg-tint/40 focus-visible:bg-tint/40 focus-visible:outline-none lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_9rem_minmax(0,0.9fr)]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{v.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{product?.name ?? v.productId}</p>
                </div>
                <div className="flex min-w-0 items-center gap-1.5">
                  <Chip tone="tint">{v.conceptId}</Chip>
                  <span className="truncate text-xs text-muted-foreground">{concept ? labels.pillar(concept.pillar) : ''} · {t(`voice.${v.voiceMode}`)}</span>
                </div>
                <span className="truncate text-xs">{color?.name ?? v.colorId}</span>
                <div className="flex items-center gap-2"><StepBar status={v.status} compact /></div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <VideoStatusChip status={v.status} />
                  {sec > 0 ? <Chip>{Math.round(sec)}s</Chip> : null}
                  {v.qc ? <Chip tone={v.qc.ok ? 'ok' : 'bad'}>{v.qc.ok ? t('qc.pass') : t('qc.fail')}</Chip> : null}
                  {errors > 0 ? <Chip tone="bad">{t('videos.lintErrors', { count: errors })}</Chip> : null}
                </div>
              </button>
            )
          })}
        </div>
      ) : null}

      <VideoDialog open={creating} defaultProductId={filter === ALL ? undefined : filter}
        onClose={() => setCreating(false)} onCreated={(v) => { setCreating(false); setOpenId(v.id) }} />
      <VideoDetail open={openId !== null} video={opened} loading={list.isFetching} product={opened ? productOf(opened.productId) : null}
        onClose={() => setOpenId(null)} />
    </div>
  )
}
