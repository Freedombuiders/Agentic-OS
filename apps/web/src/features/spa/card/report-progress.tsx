// Bảng "Tiến triển tình trạng": mỗi buổi có báo cáo một hàng, mỗi chỉ số là trung bình các vùng đo trong buổi,
// kèm mũi tên so với báo cáo liền trước. Đây là chỗ tư vấn viên chỉ cho khách thấy liệu trình có tác dụng.
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { SPA_SCALP_METRICS, type SpaScalpMetric, type SpaSessionReport } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { spaReportI18n } from '@/i18n/spa-report'
import { dateVi } from './format'
import { SpaEmpty, SpaPanel, SpaTd, SpaTh } from './ui'
import { SpaGradeChip } from './report-dialog'

/** Trung bình các vùng đã đo của một chỉ số; null = buổi đó không đo chỉ số này. */
export function metricAvg(r: SpaSessionReport, m: SpaScalpMetric): number | null {
  const xs = r.metrics.filter((x) => x.metric === m).map((x) => x.score)
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null
}

function Trend({ now, prev }: { now: number | null; prev: number | null }) {
  if (now === null || prev === null) return null
  const d = now - prev
  if (d === 0) return <Minus className="size-3" aria-label="=" style={{ color: 'var(--spa-fg-muted)' }} />
  const Icon = d > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className="spa-num inline-flex items-center text-[10px]" style={{ color: d > 0 ? 'var(--spa-ok)' : 'var(--spa-danger)' }}>
      <Icon className="size-3" aria-hidden />
      {d > 0 ? `+${d}` : d}
    </span>
  )
}

export function SpaReportProgress({ reports, onOpen }: { reports: SpaSessionReport[]; onOpen: (r: SpaSessionReport) => void }) {
  const t = spaReportI18n.useT()
  return (
    <SpaPanel title={t('progress.title')} desc={t('progress.desc')}>
      {reports.length === 0 ? (
        <SpaEmpty title={t('progress.empty')} body={t('progress.emptyBody')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <SpaTh>{t('progress.session')}</SpaTh>
                <SpaTh>{t('progress.overall')}</SpaTh>
                {SPA_SCALP_METRICS.map((m) => (
                  <SpaTh key={m}>{t(`metric.${m}`)}</SpaTh>
                ))}
                <SpaTh>{t('progress.photos')}</SpaTh>
                <SpaTh />
              </tr>
            </thead>
            <tbody>
              {reports.map((r, i) => {
                const prev = i > 0 ? reports[i - 1]! : null
                return (
                  <tr key={r.id} style={{ borderTop: '1px solid var(--spa-border-sub)' }}>
                    <SpaTd className="spa-num">
                      {r.seq ?? '—'}
                      <span className="ml-1.5 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                        {r.used_at ? dateVi(r.used_at) : ''}
                      </span>
                    </SpaTd>
                    <SpaTd className="spa-num">
                      {r.scan_score === null ? '—' : (
                        <span className="inline-flex items-center gap-1">
                          {r.scan_score} <Trend now={r.scan_score} prev={prev?.scan_score ?? null} />
                        </span>
                      )}
                      {r.scan_type && <span className="ml-1 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{r.scan_type}</span>}
                    </SpaTd>
                    {SPA_SCALP_METRICS.map((m) => {
                      const v = metricAvg(r, m)
                      return (
                        <SpaTd key={m} className="spa-num">
                          {v === null ? '—' : (
                            <span className="inline-flex items-center gap-1">
                              {v} <SpaGradeChip score={v} /> <Trend now={v} prev={prev ? metricAvg(prev, m) : null} />
                            </span>
                          )}
                        </SpaTd>
                      )
                    })}
                    <SpaTd className="spa-num">{r.photos.length}</SpaTd>
                    <SpaTd>
                      <Button size="sm" variant="ghost" onClick={() => onOpen(r)}>{t('action.open')}</Button>
                    </SpaTd>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </SpaPanel>
  )
}
