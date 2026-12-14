// Phễu Kho video: Thương hiệu · KOL → Video → Kênh → Link. Bấm một ô để làm sáng đường đi của nó (lọc ở trình duyệt).
import type { VlBrand, VlChannel, VlKol, VlPost, VlVideo } from '@aios/shared'
import { VL_PLATFORM_LABEL } from '@aios/shared'

export type NodeKey = `b:${string}` | `k:${string}` | `v:${string}` | `c:${string}` | `p:${string}`

export interface FunnelData { brands: VlBrand[]; kols: VlKol[]; videos: VlVideo[]; channels: VlChannel[]; posts: VlPost[] }

const W = 680, H = 40, GAP = 12, TOP = 28
const COLS = { p: [8, 132], v: [186, 140], c: [370, 136], t: [550, 122] } as const
const C = { brand: '#7F77DD', kol: '#D85A30', video: '#1D9E75', link: '#888780' }

/** Bài đăng liên quan tới ô đang chọn (null = tất cả). */
export function postsOf(d: FunnelData, sel: NodeKey | null): VlPost[] {
  if (!sel) return d.posts
  const [k, id] = [sel.slice(0, 1), sel.slice(2)]
  const vid = new Map(d.videos.map((v) => [v.id, v]))
  return d.posts.filter((p) => {
    const v = vid.get(p.videoId)
    if (k === 'b') return v?.brandId === id
    if (k === 'k') return !!v?.kols.some((x) => x.id === id)
    if (k === 'v') return p.videoId === id
    if (k === 'c') return p.channelId === id
    return p.id === id
  })
}

