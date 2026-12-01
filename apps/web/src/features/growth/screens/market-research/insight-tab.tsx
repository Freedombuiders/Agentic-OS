// Tab "Tổng hợp": chân dung nhóm WHO 10X — điểm trung bình, mô hình kiếm tiền, Việc·Đau·Sướng, chủ đề, động lực, gói giải pháp, đối thủ, nguồn săn, địa điểm, câu nói đáng giá.
import { useState, type ReactNode } from 'react'
import type { GrowthRecord } from '@aios/shared'
import { cn } from '@/lib/utils'
import { Section, Stat } from '../../ui/common'
import { num, pct } from '../../lib/format'
import { CRITERIA, arr, ideaGroups, countMulti, countNeeds, criteriaAverages, builderStats, evaluate, profileName, rankOf, sourceStats, unmetNeeds, type Counted } from '../../domain/market-research'
import { MR_BUILDERS, MR_NEED_DEFS, MR_NEED_KINDS, MR_QUOTE_KINDS } from '../../domain/market-research-data'
import { Avatar } from './bits'
import { useMr, useOpenProfile } from './mr-hooks'
import { Radar, Sunburst, WhoPanel, type Picked } from './insight-graphics'

function Bars({ rows, max, tone = 'bg-primary', empty = 'Chưa có dữ liệu.' }: { rows: { label: string; value: number; text?: string; b?: number | null }[]; max?: number; tone?: string; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  const m = max ?? Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,10rem)_1fr_3rem] items-center gap-2 text-xs sm:grid-cols-[minmax(0,14rem)_1fr_3rem]">
          <span className="truncate" title={r.label}>{r.label}</span>
          <span className="relative h-3 overflow-hidden rounded bg-muted"><i className={cn('absolute inset-y-0 left-0 block', tone)} style={{ width: `${(r.value / m) * 100}%` }} />{r.b != null && <i className="absolute inset-y-1 left-0 block bg-emerald-600/80" style={{ width: `${(r.b / m) * 100}%` }} />}</span>
          <span className="text-right tabular-nums">{r.text ?? r.value}</span>
        </li>
      ))}
    </ul>
  )
}
const toRows = (l: Counted[], n = 8) => l.slice(0, n).map((c) => ({ label: c.label, value: c.count }))
const locationCounts = (list: GrowthRecord[]): Counted[] => {
  const m = new Map<string, Counted>()
  for (const p of list) { const l = (p.nextPlace || p.residence || '').trim(); if (l) { const o = m.get(l.toLowerCase()); if (o) o.count++; else m.set(l.toLowerCase(), { label: l, count: 1 }) } }
  return [...m.values()].sort((a, b) => b.count - a.count)
}

