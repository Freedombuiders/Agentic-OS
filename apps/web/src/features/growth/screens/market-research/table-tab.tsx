// Tab "Bảng Top 100": danh sách hồ sơ có lọc/sắp xếp/xem thẻ ảnh + phiếu chi tiết bên phải.
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, LayoutGrid, Plus, Search, Table2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Empty, SplitView, Stat } from '../../ui/common'
import { norm } from '../../lib/format'
import { CRITERIA, arr, evaluate, firstLine, isImagePath, isIntake, profileName, rankCounts, scoreOf, starsMismatch, type Rank } from '../../domain/market-research'
import { MR_INTAKE_LABEL, MR_STATUSES, MR_STATUS_LABEL } from '../../domain/market-research-data'
import { Avatar, DueDate, FitBadges, RankBadge, ScoreCell, Stars, Thumb } from './bits'
import { useMr, useOpenProfile } from './mr-hooks'
import { ProfileDetail } from './profile-detail'
import { useCreateProfile } from './use-create'

const SHORT: Record<string, string> = { pain: 'Đau', pay: 'Chi trả', growth: 'Tăng trg', energy: 'N.lượng', compete: 'C.tranh', reach: 'Tiếp cận', ltv: 'LTV', value: 'Giải pháp' }
const sel = 'h-7 rounded-lg border bg-transparent px-2 text-xs'

type SortKey = 'rank' | 'name' | 'stars' | 'total' | 'status' | 'due' | 'sig' | string

