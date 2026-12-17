// Lenxy SMP — khối Sale & Marketing của màn Tổng quan: chi quảng cáo, ROAS/CAC ghép với doanh thu spa,
// khách theo nguồn và hiệu quả bài đăng. Số quảng cáo/bài đăng do module Marketing của AIOS đồng bộ;
// chưa nối thì ô tương ứng mời nối thay vì hiện số 0 dễ hiểu nhầm.
import { Link } from 'react-router'
import { ArrowRight, BadgeDollarSign, ExternalLink, Heart, MousePointerClick, Target, TrendingUp, UserPlus } from 'lucide-react'
import { Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { spaFinanceI18n } from '@/i18n/spa-finance'
import { SpaPanel, SpaStat, SpaTableSkeleton, useSpaChartColors, vnd, vndShort } from './parts'
import { SpaRankBars } from './dashboard-charts'
import { useSpaMarketingReport } from './api'

const n0 = (v: number) => new Intl.NumberFormat('vi-VN').format(Math.round(v))
const pct = (v: number | null, d = 2) => (v === null ? '—' : `${v.toFixed(d)}%`)
const x2 = (v: number | null) => (v === null ? '—' : `${v.toFixed(2)}×`)

function Invite({ text, cta, to }: { text: string; cta: string; to: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-6 text-center text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
      <span>{text}</span>
      <Link to={to} className="inline-flex items-center gap-1 font-medium hover:underline" style={{ color: 'var(--spa-gold)' }}>
        {cta}
        <ArrowRight className="size-3" aria-hidden />
      </Link>
    </div>
  )
}

export function SpaMarketingSection({ from, to }: { from: string; to: string }) {
  const t = spaFinanceI18n.useT()
  const C = useSpaChartColors()
  const q = useSpaMarketingReport({ from, to })
  // Không có quyền xem báo cáo khách hàng → ẩn cả khối, giống các ô báo cáo phụ khác.
  if (q.isError) return null
  const d = q.data
  const ads = d?.ads
  const content = d?.content
  const connected = !!ads?.connected
  const days = (ads?.by_day ?? []).filter((x) => x.spend > 0).length
  const budgetPct = ads?.monthly_budget ? Math.round((ads.spend / ads.monthly_budget) * 100) : null

  return (
    <section className="mt-5" aria-label={t('mk.title')}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('mk.title')}</h2>
          <p className="text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('mk.desc')}</p>
        </div>
        <div className="text-right text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
          {ads?.last_synced_at ? <div>{t('mk.synced', { t: new Date(ads.last_synced_at).toLocaleString('vi-VN') })}</div> : null}
          {ads?.mixed_currency ? <div style={{ color: 'var(--spa-warn)' }}>{t('mk.mixed')}</div> : null}
        </div>
      </div>

      {/* KPI: tiền chi → ra được gì (kết quả, khách mới, doanh thu) → nội dung kéo được bao nhiêu tương tác. */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {q.isPending ? (
          Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[86px] animate-pulse rounded-[var(--spa-radius)]" style={{ background: 'var(--spa-surface-2)' }} />)
        ) : (
          <>
            <SpaStat
              dense
              label={t('mk.kpi.spend')}
              value={connected ? vnd(ads?.spend) : '—'}
              hint={!connected ? t('mk.noAds') : budgetPct !== null ? t('mk.kpi.spendBudget', { p: budgetPct }) : t('mk.kpi.spendDays', { n: days })}
              tone={connected ? 'gold' : 'muted'}
              icon={<BadgeDollarSign className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('mk.kpi.roas')}
              value={x2(d?.kpi.roas ?? null)}
              hint={d?.kpi.roas_facebook != null ? t('mk.kpi.roasFb', { v: x2(d.kpi.roas_facebook) }) : t('mk.kpi.roasHint')}
              title={t('mk.kpi.roasHint')}
              tone={d?.kpi.roas == null ? 'muted' : d.kpi.roas >= 1 ? 'ok' : 'danger'}
              icon={<TrendingUp className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('mk.kpi.cac')}
              value={vnd(d?.kpi.cac)}
              hint={t('mk.kpi.cacHint', { n: d?.sales.new_customers ?? 0 })}
              tone={d?.kpi.cac == null ? 'muted' : 'normal'}
              icon={<UserPlus className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('mk.kpi.cpa')}
              value={vnd(ads?.cpa)}
              hint={t('mk.kpi.cpaHint', { n: n0(ads?.results ?? 0) })}
              tone={ads?.cpa == null ? 'muted' : 'normal'}
              icon={<Target className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('mk.kpi.ctr')}
              value={pct(ads?.ctr ?? null)}
              hint={t('mk.kpi.ctrHint', { c: vndShort(ads?.cpc), m: vndShort(ads?.cpm) })}
              tone={ads?.ctr == null ? 'muted' : 'normal'}
              icon={<MousePointerClick className="size-3.5" aria-hidden />}
            />
            <SpaStat
              dense
              label={t('mk.kpi.eng')}
              value={pct(content?.engagement_rate ?? null)}
              hint={t('mk.kpi.engHint', { n: content?.posts ?? 0, v: n0(content?.views ?? 0) })}
              tone={content?.engagement_rate == null ? 'muted' : 'normal'}
              icon={<Heart className="size-3.5" aria-hidden />}
            />
          </>
        )}
      </div>

      {/* Quảng cáo: chi theo ngày (rộng) + chiến dịch + khách mới theo nguồn. */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-4">
        <SpaPanel dense title={t('mk.ch.spendDay')} className="lg:col-span-2">
          {q.isPending ? (
            <SpaTableSkeleton rows={4} cols={4} />
          ) : !connected ? (
            <Invite text={t('mk.noAds')} cta={t('mk.noAdsDo')} to="/marketing/ads" />
          ) : !(ads?.by_day.length) ? (
            <p className="py-8 text-center text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{t('ov.ch.empty')}</p>
          ) : (
            <div className="w-full" style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 200 }}>
                <ComposedChart data={ads.by_day.map((x) => ({ ...x, label: `${x.day.slice(8, 10)}/${x.day.slice(5, 7)}` }))} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: C.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={12} />
                  <YAxis tick={{ fill: C.axis, fontSize: 11 }} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => vndShort(Number(v))} />
                  <Tooltip
                    cursor={{ fill: C.cursor }}
                    contentStyle={{ background: C.tooltipBg, border: `1px solid ${C.grid}`, borderRadius: 10, fontSize: 12 }}
                    labelStyle={{ color: C.tooltipFg }}
                    formatter={(v, _n, item) => [`${vnd(Number(v))} · ${n0(Number((item?.payload as { results?: number })?.results ?? 0))} ${t('mk.ch.results').toLowerCase()}`, t('mk.ch.spend')]}
                  />
                  <Bar dataKey="spend" fill={C.gross} radius={[3, 3, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </SpaPanel>
        <SpaPanel dense title={t('mk.ch.campaigns')}>
          {q.isPending ? (
            <SpaTableSkeleton rows={5} cols={2} />
          ) : !connected ? (
            <Invite text={t('mk.noAds')} cta={t('mk.noAdsDo')} to="/marketing/ads" />
          ) : (
            <SpaRankBars
              empty={t('ov.ch.empty')}
              limit={5}
              otherLabel={t('ov.ch.other')}
              rows={(ads?.campaigns ?? []).map((c) => ({
                key: c.id,
                label: c.name,
                value: c.spend,
                sub: c.results > 0 ? t('mk.ch.campaignSub', { n: n0(c.results), c: vndShort(c.cpa) }) : t('mk.ch.campaignNoRes'),
              }))}
            />
          )}
        </SpaPanel>
        <SpaPanel dense title={t('mk.ch.newBySource')}>
          {q.isPending ? (
            <SpaTableSkeleton rows={5} cols={2} />
          ) : (
            <SpaRankBars
              empty={t('ov.ch.empty')}
              limit={5}
              otherLabel={t('ov.ch.other')}
              color={C.paid}
              format={n0}
              rows={(d?.sales.sources ?? []).map((s) => ({ key: s.source_id ?? '__none', label: s.name, value: s.new_customers }))}
            />
          )}
        </SpaPanel>
      </div>

      {/* Nội dung & doanh thu theo nguồn. */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-4">
        <SpaPanel dense title={t('mk.ch.revBySource')}>
          {q.isPending ? (
            <SpaTableSkeleton rows={5} cols={2} />
          ) : (
            <SpaRankBars
              empty={t('ov.ch.empty')}
              limit={5}
              otherLabel={t('ov.ch.other')}
              rows={(d?.sales.sources ?? []).map((s) => ({ key: s.source_id ?? '__none', label: s.name, value: s.paid, sub: t('mk.ch.revBySourceSub', { n: s.buyers }) }))}
            />
          )}
        </SpaPanel>
        <SpaPanel dense title={t('mk.ch.topPosts')} className="lg:col-span-2">
          {q.isPending ? (
            <SpaTableSkeleton rows={5} cols={3} />
          ) : !(content?.top.length) ? (
            <Invite text={t('mk.noPosts')} cta={t('mk.noPostsDo')} to="/marketing/channels" />
          ) : (
            <ol className="space-y-1.5">
              {content.top.map((p, i) => (
                <li key={p.id} className="flex items-center gap-2 text-xs">
                  <span className="spa-num w-4 shrink-0 text-right" style={{ color: 'var(--spa-fg-muted)' }}>{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate" style={{ color: 'var(--spa-fg-body)' }} title={p.title}>
                      {p.title || '—'}
                    </span>
                    <span className="block truncate text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                      {p.platform} · {p.channel_name}
                      {p.published_at ? ` · ${new Date(p.published_at).toLocaleDateString('vi-VN')}` : ''}
                    </span>
                  </span>
                  {p.views || p.engagements ? (
                    <span className="spa-num shrink-0 text-right">
                      <span className="block font-medium" style={{ color: 'var(--spa-fg)' }}>{n0(p.engagements)} {t('mk.ch.eng')}</span>
                      <span className="block text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{n0(p.views)} {t('mk.ch.views')}</span>
                    </span>
                  ) : (
                    <span className="shrink-0 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('mk.ch.notMeasured')}</span>
                  )}
                  {p.permalink ? (
                    <a href={p.permalink} target="_blank" rel="noreferrer" className="shrink-0" aria-label={p.title} style={{ color: 'var(--spa-fg-muted)' }}>
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </SpaPanel>
        <SpaPanel dense title={t('mk.ch.platforms')}>
          {q.isPending ? (
            <SpaTableSkeleton rows={4} cols={2} />
          ) : (
            <SpaRankBars
              empty={t('mk.noPosts')}
              limit={5}
              color={C.paid}
              format={n0}
              rows={(content?.by_platform ?? []).map((b) => ({ key: b.platform, label: b.platform, value: b.views, sub: t('mk.ch.platformSub', { n: b.posts }) }))}
            />
          )}
        </SpaPanel>
      </div>
    </section>
  )
}