export function InsightTab() {
  const mr = useMr()
  const { open } = useOpenProfile()
  const [group, setGroup] = useState('all')
  const [picked, setPicked] = useState<Picked | null>(null)
  if (!mr) return null
  const { criteria, profiles } = mr
  const scored = profiles.map((p) => ({ p, e: evaluate(p, criteria) }))
  const sel = scored.filter(({ p, e }) => group === 'all' || (group === 'A' ? rankOf(e.total, criteria) === 'A' : group === 'kh' ? p.fitCustomer : group === 'dt' ? p.fitPartner : p.fitAffiliate)).map((x) => x.p)
  const full = scored.filter((x) => x.e.total !== null)
  const avgAll = criteriaAverages(sel)
  const avgA = criteriaAverages(scored.filter((x) => x.e.rank === 'A').map((x) => x.p))
  const mean = full.length ? full.reduce((a, x) => a + (x.e.total ?? 0), 0) / full.length : null
  const sorted = avgAll.filter((a) => a.avg !== null).sort((a, b) => (a.avg ?? 0) - (b.avg ?? 0))
  const weak = sorted[0]
  const strong = sorted[sorted.length - 1]
  const houses = sel.flatMap((p) => arr(p.houses))
  const stats = sourceStats(profiles, mr.sources, criteria).filter((s) => s.found).sort((a, b) => b.rankA - a.rankA || b.found - a.found)
  const quotes = sel.flatMap((p) => arr(p.quotes).filter((q) => String(q.text ?? '').trim()).map((q) => ({ q, p }))).sort((a, b) => (a.q.kind === 'ho-tu-noi' ? 0 : 1) - (b.q.kind === 'ho-tu-noi' ? 0 : 1))
  const unmet = unmetNeeds(sel)
  const builders = builderStats(sel, (k) => MR_BUILDERS[k] ?? k)
  const tab = (v: string, label: string) => <button key={v} type="button" className={cn('rounded-full border px-3 py-1 text-xs', group === v && 'border-primary bg-primary/10 text-primary')} onClick={() => setGroup(v)}>{label}</button>
  const card = (title: string, children: ReactNode, desc?: string) => <Section title={title} description={desc}>{children}</Section>
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">{tab('all', `Tất cả ${profiles.length}`)}{tab('A', 'Chỉ hạng A')}{tab('kh', 'Khách hàng')}{tab('dt', 'Đối tác')}{tab('af', 'Affiliater')}</div>
      <Section title="Chân dung nhóm WHO 10X" description={`${sel.length} người${group !== 'all' ? ' · nhóm đang lọc' : ''}`}>
        <div className="mb-3 flex flex-wrap gap-1">{sel.slice(0, 8).map((p) => <button key={p.id} type="button" onClick={() => open(p.id, 'table')} title={profileName(p)}><Avatar profile={p} size={28} /></button>)}{sel.length > 8 && <i className="self-center text-xs text-muted-foreground">+{sel.length - 8}</i>}</div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Điểm trung bình (đã chấm đủ)" value={mean === null ? '—' : <>{Math.round(mean * 10) / 10}<small className="text-xs text-muted-foreground"> /80</small></>} hint={`${full.length} người đã chấm đủ 8`} />
          <Stat label="Có tín hiệu mua" value={<>{sel.filter((p) => arr(p.signals).length).length}<small className="text-xs text-muted-foreground"> /{sel.length}</small></>} />
          <Stat label="Đã triển khai xong ít nhất 1 dự án" value={<>{sel.filter((p) => arr(p.houses).some((h) => h.status === 'da-xong')).length}<small className="text-xs text-muted-foreground"> /{sel.length}</small></>} />
          <Stat label="Do Tony Hoang triển khai" value={<>{houses.filter((h) => h.builder === 'kisato').length}<small className="text-xs text-muted-foreground"> /{houses.length} dự án</small></>} />
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        {card('📈 Điểm 8 tiêu chí', <>
          <p className="kw-in-legend mb-1 !ml-0"><i className="kw-in-sw-all" />Nhóm đang xem <i className="kw-in-sw-a" />Hạng A</p>
          <Radar all={avgAll} a={avgA} />
          {weak && strong && weak.key !== strong.key ? <p className="mt-2 text-xs text-muted-foreground">Mạnh nhất: <b>{CRITERIA.find((c) => c.key === strong.key)!.label} {num(strong.avg ?? 0, 1)}</b> · yếu nhất: <b>{CRITERIA.find((c) => c.key === weak.key)!.label} {num(weak.avg ?? 0, 1)}</b>.</p> : <p className="mt-2 text-xs text-muted-foreground">Chưa đủ người đã chấm điểm.</p>}
        </>)}
        {card('🏷️ Mô hình kiếm tiền', <Bars rows={toRows(countMulti(sel, (p) => p.businessModels), 10)} empty="Chưa ai được chọn mô hình kiếm tiền." />)}
        {card('🎯😣😊 Việc · Đau · Sướng phổ biến', <>
          {MR_NEED_KINDS.map((k) => <div key={k} className="mb-3"><p className="mb-1 text-xs font-medium">{MR_NEED_DEFS[k]!.icon} {MR_NEED_DEFS[k]!.label}</p><Bars tone={k === 'job' ? 'bg-sky-500' : k === 'pain' ? 'bg-rose-500' : 'bg-emerald-500'} rows={toRows(countNeeds(sel, k), 6)} /></div>)}
          {unmet.length > 0 && <div><p className="mb-1 text-xs font-medium">Chưa có giải pháp — cơ hội</p><ul className="space-y-0.5 text-xs">{unmet.slice(0, 6).map((u) => <li key={`${u.kind}${u.label}`}>{MR_NEED_DEFS[u.kind]?.icon} {u.label} <span className="text-muted-foreground">({u.count}{u.starred ? `, ${u.starred} ⭐` : ''})</span></li>)}</ul></div>}
        </>, 'đếm theo số người')}
        {card('📣 Chủ đề họ hay chia sẻ', <Bars rows={toRows(countMulti(sel, (p) => arr(p.contents).map((c) => c.topics).filter(Boolean).join(' + ')), 8)} />)}
        {card('❤️ Động lực tăng trưởng', <Bars rows={toRows(countMulti(sel, (p) => p.motivations), 8)} />)}
        {card('🧩 Gói giải pháp quan tâm', <Bars rows={toRows(countMulti(sel, (p) => p.nextProjectTypes), 8)} />)}
        {card('🏢 Dự án họ đã triển khai', <>
          <p className="mb-1 text-xs font-medium">Cách triển khai</p><Bars rows={toRows(countMulti(houses.map((h) => h as never), (h) => (h as { style?: string }).style), 6)} />
          <p className="mb-1 mt-3 text-xs font-medium">Loại hình doanh nghiệp</p><Bars rows={toRows(countMulti(houses.map((h) => h as never), (h) => (h as { houseType?: string }).houseType), 6)} />
          <p className="mb-1 mt-3 text-xs font-medium">Mức số hoá</p><Bars rows={toRows(countMulti(sel, (p) => p.landTerrain), 6)} />
          <p className="mb-1 mt-3 text-xs font-medium">Nhu cầu đặc biệt</p><Bars rows={toRows(countMulti(sel, (p) => p.mustHaves), 6)} />
          <p className="mb-1 mt-3 text-xs font-medium">Tiện ích AI muốn có</p><Bars rows={toRows(countMulti(sel, (p) => p.stylePrefs), 6)} />
        </>)}
        {card('🏁 Đối thủ đang phục vụ nhóm này', builders.length ? (
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-1">Đơn vị</th><th>Số dự án</th><th>Được khen</th><th>Bị chê</th></tr></thead><tbody>{builders.map((b) => <tr key={b.name} className="border-b align-top last:border-0"><td className="py-1 font-medium">{b.name}</td><td>{b.houses}</td><td>{b.praise.slice(0, 2).join('; ') || '—'}</td><td>{b.regret.slice(0, 2).join('; ') || '—'}</td></tr>)}</tbody></table></div>
        ) : <p className="text-sm text-muted-foreground">Chưa có dự án nào ghi đơn vị triển khai.</p>)}
        {card('📍 Nguồn săn hiệu quả', <Bars rows={stats.slice(0, 8).map((s) => ({ label: mr.sources.find((x) => x.id === s.sourceId)?.name || s.sourceId, value: s.rankA, text: `${s.rankA}A/${s.found}${s.effectiveness === null ? '' : ` · ${pct(s.effectiveness, 0)}`}` }))} max={Math.max(1, ...stats.map((s) => s.found))} empty="Chưa có nguồn nào có người." />)}
        {card('🗺️ Địa điểm doanh nghiệp', <Bars rows={toRows(locationCounts(sel), 8)} />)}
      </div>
      <Section title="⭕ Vòng tròn chủ đề">
        <div className="space-y-3">
          <Sunburst groups={ideaGroups(sel)} people={sel} sel={picked} onPick={setPicked} />
          <WhoPanel sel={picked} people={sel} onOpen={(id) => open(id, 'table')} onClose={() => setPicked(null)} />
        </div>
      </Section>
      {card('💬 Câu nói đáng giá', quotes.length ? <ul className="space-y-2">{quotes.slice(0, 12).map(({ q, p }) => <li key={q.id} className="rounded-md border p-2 text-sm"><p>“{q.text}”</p><p className="mt-1 text-xs text-muted-foreground"><button type="button" className="underline" onClick={() => open(p.id, 'table')}>{profileName(p)}</button> · {MR_QUOTE_KINDS[q.kind] ?? q.kind}{q.link?.startsWith('http') && <> · <a className="underline" href={q.link} target="_blank" rel="noopener noreferrer">nguồn</a></>}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">Chưa có câu nói nào. Ghi ở mục “Bên trong họ” của phiếu.</p>, 'ưu tiên “Họ tự nói”')}
    </div>
  )
}
