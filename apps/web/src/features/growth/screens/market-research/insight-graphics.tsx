// Hình vẽ của tab Tổng hợp, port nguyên từ plugin: radar 8 tiêu chí (WF), vòng tròn chủ đề (jF), dòng ý (WT), chấm người (UF), khung "ai đã nói" (qF).
import { useState } from 'react'
import type { GrowthRecord } from '@aios/shared'
import { cn } from '@/lib/utils'
import { num } from '../../lib/format'
import { CRITERIA, profileName, type GroupItem, type IdeaGroup } from '../../domain/market-research'
import { Avatar } from './bits'
import './insight-graphics.css'

const GROUP_STYLE: Record<IdeaGroup['key'], { label: string; icon: string; color: string }> = {
  job: { label: 'Việc cần làm', icon: '\u{1F3AF}', color: '#6f00ff' },
  pain: { label: 'Nỗi đau', icon: '\u{1F623}', color: '#e0566d' },
  gain: { label: 'Sung sướng', icon: '\u{1F60A}', color: '#2f9e44' },
  motivation: { label: 'Động lực tăng trưởng', icon: '❤️', color: '#e09a1f' },
  topic: { label: 'Chủ đề họ chia sẻ', icon: '\u{1F4E3}', color: '#7a5bd0' },
}
export interface Picked { group: IdeaGroup['key']; item: GroupItem }
type Avg = { key: string; avg: number | null }

/** Radar 8 tiêu chí: đa giác tất cả (tím) + hạng A (xanh, nét đứt). */
export function Radar({ all, a }: { all: Avg[]; a: Avg[] }) {
  const t = CRITERIA.length
  const cx = 150
  const cy = 128
  const r = 88
  const pt = (i: number, v: number): [number, number] => {
    const ang = -Math.PI / 2 + (i / t) * Math.PI * 2
    const d = (r * v) / 10
    return [cx + Math.cos(ang) * d, cy + Math.sin(ang) * d]
  }
  const poly = (vals: (number | null)[]) => vals.map((v, i) => pt(i, v ?? 0).join(',')).join(' ')
  const hasA = a.some((x) => x.avg !== null)
  return (
    <svg className="kw-in-radar" viewBox="-78 0 456 262" role="img" aria-label="Điểm trung bình 8 tiêu chí">
      {[2.5, 5, 7.5, 10].map((g) => <polygon key={g} points={poly(CRITERIA.map(() => g))} className="kw-in-grid" />)}
      {CRITERIA.map((_, i) => { const [x, y] = pt(i, 10); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} className="kw-in-grid" /> })}
      {hasA && <polygon points={poly(a.map((x) => x.avg))} className="kw-in-poly-a" />}
      <polygon points={poly(all.map((x) => x.avg))} className="kw-in-poly" />
      {CRITERIA.map((c, i) => {
        const [x, y] = pt(i, 12.4)
        const d = all[i]?.avg
        return (
          <text key={c.key} x={x} y={y} textAnchor={Math.abs(x - cx) < 8 ? 'middle' : x > cx ? 'start' : 'end'} className="kw-in-axis">
            {c.label.replace(' – cấp bách', '')}
            <tspan className="kw-in-axis-v"> {d == null ? '–' : num(d, 1)}</tspan>
          </text>
        )
      })}
    </svg>
  )
}

function Dots({ ids, people, color }: { ids: string[]; people: GrowthRecord[]; color: string }) {
  if (people.length > 12) return null
  return <span className="kw-in-dots" aria-hidden="true">{people.map((p) => <i key={p.id} style={ids.includes(p.id) ? { background: color } : undefined} />)}</span>
}

/** Một dòng ý: nhãn, số người/tổng, chấm từng người, thanh tỉ lệ; bấm để chọn. */
export function IdeaRow({ group, item, total, people, sel, onPick }: { group: IdeaGroup['key']; item: GroupItem; total: number; people: GrowthRecord[]; sel: Picked | null; onPick: (p: Picked | null) => void }) {
  const st = GROUP_STYLE[group]
  const on = sel?.group === group && sel.item.label === item.label
  return (
    <button type="button" className={cn('kw-in-item', on && 'kw-on')} aria-pressed={on} onClick={() => onPick(on ? null : { group, item })}>
      <span className="kw-in-item-top">
        <span className="kw-in-item-label">{item.label}</span>
        <span className="kw-in-item-n">{item.ids.length}/{total}<Dots ids={item.ids} people={people} color={st.color} /></span>
      </span>
      <span className="kw-in-track"><i style={{ width: `${(item.ids.length / Math.max(1, total)) * 100}%`, background: st.color }} /></span>
    </button>
  )
}