export function TableTab() {
  const mr = useMr()
  const { id, open, close } = useOpenProfile()
  const create = useCreateProfile()
  const [rank, setRank] = useState('')
  const [fit, setFit] = useState('')
  const [signals, setSignals] = useState(false)
  const [status, setStatus] = useState('')
  const [entry, setEntry] = useState('')
  const [source, setSource] = useState('')
  const [q, setQ] = useState('')
  const [view, setView] = useState<'bang' | 'the'>('bang')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'total', dir: -1 })
  const rows = useMemo(() => {
    if (!mr) return []
    return mr.profiles.map((p) => ({ p, e: evaluate(p, mr.criteria) }))
  }, [mr])
  if (!mr) return null
  const { criteria } = mr
  const counts = rankCounts(mr.profiles, criteria)
  const hay = (p: (typeof rows)[number]['p']) => norm(`${p.displayName} ${p.anonymousName} ${p.fields} ${p.residence} ${p.nextPlace} ${p.whyNoticed}`)
  const list = rows
    .filter(({ p, e }) => (!rank || (rank === 'none' ? !e.rank : e.rank === rank)) && (!fit || (fit === 'kh' ? p.fitCustomer : fit === 'dt' ? p.fitPartner : p.fitAffiliate)) && (!signals || arr(p.signals).length > 0) && (!status || p.status === status) && (!source || p.sourceId === source) && (!entry || (entry === 'quang-cao-form' ? isIntake(p) : !isIntake(p))) && (!q || hay(p).includes(norm(q))))
    .sort((a, b) => {
      const val = (r: typeof a): string | number | null => {
        switch (sort.key) {
          case 'rank': case 'total': return r.e.total
          case 'name': return profileName(r.p)
          case 'stars': return r.p.potentialStars ?? null
          case 'status': return MR_STATUSES.indexOf(r.p.status)
          case 'due': return r.p.nextContactDate || null
          case 'sig': return arr(r.p.signals).length
          default: return scoreOf(r.p, sort.key)
        }
      }
      const x = val(a)
      const y = val(b)
      if (x === y) return b.p.createdAt.localeCompare(a.p.createdAt)
      if (x === null) return 1
      if (y === null) return -1
      return (typeof x === 'string' ? x.localeCompare(String(y), 'vi') : (x as number) - (y as number)) * sort.dir
    })
  const th = (key: SortKey, label: string, cls = '') => (
    <th key={key} className={cn('cursor-pointer select-none whitespace-nowrap px-1.5 py-1.5 text-left text-xs font-medium text-muted-foreground', cls)} onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' || key === 'status' || key === 'due' ? 1 : -1 }))}>
      {label}{sort.key === key && (sort.dir === 1 ? <ArrowUp className="ml-0.5 inline size-3" /> : <ArrowDown className="ml-0.5 inline size-3" />)}
    </th>
  )
  const chip = (v: string, label: string) => (
    <button key={v} type="button" className={cn('rounded-full border px-2.5 py-0.5 text-xs', rank === v && 'border-primary bg-primary/10 text-primary')} onClick={() => setRank(rank === v ? '' : v)}>{label}</button>
  )
  const showScores = !id
  const filters = (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {chip('', `Tất cả ${rows.length}`)}
        {(['A', 'B', 'C'] as Rank[]).map((r) => chip(r, `${r} ${counts[r]}`))}
        {chip('none', `Chưa chấm ${counts.none}`)}
        <select className={sel} value={fit} onChange={(e) => setFit(e.target.value)} aria-label="Phù hợp để"><option value="">Phù hợp để: Tất cả</option><option value="kh">Khách hàng</option><option value="dt">Đối tác</option><option value="af">Affiliater</option></select>
        <select className={sel} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái"><option value="">Trạng thái: Tất cả</option>{MR_STATUSES.map((s) => <option key={s} value={s}>{MR_STATUS_LABEL[s]}</option>)}</select>
        <select className={sel} value={entry} onChange={(e) => setEntry(e.target.value)} aria-label="Nguồn vào"><option value="">Nguồn vào: Tất cả</option><option value="tu-nghien-cuu">Tự nghiên cứu / giới thiệu</option><option value="quang-cao-form">Khách đăng ký (quảng cáo)</option></select>
        <select className={sel} value={source} onChange={(e) => setSource(e.target.value)} aria-label="Nguồn săn"><option value="">Nguồn săn: Tất cả</option>{mr.sources.map((s) => <option key={s.id} value={s.id}>{s.name || s.id}</option>)}</select>
        <label className="flex items-center gap-1.5 text-xs"><Checkbox checked={signals} onCheckedChange={(v) => setSignals(!!v)} />Có tín hiệu mua</label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-xs flex-1"><Search className="absolute left-2 top-2 size-3.5 text-muted-foreground" /><Input className="h-7 pl-7 text-xs" placeholder="Tìm kiếm…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <span className="inline-flex overflow-hidden rounded-lg border">
          <Button size="xs" variant={view === 'bang' ? 'secondary' : 'ghost'} onClick={() => setView('bang')}><Table2 /> Bảng</Button>
          <Button size="xs" variant={view === 'the' ? 'secondary' : 'ghost'} onClick={() => setView('the')}><LayoutGrid /> Thẻ ảnh</Button>
        </span>
        <Button size="xs" onClick={() => void create().then((r) => r && open(r.id, 'table'))}><Plus /> Thêm người</Button>
      </div>
    </div>
  )
  const body =
    list.length === 0 ? (
      <Empty>{rows.length ? 'Không có ai khớp bộ lọc' : 'Chưa có ai trong danh sách. Bấm “+ Thêm người” hoặc dùng tab Ghi nhanh.'}</Empty>
    ) : view === 'bang' ? (
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b bg-muted/40"><tr>
            {th('rank', 'Hạng')}{th('name', 'Tên · Lĩnh vực')}{th('stars', 'Tiềm năng')}
            {showScores && CRITERIA.map((c) => th(c.key, SHORT[c.key]!, 'text-center'))}
            {th('total', 'Tổng', 'text-right')}<th className="px-1.5 py-1.5 text-left text-xs font-medium text-muted-foreground">Phù hợp</th>{th('sig', 'TH')}{th('status', 'Trạng thái')}{th('due', 'Hẹn')}
          </tr></thead>
          <tbody>
            {list.map(({ p, e }) => (
              <tr key={p.id} className={cn('cursor-pointer border-b last:border-0 hover:bg-muted/40', id === p.id && 'bg-primary/5')} onClick={() => open(p.id)}>
                <td className="px-1.5 py-1.5"><RankBadge rank={e.rank} /></td>
                <td className="px-1.5 py-1.5">
                  <div className="flex items-center gap-2"><Avatar profile={p} size={30} /><div className="min-w-0 max-w-56"><p className="truncate font-medium">{profileName(p)}{isIntake(p) && <Badge variant="secondary" className="ml-1 text-[10px]">{MR_INTAKE_LABEL[p.intakeStatus || 'moi-dang-ky']}</Badge>}</p><p className="truncate text-xs text-muted-foreground">{firstLine(p.fields) || p.whyNoticed || '—'}</p></div></div>
                </td>
                <td className="whitespace-nowrap px-1.5 py-1.5"><Stars value={p.potentialStars} size="size-3" />{starsMismatch(p.potentialStars, e.total) && <span title="Số sao lệch xa tổng điểm — xem lại" className="text-amber-600"> ⚠</span>}</td>
                {showScores && CRITERIA.map((c) => <td key={c.key} className="px-1 py-1.5 text-center"><ScoreCell v={scoreOf(p, c.key)} /></td>)}
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{e.total === null ? <span className="text-xs text-muted-foreground">{e.scored ? `${e.scored}/8` : 'chưa chấm'}</span> : <b>{e.total}</b>}</td>
                <td className="px-1.5 py-1.5"><FitBadges profile={p} /></td>
                <td className="px-1.5 py-1.5 text-right">{arr(p.signals).length ? <Badge className="bg-amber-500 text-white">{arr(p.signals).length}</Badge> : ''}</td>
                <td className="whitespace-nowrap px-1.5 py-1.5 text-xs">{MR_STATUS_LABEL[p.status]}</td>
                <td className="px-1.5 py-1.5"><DueDate date={p.nextContactDate} day={mr.day} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
        {list.map(({ p, e }) => {
          const photos = [...arr(p.houses).flatMap((h) => arr<string>(h.photos)), ...arr<string>(p.quickShots)].filter(isImagePath)
          return (
            <button key={p.id} type="button" className={cn('space-y-1.5 rounded-lg border p-2 text-left hover:bg-muted/40', id === p.id && 'border-primary')} onClick={() => open(p.id)}>
              <Thumb path={photos[0]} h={100} className="!w-full" />
              <div className="flex items-center justify-between"><Avatar profile={p} size={36} /><RankBadge rank={e.rank} big /></div>
              <p className="truncate font-medium">{profileName(p)}</p>
              <p className="truncate text-xs text-muted-foreground">{firstLine(p.fields) || p.whyNoticed || '—'}</p>
              <div className="flex items-center justify-between"><Stars value={p.potentialStars} size="size-3" /><b className="text-sm tabular-nums">{e.total ?? '–'}<small className="text-muted-foreground">/80</small></b></div>
              <FitBadges profile={p} />
            </button>
          )
        })}
      </div>
    )
  return (
    <SplitView
      list={
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Đã nghiên cứu" value={`${rows.length} / ${mr.brief.target}`} />
            <Stat label="Đã chấm đủ 8" value={rows.filter((r) => r.e.total !== null).length} />
            <Stat label={`Hạng A (≥ ${criteria.thresholdA}/80)`} value={counts.A} tone={counts.A ? 'good' : undefined} />
            <Stat label="Đã chuyển đổi" value={rows.filter((r) => r.p.convertedAs).length} />
          </div>
          {filters}
          {body}
          <p className="text-xs text-muted-foreground">Bấm tiêu đề cột để xếp · màu ô điểm: đỏ 0–4, vàng 5–7, xanh 8–10, xám chưa chấm (không tính là 0) · tổng quy về thang 80 theo bộ tiêu chí v{criteria.version}.</p>
        </div>
      }
      detail={id && mr.db.get('researchProfile', id) ? <ProfileDetail key={id} id={id} onClose={close} /> : undefined}
    />
  )
}