/** Video liên quan (kể cả video chưa đăng). */
export function videosOf(d: FunnelData, sel: NodeKey | null): VlVideo[] {
  if (!sel) return d.videos
  const [k, id] = [sel.slice(0, 1), sel.slice(2)]
  if (k === 'b') return d.videos.filter((v) => v.brandId === id)
  if (k === 'k') return d.videos.filter((v) => v.kols.some((x) => x.id === id))
  if (k === 'v') return d.videos.filter((v) => v.id === id)
  const ids = new Set(postsOf(d, sel).map((p) => p.videoId))
  return d.videos.filter((v) => ids.has(v.id))
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const urlTail = (u: string) => short(u.replace(/^https?:\/\/(www\.)?/, ''), 20)

export function Funnel({ data, sel, onPick, labels }: {
  data: FunnelData
  sel: NodeKey | null
  onPick: (k: NodeKey) => void
  labels: { people: string; videos: string; channels: string; links: string; brand: string; kol: string; kols: (n: number) => string }
}) {
  const people: { key: NodeKey; name: string; sub: string; thumb: string | null; tone: 'brand' | 'kol'; color?: string }[] = [
    ...data.brands.filter((b) => data.videos.some((v) => v.brandId === b.id)).map((b) => ({ key: `b:${b.id}` as NodeKey, name: b.name, sub: labels.brand, thumb: b.logoUrl, tone: 'brand' as const, color: b.colors[0] })),
    ...data.kols.filter((k) => data.videos.some((v) => v.kols.some((x) => x.id === k.id))).map((k) => ({ key: `k:${k.id}` as NodeKey, name: k.name, sub: labels.kol, thumb: k.thumbUrl, tone: 'kol' as const })),
  ]
  const chUsed = new Set(data.posts.map((p) => p.channelId))
  const channels = data.channels.filter((c) => chUsed.has(c.id))
  const rows = Math.max(people.length, data.videos.length, channels.length, data.posts.length, 1)
  const height = TOP + rows * (H + GAP)
  const yOf = (i: number, n: number) => TOP + i * ((rows * (H + GAP)) / Math.max(n, 1)) + ((rows * (H + GAP)) / Math.max(n, 1) - H - GAP) / 2
  const pos = new Map<NodeKey, { x: number; w: number; y: number }>()
  people.forEach((p, i) => pos.set(p.key, { x: COLS.p[0], w: COLS.p[1], y: yOf(i, people.length) }))
  data.videos.forEach((v, i) => pos.set(`v:${v.id}`, { x: COLS.v[0], w: COLS.v[1], y: yOf(i, data.videos.length) }))
  channels.forEach((c, i) => pos.set(`c:${c.id}`, { x: COLS.c[0], w: COLS.c[1], y: yOf(i, channels.length) }))
  data.posts.forEach((p, i) => pos.set(`p:${p.id}`, { x: COLS.t[0], w: COLS.t[1], y: yOf(i, data.posts.length) }))

  // Ô sáng khi đang chọn
  const lit = new Set<NodeKey>()
  if (sel) {
    const ps = postsOf(data, sel)
    const vs = videosOf(data, sel)
    vs.forEach((v) => { lit.add(`v:${v.id}`); if (v.brandId) lit.add(`b:${v.brandId}`); v.kols.forEach((k) => lit.add(`k:${k.id}`)) })
    ps.forEach((p) => { lit.add(`p:${p.id}`); lit.add(`c:${p.channelId}`) })
    if (sel[0] === 'b' || sel[0] === 'k') for (const k of [...lit]) if ((k[0] === 'b' || k[0] === 'k') && k !== sel) lit.delete(k)
    lit.add(sel)
  }
  const on = (k: NodeKey) => !sel || lit.has(k)

  const band = (a: NodeKey, b: NodeKey, color: string, key: string) => {
    const A = pos.get(a), B = pos.get(b)
    if (!A || !B) return null
    const x1 = A.x + A.w, y1 = A.y + H / 2, x2 = B.x, y2 = B.y + H / 2, m = (x1 + x2) / 2
    const shown = on(a) && on(b)
    return <path key={key} d={`M${x1} ${y1} C${m} ${y1},${m} ${y2},${x2} ${y2}`} fill="none" stroke={color} strokeLinecap="round"
      strokeWidth={shown && sel ? 7 : 5} opacity={shown ? (sel ? 0.8 : 0.32) : 0.05} style={{ transition: 'opacity .25s, stroke-width .25s' }} />
  }

  const box = (k: NodeKey, cls: string, children: React.ReactNode) => {
    const p = pos.get(k)!
    return (
      <g key={k} onClick={() => onPick(k)} className="cursor-pointer" opacity={on(k) ? 1 : 0.2} style={{ transition: 'opacity .25s' }}>
        <rect x={p.x} y={p.y} width={p.w} height={H} rx={9} className={cls} strokeWidth={sel === k ? 1.5 : 0.75} />
        {children}
      </g>
    )
  }
  const thumb = (k: NodeKey, url: string | null, x: number, y: number) =>
    url ? <g><clipPath id={`cl-${k}`}><circle cx={x + 14} cy={y + H / 2} r={13} /></clipPath><image href={url} x={x + 1} y={y + H / 2 - 13} width={26} height={26} preserveAspectRatio="xMidYMid slice" clipPath={`url(#cl-${k})`} /></g> : null

  return (
    <svg viewBox={`0 0 ${W} ${height}`} width="100%" role="img" aria-label="Phễu thương hiệu, KOL, video, kênh, link" className="select-none">
      {[[COLS.p, labels.people], [COLS.v, labels.videos], [COLS.c, labels.channels], [COLS.t, labels.links]].map(([c, l]) => {
        const col = c as readonly [number, number]
        return <text key={String(l)} x={col[0] + col[1] / 2} y={14} textAnchor="middle" className="fill-muted-foreground text-[11px]">{String(l)}</text>
      })}
      <g>
        {data.videos.flatMap((v) => [
          ...(v.brandId ? [band(`b:${v.brandId}`, `v:${v.id}`, C.brand, `bv-${v.id}`)] : []),
          ...v.kols.map((k) => band(`k:${k.id}`, `v:${v.id}`, C.kol, `kv-${v.id}-${k.id}`)),
        ])}
        {data.posts.flatMap((p) => [band(`v:${p.videoId}`, `c:${p.channelId}`, C.video, `vc-${p.id}`), band(`c:${p.channelId}`, `p:${p.id}`, C.link, `cp-${p.id}`)])}
      </g>
      {people.map((p) => {
        const q = pos.get(p.key)!
        const tx = q.x + (p.thumb ? 34 : q.w / 2)
        return box(p.key, p.tone === 'brand' ? 'fill-[#EEEDFE] stroke-[#534AB7] dark:fill-[#3C3489] dark:stroke-[#AFA9EC]' : 'fill-[#FAECE7] stroke-[#993C1D] dark:fill-[#712B13] dark:stroke-[#F0997B]', <>
          {thumb(p.key, p.thumb, q.x + 4, q.y)}
          {!p.thumb && p.color ? <circle cx={q.x + 12} cy={q.y + H / 2} r={4} fill={p.color} /> : null}
          <text x={tx} y={q.y + 16} textAnchor={p.thumb ? 'start' : 'middle'} className={p.tone === 'brand' ? 'fill-[#3C3489] dark:fill-[#EEEDFE] text-[12px] font-medium' : 'fill-[#712B13] dark:fill-[#FAECE7] text-[12px] font-medium'}>{short(p.name, 14)}</text>
          <text x={tx} y={q.y + 30} textAnchor={p.thumb ? 'start' : 'middle'} className={p.tone === 'brand' ? 'fill-[#534AB7] dark:fill-[#CECBF6] text-[10.5px]' : 'fill-[#993C1D] dark:fill-[#F5C4B3] text-[10.5px]'}>{p.sub}</text>
        </>)
      })}
      {data.videos.map((v) => {
        const q = pos.get(`v:${v.id}`)!
        return box(`v:${v.id}`, 'fill-card stroke-border', <>
          <text x={q.x + q.w / 2} y={q.y + 16} textAnchor="middle" className="fill-foreground text-[12px] font-medium">{short(v.title, 18)}</text>
          <text x={q.x + q.w / 2} y={q.y + 30} textAnchor="middle" className="fill-muted-foreground text-[10.5px]">{labels.kols(v.kols.length)}</text>
        </>)
      })}
      {channels.map((c) => {
        const q = pos.get(`c:${c.id}`)!
        return box(`c:${c.id}`, 'fill-[#E1F5EE] stroke-[#0F6E56] dark:fill-[#085041] dark:stroke-[#5DCAA5]', <>
          <text x={q.x + q.w / 2} y={q.y + 16} textAnchor="middle" className="fill-[#085041] dark:fill-[#E1F5EE] text-[12px] font-medium">{short(c.name, 17)}</text>
          <text x={q.x + q.w / 2} y={q.y + 30} textAnchor="middle" className="fill-[#0F6E56] dark:fill-[#9FE1CB] text-[10.5px]">{VL_PLATFORM_LABEL[c.platform]}</text>
        </>)
      })}
      {data.posts.map((p) => {
        const q = pos.get(`p:${p.id}`)!
        return box(`p:${p.id}`, 'fill-muted stroke-border', <>
          <text x={q.x + q.w / 2} y={q.y + (p.views != null ? 16 : H / 2 + 4)} textAnchor="middle" className="fill-foreground text-[11px]">{urlTail(p.url)}</text>
          {p.views != null ? <text x={q.x + q.w / 2} y={q.y + 30} textAnchor="middle" className="fill-muted-foreground text-[10.5px]">{p.views.toLocaleString()} view</text> : null}
        </>)
      })}
    </svg>
  )
}
