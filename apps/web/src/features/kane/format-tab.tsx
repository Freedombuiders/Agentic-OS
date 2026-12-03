import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Pencil, Plus, RefreshCw, Send, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  KANE_DOWN_DRIVERS, KANE_DOWN_LABELS, KANE_FORMAT_STATUSES, KANE_FORMAT_STATUS_LABELS, KANE_HYPOTHESIS_LABELS, KANE_MEDIA_LABELS, KANE_UP_DRIVERS, KANE_UP_LABELS,
  type KaneFormatStatus, type KaneGsbRow, type KaneHypothesis,
} from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { FormatDialog, GsbDialog, HypothesisDialog, MARK } from './format-dialogs'
import { errMsg, fmtNum, kaneApi, kaneKeys, useFormatDetail, useFormats, useKaneMutation } from './kane-api'
import { Chip, EmptyState, TierChip } from './kane-ui'

const statusTone = (s: KaneFormatStatus) => (s === 'confirmed' ? 'ok' : s === 'watching' ? 'warn' : 'muted') as 'ok' | 'warn' | 'muted'

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-0.5 text-lg font-semibold">{value}</p></div>
}

export function FormatTab() {
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<'all' | KaneFormatStatus>('all')
  const [formatOpen, setFormatOpen] = useState<'new' | 'edit' | null>(null)
  const [gsbRow, setGsbRow] = useState<KaneGsbRow | 'new' | null>(null)
  const [hyp, setHyp] = useState<KaneHypothesis | 'new' | null>(null)
  const formats = useFormats()
  const list = (formats.data ?? []).filter((f) => filter === 'all' || f.status === filter)
  const selId = params.get('f') ?? list[0]?.id ?? null
  const detail = useFormatDetail(selId)
  const select = (id: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('f', id); else n.delete('f'); return n }, { replace: true })
  const keys = [kaneKeys.formats, ['kane', 'format']]

  const recompute = useKaneMutation(() => kaneApi.recompute(selId as string), { keys, ok: 'Đã chạy lại GSB.' })
  const gen = useKaneMutation(() => kaneApi.formatIdeas(selId as string), { keys: [], ok: () => toast.success('Đã giao bot Chiến lược sinh 20 ý tưởng. Ý tưởng mới sẽ hiện ở tab Ý tưởng.') })
  const delGsb = useKaneMutation((id: string) => kaneApi.deleteGsb(id), { keys })
  const delHyp = useKaneMutation((id: string) => kaneApi.deleteHypothesis(id), { keys })
  const lesson = useKaneMutation((id: string) => kaneApi.hypothesisToLessons(id), { keys, ok: 'Đã gửi sang sổ bài học.' })
  const delFormat = useKaneMutation(() => kaneApi.deleteFormat(selId as string), { keys, ok: () => { toast.success('Đã xoá format.'); select(null) } })

  const d = detail.data
  const f = d?.format
  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo trạng thái format">
          {(['all', ...KANE_FORMAT_STATUSES] as const).map((s) => (
            <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={cn('rounded-full border px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring', filter === s ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent')}>
              {s === 'all' ? 'Tất cả' : KANE_FORMAT_STATUS_LABELS[s]}
            </button>
          ))}
          <Button size="xs" className="ml-auto" onClick={() => setFormatOpen('new')}><Plus /> Tạo format</Button>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pb-4">
          {formats.isLoading ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20" />) : formats.isError ? (
            <p className="text-sm text-destructive">Không tải được format: {errMsg(formats.error)}</p>
          ) : list.length === 0 ? (
            <EmptyState title="Chưa có format nào.">
              <p>Format là kiểu video lặp lại và ăn ở nhiều creator. Tạo tay, hoặc bấm "→ Format" trên video ở tab Dream 100.</p>
            </EmptyState>
          ) : list.map((x) => (
            <button key={x.id} type="button" onClick={() => select(x.id)} aria-current={x.id === selId} className={cn('w-full rounded-lg border bg-card p-3 text-left outline-none transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring', x.id === selId && 'border-primary bg-primary/5')}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug">{x.name}</p>
                <Chip tone={statusTone(x.status)}>{KANE_FORMAT_STATUS_LABELS[x.status]}</Chip>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{KANE_MEDIA_LABELS[x.media]} · lặp {x.repeatCount} lần · {x.gsbCount.gold + x.gsbCount.silver + x.gsbCount.bronze} mẫu</p>
              <p className="mt-1.5 text-xs text-muted-foreground">Bài của mình: <span className="font-medium text-foreground">{x.results.gold} Gold · {x.results.silver} Silver · {x.results.bronze} Bronze</span>{x.results.pending ? ` · ${x.results.pending} chờ` : ''}</p>
            </button>
          ))}
        </div>
      </aside>

      <section className="min-h-0 min-w-0 overflow-y-auto overscroll-contain pb-6">
        {!selId ? <EmptyState title="Chọn một format ở bên trái để xem chi tiết." /> : detail.isLoading ? <Skeleton className="h-96" /> : detail.isError || !f || !d ? (
          <p className="text-sm text-destructive">Không tải được format: {errMsg(detail.error)}</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold">{f.name}</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip tone={statusTone(f.status)}>{KANE_FORMAT_STATUS_LABELS[f.status]}</Chip>
                  <Chip>{KANE_MEDIA_LABELS[f.media]}</Chip>
                  {f.skill ? <Chip title="Skill viết">{f.skill}</Chip> : null}
                  {f.coreDrivers.map((k) => <Chip key={k} tone="info">{KANE_UP_LABELS[k]}</Chip>)}
                </div>
                {f.sources.length ? <p className="text-xs text-muted-foreground">Nguồn: {f.sources.join(', ')}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setFormatOpen('edit')}><Pencil /> Sửa</Button>
                <Button variant="outline" size="sm" aria-label="Xoá format" onClick={() => { if (window.confirm(`Xoá format "${f.name}"?`)) delFormat.mutate(undefined) }}><Trash2 /></Button>
                <Button variant="outline" size="sm" disabled={recompute.isPending} onClick={() => recompute.mutate(undefined)}><RefreshCw className={recompute.isPending ? 'animate-spin' : ''} /> Chạy lại GSB</Button>
                <Button size="sm" disabled={gen.isPending} onClick={() => gen.mutate(undefined)}><Sparkles /> Sinh 20 ý tưởng</Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Mức nền" value={fmtNum(f.baselineViews)} />
              <Stat label="Ngưỡng Gold" value={fmtNum(f.goldThreshold)} />
              <Stat label="Ngưỡng Bronze" value={fmtNum(f.bronzeThreshold)} />
              <Stat label="Mẫu đã chấm" value={String(d.gsb.length)} />
            </div>

            {f.beats.length ? (
              <Card><CardContent className="space-y-2 p-4">
                <h3 className="text-sm font-semibold">Các nhịp</h3>
                <ol className="flex gap-2 overflow-x-auto pb-1">
                  {f.beats.map((b, i) => (
                    <li key={i} className="min-w-36 shrink-0 rounded-md border bg-muted/40 p-2 text-xs">
                      <p className="text-muted-foreground">{b.at || `Nhịp ${i + 1}`}</p><p className="font-medium">{b.label}</p>{b.note ? <p className="text-muted-foreground">{b.note}</p> : null}
                    </li>
                  ))}
                </ol>
              </CardContent></Card>
            ) : null}

            <Card><CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Bảng Gold · Silver · Bronze</h3><Button size="xs" variant="outline" onClick={() => setGsbRow('new')}><Plus /> Thêm dòng</Button></div>
              {d.gsb.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">Chưa có mẫu nào. Thêm tay hoặc bấm "→ Format" trên video Dream 100.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead><tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-1.5 pr-2 font-medium">Hạng</th><th className="pr-2 font-medium">Video</th><th className="pr-2 text-right font-medium">Lượt xem</th><th className="pr-2 font-medium">EOV</th>
                      {KANE_UP_DRIVERS.map((k) => <th key={k} className="px-1 text-center font-medium" title={KANE_UP_LABELS[k]}>{KANE_UP_LABELS[k].slice(0, 4)}↑</th>)}
                      {KANE_DOWN_DRIVERS.map((k) => <th key={k} className="px-1 text-center font-medium" title={KANE_DOWN_LABELS[k]}>{KANE_DOWN_LABELS[k].slice(0, 4)}↓</th>)}
                      <th />
                    </tr></thead>
                    <tbody>
                      {d.gsb.map((r) => (
                        <tr key={r.id} className="border-b last:border-0">
                          <td className="py-1.5 pr-2"><TierChip tier={r.tier} /></td>
                          <td className="max-w-56 pr-2"><span className="line-clamp-2">{r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="hover:underline">{r.title}</a> : r.title}</span></td>
                          <td className="pr-2 text-right tabular-nums">{fmtNum(r.views)}</td>
                          <td className="pr-2 text-xs">{r.eov || '—'}</td>
                          {[...r.up, ...r.down].map((m, i) => <td key={i} className="px-1 text-center" aria-label={['không', 'một phần', 'có'][m]}>{MARK[m] ?? '○'}</td>)}
                          <td className="whitespace-nowrap text-right">
                            <Button size="icon-xs" variant="ghost" aria-label={`Sửa dòng ${r.title}`} onClick={() => setGsbRow(r)}><Pencil /></Button>
                            <Button size="icon-xs" variant="ghost" aria-label={`Xoá dòng ${r.title}`} onClick={() => { if (window.confirm('Xoá dòng này?')) delGsb.mutate(r.id) }}><Trash2 /></Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-xs text-muted-foreground">● có · ◐ một phần · ○ không. Cột ↑ là 5 yếu tố đẩy lên, cột ↓ là 4 yếu tố kéo xuống.</p>
            </CardContent></Card>

            <Card><CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Giả thuyết</h3><Button size="xs" variant="outline" onClick={() => setHyp('new')}><Plus /> Thêm giả thuyết</Button></div>
              {d.hypotheses.length === 0 ? <p className="py-3 text-center text-sm text-muted-foreground">Chưa có giả thuyết. Ví dụ: "H1: hook bằng con số cụ thể ăn hơn hook câu hỏi".</p> : (
                <ul className="divide-y">
                  {d.hypotheses.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-start gap-2 py-2 text-sm">
                      <Badge variant="outline">{h.code}</Badge>
                      <div className="min-w-0 flex-1"><p>{h.text}</p>{h.evidence ? <p className="text-xs text-muted-foreground">{h.evidence}</p> : null}</div>
                      <Chip tone={h.status === 'da-kiem-chung' ? 'ok' : h.status === 'bi-bac-bo' ? 'warn' : 'info'}>{KANE_HYPOTHESIS_LABELS[h.status]}</Chip>
                      <Button size="xs" variant="outline" disabled={!!h.lessonPath || lesson.isPending} onClick={() => lesson.mutate(h.id)}><Send /> {h.lessonPath ? 'Đã ở sổ bài học' : 'Gửi sang sổ bài học'}</Button>
                      <Button size="icon-xs" variant="ghost" aria-label={`Sửa ${h.code}`} onClick={() => setHyp(h)}><Pencil /></Button>
                      <Button size="icon-xs" variant="ghost" aria-label={`Xoá ${h.code}`} onClick={() => { if (window.confirm('Xoá giả thuyết này?')) delHyp.mutate(h.id) }}><Trash2 /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent></Card>
            {f.notes ? <p className="whitespace-pre-wrap text-sm text-muted-foreground">{f.notes}</p> : null}
          </div>
        )}
      </section>

      <FormatDialog open={formatOpen !== null} onOpenChange={(o) => { if (!o) setFormatOpen(null) }} format={formatOpen === 'edit' ? (f ?? null) : null} onSaved={(nf) => { if (formatOpen === 'new') select(nf.id) }} />
      {selId ? <GsbDialog open={gsbRow !== null} onOpenChange={(o) => { if (!o) setGsbRow(null) }} formatId={selId} row={gsbRow === 'new' ? null : gsbRow} /> : null}
      {selId ? <HypothesisDialog open={hyp !== null} onOpenChange={(o) => { if (!o) setHyp(null) }} formatId={selId} hyp={hyp === 'new' ? null : hyp} /> : null}
    </div>
  )
}
