// Tab "Phễu khách": kanban theo trạng thái (kéo thẻ hoặc chọn để đổi), "Hôm nay cần liên hệ", tỉ lệ đi tiếp từng tầng.
import { useState } from 'react'
import { Phone } from 'lucide-react'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { Section } from '../../ui/common'
import { pct } from '../../lib/format'
import { MR_CONVERTED_LABEL, MR_INTAKE_LABEL, MR_STATUS_LABEL } from '../../domain/market-research-data'
import { FUNNEL_STATUSES, contactState, evaluate, funnelCounts, intakeFunnelCounts, intakeStage, isIntake, nextZoom, profileName } from '../../domain/market-research'
import { dateTimeVi } from '../../lib/format'
import { Avatar, DueDate, FitBadges, RankBadge } from './bits'
import { useMr, useOpenProfile } from './mr-hooks'
import { useConfirm } from '../../ui/common'
import { useChangeIntakeStage } from './mr-hooks'

export function FunnelTab() {
  const mr = useMr()
  const { open } = useOpenProfile()
  const { ask, dialog } = useConfirm()
  const intakeChange = useChangeIntakeStage(mr, open)
  const profiles = mr?.profiles ?? []
  const self = profiles.filter((p) => !isIntake(p))
  const reg = profiles.filter(isIntake)
  const [mode, setMode] = useState<'tu-tiep-can' | 'dang-ky'>(self.length || !reg.length ? 'tu-tiep-can' : 'dang-ky')
  const [sel, setSel] = useState('')
  const [over, setOver] = useState('')
  if (!mr) return null
  const isSelf = mode === 'tu-tiep-can'
  const day = mr.day
  const due = self.filter((p) => p.status !== 'loai' && p.status !== 'da-chuyen-doi' && ['late', 'today'].includes(contactState(p.nextContactDate, day))).sort((a, b) => a.nextContactDate.localeCompare(b.nextContactDate))
  const tiers = isSelf
    ? funnelCounts(self).map((t) => ({ key: t.status, label: MR_STATUS_LABEL[t.status]!, ...t }))
    : intakeFunnelCounts(reg).map((t) => ({ key: t.status, label: MR_INTAKE_LABEL[t.status]!, ...t }))
  const dropKey = isSelf ? 'loai' : 'khong-chot'
  const dropLabel = isSelf ? 'Loại' : 'Không chốt'
  const items = isSelf ? self : reg
  const stageOf = (p: GrowthRecord) => (isSelf ? p.status : intakeStage(p))
  const labelOf = (k: string) => (isSelf ? MR_STATUS_LABEL[k] : MR_INTAKE_LABEL[k]) ?? k
  const columns = [...tiers.map((t) => t.key), dropKey].filter((k) => !sel || k === sel)
  const maxReached = Math.max(1, ...tiers.map((t) => t.reached))

  const moveSelf = async (p: GrowthRecord, to: string) => {
    if (p.status === to) return
    if (to === 'loai') {
      const why = await ask<string>({ title: `Loại ${profileName(p)}?`, description: 'Hồ sơ vẫn giữ — chỉ đổi trạng thái. Lý do được ghi lại để tab Kiểm chứng so sánh.', input: { label: 'Lý do loại (bắt buộc)', required: true }, confirmText: 'Loại', danger: true })
      if (!why?.trim()) return
      await mr.actions.patch('researchProfile', p.id, { status: to, dropReason: why.trim() }, { summary: `Market Research → Loại: ${why.trim()}` })
      return
    }
    await mr.actions.patch('researchProfile', p.id, { status: to }, { summary: `Market Research → ${MR_STATUS_LABEL[to]}` })
  }
  const move = (p: GrowthRecord, to: string) => void (isSelf ? moveSelf(p, to) : intakeChange.change(p, to))
  const allKeys = [...(isSelf ? FUNNEL_STATUSES : tiers.map((t) => t.key)), dropKey]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="group">
        <span className="text-sm font-medium">Phễu</span>
        {(['tu-tiep-can', 'dang-ky'] as const).map((m) => (
          <button key={m} type="button" className={cn('rounded-full border px-3 py-1 text-xs', mode === m && 'border-primary bg-primary/10 text-primary')} onClick={() => { setMode(m); setSel('') }}>{m === 'tu-tiep-can' ? `Tự tiếp cận · ${self.length}` : `Khách đăng ký · ${reg.length}`}</button>
        ))}
        <span className="text-xs text-muted-foreground">{isSelf ? 'Người mình chủ động tìm trên mạng, nhắn tin, gặp gỡ.' : 'Khách tự điền đơn từ quảng cáo — chặng tự chuyển khi nhập đơn, hẹn Zoom, Zoom diễn ra, ký hợp đồng.'}</span>
      </div>

      {isSelf && (
        <Section title="📞 Hôm nay cần liên hệ" actions={<span className="text-xs text-muted-foreground">{due.length} người · {due.filter((p) => contactState(p.nextContactDate, day) === 'late').length} quá hạn</span>}>
          {due.length ? (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {due.map((p) => (
                <button key={p.id} type="button" className="flex items-center gap-2 rounded-md border p-2 text-left hover:bg-muted/50" onClick={() => open(p.id, 'table')}>
                  <Avatar profile={p} size={32} />
                  <span className="min-w-0 flex-1"><b className="block truncate text-sm">{profileName(p)}</b><span className="block truncate text-xs text-muted-foreground">{(p.contacts ?? []).length ? p.contacts[p.contacts.length - 1].content || '—' : p.whyNoticed || '—'}</span></span>
                  <DueDate date={p.nextContactDate} day={day} />
                </button>
              ))}
            </div>
          ) : <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Phone className="size-4" />Không có ai tới hạn hôm nay. Đặt ngày ở ô “Hẹn liên hệ lần sau” trong phiếu.</p>}
        </Section>
      )}

      <div className="space-y-1">
        {[...tiers, { key: dropKey, label: dropLabel, count: items.filter((p) => stageOf(p) === dropKey).length, reached: 0, rateFromPrev: null as number | null }].map((t, i, all) => (
          <button key={t.key} type="button" onClick={() => setSel(sel === t.key ? '' : t.key)} onDragOver={(e) => { e.preventDefault(); setOver(`t-${t.key}`) }} onDragLeave={() => setOver('')} onDrop={(e) => { e.preventDefault(); setOver(''); const id = e.dataTransfer.getData('text/kw-mr'); const p = id && mr.db.get('researchProfile', id); if (p) move(p, t.key) }}
            className={cn('flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted/50', sel === t.key && 'bg-primary/10', over === `t-${t.key}` && 'ring-2 ring-primary')}>
            <span className="w-28 shrink-0 font-medium">{t.label}</span>
            <span className="h-4 flex-1 overflow-hidden rounded bg-muted"><i className={cn('block h-full', i === all.length - 1 ? 'bg-rose-400' : 'bg-primary/70')} style={{ width: `${i === all.length - 1 ? Math.min(100, (t.count / maxReached) * 100) : (t.reached / maxReached) * 100}%` }} /></span>
            <span className="w-24 shrink-0 text-right tabular-nums">{t.count}{i < all.length - 1 && t.rateFromPrev !== null ? ` · đi tiếp ${pct(t.rateFromPrev, 0)}` : ''}</span>
          </button>
        ))}
      </div>
      {sel && <p className="text-sm">Đang xem tầng <b>{labelOf(sel)}</b> · {items.filter((p) => stageOf(p) === sel).length} người <button type="button" className="ml-2 text-xs text-primary underline" onClick={() => setSel('')}>Xem mọi tầng</button></p>}

      <div className="flex gap-3 overflow-x-auto pb-2">
        {columns.map((k) => {
          const col = items.filter((p) => stageOf(p) === k).sort((a, b) => (evaluate(b, mr.criteria).total ?? -1) - (evaluate(a, mr.criteria).total ?? -1))
          return (
            <div key={k} className={cn('w-60 shrink-0 space-y-2 rounded-lg border bg-muted/20 p-2', over === k && 'ring-2 ring-primary')} onDragOver={(e) => { e.preventDefault(); setOver(k) }} onDragLeave={() => setOver('')} onDrop={(e) => { e.preventDefault(); setOver(''); const id = e.dataTransfer.getData('text/kw-mr'); const p = id && mr.db.get('researchProfile', id); if (p) move(p, k) }}>
              <div className="flex items-center justify-between text-sm font-semibold"><span>{labelOf(k)}</span><Badge variant="secondary">{col.length}</Badge></div>
              {col.map((p) => {
                const e = evaluate(p, mr.criteria)
                const z = nextZoom(p)
                return (
                  <div key={p.id} draggable onDragStart={(ev) => { ev.dataTransfer.setData('text/kw-mr', p.id); ev.dataTransfer.effectAllowed = 'move' }} role="button" tabIndex={0} title="Kéo sang cột khác để đổi · bấm để mở phiếu" className="cursor-grab space-y-1.5 rounded-md border bg-background p-2 text-left hover:shadow-sm" onClick={() => open(p.id, 'table')} onKeyDown={(ev) => ev.key === 'Enter' && open(p.id, 'table')}>
                    <div className="flex items-center gap-2"><Avatar profile={p} size={28} /><span className="min-w-0 flex-1"><b className="block truncate text-sm">{profileName(p)}</b><span className="block truncate text-xs text-muted-foreground">{isSelf ? `${e.total ?? '–'}/80` : p.phone || p.nextPlace || '—'}</span></span><RankBadge rank={e.rank} /></div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {isSelf ? (
                        <>
                          <FitBadges profile={p} />
                          {k === 'da-chuyen-doi' ? <span>→ {MR_CONVERTED_LABEL[p.convertedAs] ?? '—'}</span> : k === 'loai' ? <span>Lý do: {p.dropReason || '—'}</span> : <DueDate date={p.nextContactDate} day={day} />}
                        </>
                      ) : k === 'khong-chot' ? <span>Lý do: {p.dropReason || '—'}</span> : z ? <Badge variant="secondary">Zoom {dateTimeVi(String(z.scheduledAt))}</Badge> : <span className="text-muted-foreground">{p.nextPlace || 'chưa hẹn Zoom'}</span>}
                    </div>
                    <select className="h-6 w-full rounded border bg-transparent px-1 text-[11px]" aria-label={`Chuyển ${profileName(p)} sang`} value={k} onClick={(ev) => ev.stopPropagation()} onChange={(ev) => move(p, ev.target.value)}>
                      {allKeys.map((x) => <option key={x} value={x}>{labelOf(x)}</option>)}
                    </select>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">{isSelf ? 'Kéo thẻ sang cột khác, hoặc thả lên một tầng của phễu, để đổi trạng thái. Chuyển sang “Loại” bắt buộc ghi lý do.' : 'Chặng tự chuyển: nhập đơn → Mới đăng ký · hẹn Zoom → Đã hẹn Zoom · “Đã diễn ra” → Đã tư vấn · ghi hợp đồng đã ký → Đã chốt. Chuyển “Không chốt” bắt buộc ghi lý do.'}</p>
      {dialog}
      {intakeChange.dialog}
    </div>
  )
}
