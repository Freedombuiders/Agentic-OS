// Tab "Bản đồ săn": chân dung cần tìm, câu tìm kiếm, chỉ tiêu, nguồn săn, bộ 8 tiêu chí (phiên bản).
import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, Plus, Trash2 } from 'lucide-react'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Callout, Empty, Section, Stat, useConfirm } from '../../ui/common'
import { FieldForm } from '../../ui/field-form'
import { useRecordEditor } from '../../growth-api'
import { dateVi, pct } from '../../lib/format'
import { CRITERIA, criteriaError, criteriaHistory, rankCounts, sourceStats, weeklyNeeded } from '../../domain/market-research'
import { MR_SOURCE_FIELDS } from '../../domain/market-research-data'
import { RankBadge } from './bits'
import { useMr, type Mr } from './mr-hooks'

export function MapTab() {
  const mr = useMr()
  const [editing, setEditing] = useState('')
  const { ask, dialog } = useConfirm()
  if (!mr) return null
  const { brief, criteria, profiles, sources } = mr
  const saveBrief = async (patch: Partial<typeof brief>, summary: string) => {
    if (!mr.db.meta) return toast.error('Chưa có bản ghi trạng thái hệ thống (meta).')
    await mr.actions.patch('meta', mr.db.meta.id, { mrBrief: { ...brief, ...patch } }, { summary })
  }
  const counts = rankCounts(profiles, criteria)
  const stats = sourceStats(profiles, sources, criteria)
  const best = [...stats].filter((s) => s.found).sort((a, b) => b.rankAB - a.rankAB || b.found - a.found)[0]
  const need = weeklyNeeded(profiles.length, brief.target, brief.deadline, mr.day)
  const addSource = async () => setEditing((await mr.actions.create('huntSource', { active: true }, { summary: 'Thêm nguồn săn' })).id)
  const delSource = async (s: GrowthRecord) => {
    if (await ask({ title: `Xoá nguồn “${s.name || s.id}”?`, description: 'Nguồn vào Thùng rác; hồ sơ đã gắn nguồn này giữ nguyên.', confirmText: 'Xoá', danger: true })) await mr.actions.softDelete('huntSource', s.id, 'Xoá nguồn săn')
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Đã tìm được" value={<>{profiles.length} <small className="text-xs font-normal text-muted-foreground">/ {brief.target} người</small></>} hint={<span className="mt-1 block h-1.5 overflow-hidden rounded bg-muted"><i className="block h-full bg-primary" style={{ width: `${Math.min(100, (profiles.length / Math.max(1, brief.target)) * 100)}%` }} /></span>} />
        <Stat label="Hạn hoàn thành Top 100" value={brief.deadline ? dateVi(brief.deadline) : 'Chưa đặt hạn'} hint={need !== null ? `Cần ~${need} người mỗi tuần` : brief.deadline && brief.deadline < mr.day ? 'Đã quá hạn' : 'Đặt hạn ở ô Chỉ tiêu'} />
        <Stat label="Theo hạng" value={<span className="flex flex-wrap items-center gap-1 text-base"><RankBadge rank="A" /> {counts.A} <RankBadge rank="B" /> {counts.B} <RankBadge rank="C" /> {counts.C} <RankBadge rank={null} /> {counts.none}</span>} hint={`A ≥ ${criteria.thresholdA} · B ${criteria.thresholdB}–${criteria.thresholdA - 1} · C < ${criteria.thresholdB}`} />
        <Stat label="Nguồn săn đang dùng" value={<>{sources.filter((s) => s.active).length} <small className="text-xs font-normal text-muted-foreground">nguồn</small></>} hint={best ? `Nhiều người A/B nhất: ${sources.find((s) => s.id === best.sourceId)?.name}` : 'Chưa đủ dữ liệu'} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <BriefEditors key={mr.db.meta?.revision} brief={brief} saveBrief={saveBrief} />
          <Section title="📅 Chỉ tiêu">
            <div className="grid gap-2 sm:grid-cols-2">
              <div><p className="mb-1 text-xs font-medium">Số người cần tìm</p><Input type="number" min={1} defaultValue={brief.target} key={brief.target} onBlur={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n !== brief.target) void saveBrief({ target: n }, 'Đổi chỉ tiêu số người') }} /></div>
              <div><p className="mb-1 text-xs font-medium">Hạn hoàn thành</p><Input type="date" value={brief.deadline} onChange={(e) => void saveBrief({ deadline: e.target.value }, 'Đổi hạn hoàn thành')} /></div>
            </div>
          </Section>
        </div>
        <div className="space-y-4">
          <Section title="📍 Nguồn săn" actions={<Button size="xs" onClick={() => void addSource()}><Plus /> Thêm nguồn</Button>}>
            {sources.length === 0 ? (
              <Empty>Chưa có nguồn săn. Thêm nơi anh hay tìm người: hội nhóm Facebook, hashtag TikTok, từ khoá YouTube, sự kiện…</Empty>
            ) : (
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-1">Nguồn</th><th>Loại</th><th className="text-right">Đã tìm</th><th className="text-right">Hạng A</th><th>Hiệu quả</th><th /></tr></thead>
                <tbody>
                  {sources.map((s) => {
                    const st = stats.find((x) => x.sourceId === s.id)!
                    return (
                      <tr key={s.id} className="cursor-pointer border-b last:border-0 hover:bg-muted/40" onClick={() => setEditing(s.id)}>
                        <td className="py-1.5"><b>{s.name || '(chưa đặt tên)'}</b>{s.url && <p className="max-w-44 truncate text-xs text-muted-foreground">{s.url}</p>}{!s.active && <p className="text-xs text-muted-foreground">Ngừng săn{s.note ? ` · ${s.note}` : ''}</p>}</td>
                        <td>{s.channel ? <Badge variant="secondary">{s.channel}</Badge> : '—'}</td>
                        <td className="text-right tabular-nums">{st.found}</td>
                        <td className="text-right tabular-nums">{st.rankA}</td>
                        <td>{st.effectiveness === null ? <span className="text-xs text-muted-foreground">chưa ai được chấm</span> : <span className="flex items-center gap-1.5"><span className="h-1.5 w-12 overflow-hidden rounded bg-muted"><i className="block h-full bg-emerald-500" style={{ width: `${st.effectiveness * 100}%` }} /></span>{pct(st.effectiveness, 0)}</span>}</td>
                        <td onClick={(e) => e.stopPropagation()}><Button size="icon-xs" variant="ghost" aria-label="Xoá nguồn" onClick={() => void delSource(s)}><Trash2 /></Button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table></div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">“Đã tìm”, “Hạng A” máy tự đếm từ hồ sơ. Hiệu quả = số người hạng A + B ÷ số người đã chấm đủ 8 tiêu chí từ nguồn đó. Bấm một dòng để sửa.</p>
          </Section>
          <CriteriaCard mr={mr} />
        </div>
      </div>
      {editing && <SourceDialog id={editing} onClose={() => setEditing('')} />}
      {dialog}
    </div>
  )
}

type Brief = Mr['brief']
function BriefEditors({ brief, saveBrief }: { brief: Brief; saveBrief: (patch: Partial<Brief>, summary: string) => Promise<unknown> }) {
  const [portrait, setPortrait] = useState(brief.portrait)
  const [queries, setQueries] = useState(brief.queries)
  const [tag, setTag] = useState('')
  const signals = brief.signals
  return (
    <>
          <Section title="🎯 Chân dung cần tìm">
        <Textarea rows={4} value={portrait} onChange={(e) => setPortrait(e.target.value)} placeholder="Ví dụ: Chủ doanh nghiệp 30–50 tuổi, 10–200 nhân sự, ngành mãi xanh (F&B, bán lẻ, giáo dục, spa…), đang quá tải vì việc tay và muốn tăng trưởng nhờ AI." />
        <div className="mt-2 flex items-center gap-2"><Button size="xs" disabled={portrait === brief.portrait} onClick={() => void saveBrief({ portrait }, 'Lưu chân dung cần tìm')}>Lưu chân dung</Button>{portrait !== brief.portrait && <span className="text-xs text-muted-foreground">Chưa lưu</span>}</div>
        <p className="mb-1 mt-3 text-xs font-medium">Dấu hiệu nhận ra nhanh</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {signals.map((s) => <button key={s} type="button" className="rounded-full border border-primary bg-primary/10 px-2 py-0.5 text-xs text-primary" title="Bấm để bỏ" onClick={() => void saveBrief({ signals: signals.filter((x) => x !== s) }, 'Bỏ dấu hiệu nhận ra nhanh')}>{s} ×</button>)}
          <Input className="h-7 w-48 text-xs" placeholder="+ dấu hiệu mới, Enter" value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && tag.trim()) { void saveBrief({ signals: [...signals, tag.trim()] }, 'Thêm dấu hiệu nhận ra nhanh'); setTag('') } }} />
        </div>
      </Section>
      <Section title="🔎 Câu tìm kiếm hay dùng">
        <Textarea rows={3} value={queries} onChange={(e) => setQueries(e.target.value)} placeholder={'Mỗi dòng một câu, ví dụ:\n"phần mềm quản lý chuỗi cà phê" · Facebook, YouTube'} />
        <div className="mt-2"><Button size="xs" disabled={queries === brief.queries} onClick={() => void saveBrief({ queries }, 'Lưu câu tìm kiếm')}>Lưu câu tìm kiếm</Button></div>
        {brief.queries.trim() && (
          <ul className="mt-2 space-y-1 text-sm">
            {brief.queries.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => (
              <li key={l} className="flex items-center justify-between gap-2 rounded border px-2 py-1"><span>{l}</span><Button size="xs" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(l.replace(/\s*·.*$/, '')); toast.success('Đã chép câu tìm kiếm') }}><Copy /> Chép</Button></li>
            ))}
          </ul>
        )}
      </Section>
    </>
  )
}

function SourceDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const ed = useRecordEditor('huntSource', id)
  if (!ed.record) return null
  return (
    <Dialog open onOpenChange={(o) => { if (!o) { void ed.flush().then(onClose) } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Sửa nguồn {id}</DialogTitle></DialogHeader>
        <FieldForm kind="huntSource" record={ed.record} fields={MR_SOURCE_FIELDS} onChange={ed.set} />
        <DialogFooter><span className="mr-auto" /><Button onClick={() => void ed.flush().then(onClose)}>Xong</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CriteriaCard({ mr }: { mr: Mr }) {
  const [open, setOpen] = useState(false)
  const c = mr.criteria
  const hist = criteriaHistory(mr.db.meta)
  const equal = CRITERIA.every((k) => c.weights[k.key] === c.weights[CRITERIA[0]!.key])
  return (
    <Section title={`⚖️ Bộ 8 tiêu chí · v${c.version}`} actions={<Button size="xs" variant="outline" onClick={() => setOpen(true)}>Đổi trọng số / ngưỡng…</Button>}>
      <p className="text-sm">
        {equal ? '8 tiêu chí ngang nhau.' : CRITERIA.map((k) => `${k.label} ×${c.weights[k.key]}`).join(' · ')} Hạng <b>A</b> từ {c.thresholdA} · <b>B</b> {c.thresholdB}–{c.thresholdA - 1} · <b>C</b> dưới {c.thresholdB} (thang 80).
      </p>
      <p className="mt-1 text-xs text-muted-foreground">Đổi trọng số hay ngưỡng thì lên phiên bản mới — bản cũ giữ nguyên, hồ sơ nào chấm theo bản cũ sẽ ghi rõ. Tổng điểm luôn quy về thang 80.</p>
      {hist.length > 1 && (
        <ul className="mt-2 space-y-0.5 text-xs">
          {[...hist].reverse().map((h) => <li key={h.version}><b>v{h.version}</b>{h.at ? ` · ${dateVi(h.at)}` : ''} · A ≥ {h.thresholdA}, B ≥ {h.thresholdB}{h.note ? ` — ${h.note}` : ''}</li>)}
        </ul>
      )}
      {open && <CriteriaDialog mr={mr} onClose={() => setOpen(false)} />}
    </Section>
  )
}

function CriteriaDialog({ mr, onClose }: { mr: Mr; onClose: () => void }) {
  const c = mr.criteria
  const [w, setW] = useState<Record<string, number>>({ ...c.weights })
  const [a, setA] = useState<number | null>(c.thresholdA)
  const [b, setB] = useState<number | null>(c.thresholdB)
  const [note, setNote] = useState('')
  const err = criteriaError({ weights: w, thresholdA: a, thresholdB: b })
  const save = async () => {
    const meta = mr.db.meta
    if (!meta) return toast.error('Chưa có bản ghi trạng thái hệ thống (meta).')
    const next = { weights: w, thresholdA: a!, thresholdB: b!, note, version: c.version + 1, at: new Date().toISOString() }
    await mr.actions.patch('meta', meta.id, { mrCriteria: [...criteriaHistory(meta), next] }, { summary: `Bộ tiêu chí Market Research lên v${next.version}` })
    toast.success('Đã lên phiên bản mới — tổng điểm tính lại theo bản mới')
    onClose()
  }
  const numIn = (v: number | null, set: (n: number | null) => void, step?: string) => <Input type="number" step={step} value={v ?? ''} onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value))} />
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Bộ 8 tiêu chí — tạo phiên bản v{c.version + 1}</DialogTitle></DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          {CRITERIA.map((k) => <div key={k.key}><p className="mb-1 text-xs font-medium">Trọng số · {k.label}</p>{numIn(w[k.key]!, (n) => setW({ ...w, [k.key]: n ?? 0 }), 'any')}<p className="text-[11px] text-muted-foreground">1 = bình thường, 2 = nặng gấp đôi</p></div>)}
          <div><p className="mb-1 text-xs font-medium">Ngưỡng hạng A (thang 80)</p>{numIn(a, setA)}</div>
          <div><p className="mb-1 text-xs font-medium">Ngưỡng hạng B (thang 80)</p>{numIn(b, setB)}</div>
        </div>
        <div><p className="mb-1 text-xs font-medium">Vì sao đổi (ghi vào lịch sử)</p><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: Mức độ chi trả quan trọng gấp đôi" /></div>
        {err && <Callout tone="danger">{err}</Callout>}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Huỷ</Button><Button disabled={!!err} onClick={() => void save()}>Lưu phiên bản v{c.version + 1}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