/** Vòng tròn chủ đề: vòng trong theo nhóm (r 54–94), vòng ngoài theo ý (r 97–142), lõi "WHO 10X". */
export function Sunburst({ groups, people, sel, onPick }: { groups: IdeaGroup[]; people: GrowthRecord[]; sel: Picked | null; onPick: (p: Picked | null) => void }) {
  const gs = groups.filter((g) => g.items.length)
  const [cur, setCur] = useState<IdeaGroup['key']>(gs.find((g) => g.key === 'gain')?.key ?? gs[0]?.key ?? 'gain')
  const c = 150
  const sum = (g: IdeaGroup) => g.items.reduce((a, m) => a + m.ids.length, 0)
  const total = gs.reduce((a, g) => a + sum(g), 0)
  const arc = (r1: number, r2: number, a1: number, a2: number) => {
    const p = (rad: number, ang: number) => [c + Math.cos(ang) * rad, c + Math.sin(ang) * rad]
    const big = a2 - a1 > Math.PI ? 1 : 0
    const [x1, y1] = p(r2, a1)
    const [x2, y2] = p(r2, a2)
    const [x3, y3] = p(r1, a2)
    const [x4, y4] = p(r1, a1)
    return `M${x1},${y1}A${r2},${r2} 0 ${big} 1 ${x2},${y2}L${x3},${y3}A${r1},${r1} 0 ${big} 0 ${x4},${y4}Z`
  }
  if (!gs.length) return <div className="kw-in-card"><p className="text-sm text-muted-foreground">Chưa có ý nào trong nhóm đang xem.</p></div>
  const paths: React.ReactNode[] = []
  let start = -Math.PI / 2
  for (const g of gs) {
    const span = (sum(g) / total) * Math.PI * 2
    const st = GROUP_STYLE[g.key]
    const full = span >= Math.PI * 2 - 1e-6 ? Math.PI * 2 - 1e-4 : span
    paths.push(<path key={g.key} d={arc(54, 94, start + 0.012, start + full - 0.012)} fill={st.color} className={cn('kw-in-seg', cur === g.key && 'kw-on')} onClick={() => setCur(g.key)}><title>{st.label}</title></path>)
    let v = start
    for (const it of g.items) {
      const k = (it.ids.length / sum(g)) * full
      const on = sel?.group === g.key && sel.item.label === it.label
      paths.push(
        <path key={`${g.key}-${it.label}`} d={arc(97, 142, v + 0.006, v + k - 0.006)} fill={st.color} className={cn('kw-in-leaf', on && 'kw-on')} onClick={() => { setCur(g.key); onPick(on ? null : { group: g.key, item: it }) }}>
          <title>{it.label} · {it.ids.length}/{people.length}</title>
        </path>,
      )
      v += k
    }
    start += span
  }
  const open = gs.find((g) => g.key === cur)
  return (
    <div className="kw-in-card kw-in-sun">
      <svg viewBox="0 0 300 300" className="kw-in-sun-svg" role="img" aria-label="Vòng tròn chủ đề">
        {paths}
        <circle cx={c} cy={c} r={50} className="kw-in-sun-core" />
        <text x={c} y={c - 3} textAnchor="middle" className="kw-in-sun-t1">WHO 10X</text>
        <text x={c} y={c + 14} textAnchor="middle" className="kw-in-sun-t2">{people.length} người</text>
      </svg>
      <div>
        <div className="kw-in-sun-keys">
          {gs.map((g) => <button key={g.key} type="button" className={cn('kw-in-sun-key', cur === g.key && 'kw-on')} style={{ '--kw-in-c': GROUP_STYLE[g.key].color } as React.CSSProperties} onClick={() => setCur(g.key)}>{GROUP_STYLE[g.key].icon} {GROUP_STYLE[g.key].label}</button>)}
        </div>
        {open?.items.map((it) => <IdeaRow key={it.label} group={open.key} item={it} total={people.length} people={people} sel={sel} onPick={onPick} />)}
        <p className="text-xs text-muted-foreground">Vòng trong = 5 nhóm (to theo tổng số lượt nói) · vòng ngoài = từng ý. Bấm vòng trong để đổi nhóm.</p>
      </div>
    </div>
  )
}

/** Khung "ai đã nói ý này" dưới hình. */
export function WhoPanel({ sel, people, onOpen, onClose }: { sel: Picked | null; people: GrowthRecord[]; onOpen: (id: string) => void; onClose: () => void }) {
  if (!sel) return <div className="kw-in-who text-sm text-muted-foreground">Bấm một ý bất kỳ để xem ai đã nói ý đó.</div>
  const st = GROUP_STYLE[sel.group]
  const who = people.filter((p) => sel.item.ids.includes(p.id))
  return (
    <div className="kw-in-who" style={{ '--kw-in-c': st.color } as React.CSSProperties}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span><b>{sel.item.label}</b> <span className="text-xs text-muted-foreground">— {st.label} · {who.length}/{people.length} người</span></span>
        <button type="button" className="text-xs text-primary underline" onClick={onClose}>Đóng</button>
      </div>
      <div className="kw-in-who-list">
        {who.map((p) => <button key={p.id} type="button" className="kw-in-who-p" title="Mở phiếu" onClick={() => onOpen(p.id)}><Avatar profile={p} size={30} /><span>{profileName(p)}</span></button>)}
      </div>
    </div>
  )
}
