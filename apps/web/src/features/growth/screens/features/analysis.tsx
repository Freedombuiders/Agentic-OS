import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { growthHref } from '../../routes'
import { pct } from '../../lib/format'
import { Callout, Empty, Section } from '../../ui/common'
import {
  ASSESS_KEYS,
  BOOL_CYCLE,
  BOOL_LABEL,
  FEATURE_CATEGORIES,
  assessmentOf,
  diffText,
  featureStats,
  marketRate,
  observationPositive,
  suggestScore,
  withAssessment,
  withObservation,
  type Observation,
} from '../../domain/features'
import { BlurArea, Lbl, NumInput, SimpleSelect } from './parts'
import { useRun } from './use-run'

/** 2. Ma trận khách hàng × đặc điểm. */
export function MatrixTab() {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const nav = useNavigate()
  const { split } = useRun()
  const [grp, setGrp] = useState('all')
  const [svc, setSvc] = useState('')
  const [area, setArea] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const features = db.list('feature')
  const all = db.list('customer')
  const rows = all.filter(
    (g) =>
      (grp === 'all' || (grp === 'top' ? split.top.includes(g.id) : split.rest.includes(g.id))) &&
      (!svc || g.serviceLine === svc) &&
      (!area || `${g.landLocation} ${g.residenceArea}`.toLowerCase().includes(area.toLowerCase())) &&
      (!from || (g.initialContactDate && g.initialContactDate >= from)) &&
      (!to || (g.initialContactDate && g.initialContactDate <= to)),
  )
  const services = [...new Set(all.map((g) => String(g.serviceLine)))]
  if (!features.length) return <Empty>Chưa có đặc điểm — tạo ở tab 1 trước.</Empty>
  const write = (f: GrowthRecord, cid: string, v: Observation['value']) => {
    const cur = db.get('feature', f.id)!
    return act.patch('feature', f.id, withObservation(cur, cid, v), { summary: `Quan sát “${f.name}”` })
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SimpleSelect
          className="w-48"
          value={grp}
          onChange={(v) => setGrp(v || 'all')}
          options={[
            { value: 'all', label: 'Tất cả khách' },
            { value: 'top', label: `Top (${split.top.length})` },
            { value: 'rest', label: `Nhóm còn lại (${split.rest.length})` },
          ]}
        />
        <SimpleSelect className="w-44" value={svc} onChange={setSvc} placeholder="Mọi dịch vụ" options={[{ value: '', label: 'Mọi dịch vụ' }, ...services.map((s) => ({ value: s, label: s }))]} />
        <Input className="h-8 w-40" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Khu vực (lọc chữ)" />
        <label className="flex items-center gap-1 text-xs">
          Liên hệ từ <Input type="date" className="h-8 w-36" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex items-center gap-1 text-xs">
          đến <Input type="date" className="h-8 w-36" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <span className="text-xs text-muted-foreground">{rows.length} khách · bấm ô Có/Không để đổi (trống → Có → Không → ? → trống)</span>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Khách</TableHead>
              {features.map((f) => (
                <TableHead key={f.id} title={f.identificationRule}>
                  {f.name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((g) => (
              <TableRow key={g.id} className={cn(split.top.includes(g.id) && 'bg-emerald-50/60 dark:bg-emerald-950/20')}>
                <TableCell className="whitespace-nowrap">
                  <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => nav(growthHref('khach-hang', { id: g.id }))}>
                    {g.anonymousName || g.fullName || g.id}
                  </button>{' '}
                  {split.top.includes(g.id) && <Badge>TOP</Badge>}
                </TableCell>
                {features.map((f) => {
                  const o: Observation | undefined = (f.observations ?? []).find((x: Observation) => x.customerId === g.id)
                  const b = (o?.value ?? null) as string | number | null
                  const has = observationPositive(f, o)
                  if (f.dataType === 'boolean') {
                    const next = BOOL_CYCLE[(BOOL_CYCLE.indexOf(b as string | null) + 1) % BOOL_CYCLE.length]
                    return (
                      <TableCell key={f.id}>
                        <Button
                          size="xs"
                          variant={b === 'co' ? 'default' : b === 'khong' ? 'outline' : 'ghost'}
                          className="w-12"
                          onClick={() => void write(f, g.id, next)}
                        >
                          {b ? BOOL_LABEL[String(b)] : '·'}
                        </Button>
                      </TableCell>
                    )
                  }
                  return (
                    <TableCell key={f.id} className={cn(has && 'bg-emerald-100/60 dark:bg-emerald-900/20')}>
                      {f.dataType === 'category' ? (
                        <SimpleSelect className="w-36" value={String(b ?? '')} onChange={(v) => void write(f, g.id, v || null)} placeholder="—" options={[{ value: '', label: '—' }, ...(f.possibleValues ?? []).map((v: string) => ({ value: v, label: v }))]} />
                      ) : (
                        <NumInput className="w-24" value={typeof b === 'number' ? b : null} onChange={(v) => void write(f, g.id, v)} />
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

/** 3. So sánh Top 20% (Lift, chênh lệch, mẫu nhỏ). */
export function CompareTab() {
  const db = useGrowthDb()!
  const { split } = useRun()
  const th = db.settings.smallSampleThreshold
  const rows = db.list('feature').map((f) => ({ f, s: featureStats(f, split.top, split.rest, th), m: marketRate(db.list('researchProfile'), f.id) }))
  const [sortKey, setSortKey] = useState<'name' | 'lift' | 'diff' | 'sug'>('name')
  const sorted = useMemo(() => {
    const val = (x: (typeof rows)[number]) => (sortKey === 'lift' ? x.s.lift : sortKey === 'diff' ? x.s.difference : sortKey === 'sug' ? suggestScore(x.s, th) : null)
    if (sortKey === 'name') return rows
    return [...rows].sort((a, b) => (val(b) ?? -Infinity) - (val(a) ?? -Infinity))
  }, [rows, sortKey, th])
  return (
    <div className="space-y-3">
      <Callout>
        <b>Công thức:</b> TopRate = Top có X / Top có dữ liệu X · RestRate = Còn lại có X / Còn lại có dữ liệu X · Difference = TopRate − RestRate · Lift = TopRate / RestRate (khi RestRate &gt; 0). “Chưa rõ” không vào mẫu số. Đây là phân tích KHÁM PHÁ mối liên hệ — không phải bằng chứng nhân quả. Ngưỡng mẫu nhỏ: {th} (đổi ở Cài đặt). Cột <b>Thị trường</b> = tỉ lệ có đặc điểm trong hồ sơ Market Research (Bước 0) — chỉ đặt cạnh để so, không vào Chênh lệch hay Lift.
      </Callout>
      <div className="flex items-center gap-2 text-xs">
        Sắp xếp theo
        <SimpleSelect className="w-44" value={sortKey} onChange={(v) => setSortKey((v || 'name') as typeof sortKey)} options={[{ value: 'name', label: 'Thứ tự đặc điểm' }, { value: 'lift', label: 'Lift' }, { value: 'diff', label: 'Chênh lệch' }, { value: 'sug', label: 'Gợi ý sắp xếp' }]} />
      </div>
      {rows.length === 0 ? (
        <Empty>Chưa có đặc điểm.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Đặc điểm</TableHead>
                <TableHead>Top</TableHead>
                <TableHead>Còn lại</TableHead>
                <TableHead className="text-right">Chênh lệch</TableHead>
                <TableHead className="text-right">Lift</TableHead>
                <TableHead>Thị trường (Bước 0)</TableHead>
                <TableHead>Gợi ý sắp xếp</TableHead>
                <TableHead>Cảnh báo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map(({ f, s, m }) => {
                const sug = suggestScore(s, th)
                return (
                  <TableRow key={f.id}>
                    <TableCell>
                      <strong>{f.name}</strong>
                      <div className="text-xs text-muted-foreground">{FEATURE_CATEGORIES[f.category]}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {s.topHas}/{s.topKnown} = <b>{pct(s.topRate)}</b>
                      <div className="text-xs text-muted-foreground">có dữ liệu {s.topKnown}/{s.topSize}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {s.restHas}/{s.restKnown} = <b>{pct(s.restRate)}</b>
                      <div className="text-xs text-muted-foreground">có dữ liệu {s.restKnown}/{s.restSize}</div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">{diffText(s.difference)}</TableCell>
                    <TableCell className="text-right">{s.lift === null ? '—' : s.lift.toFixed(2)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {m.known ? (
                        <>
                          {m.has}/{m.known} = <b>{pct(m.rate)}</b>
                          <div className="text-xs text-muted-foreground">chỉ tham khảo</div>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">chưa đối chiếu</span>
                      )}
                    </TableCell>
                    <TableCell>{sug === null ? <span className="text-muted-foreground">mẫu chưa đủ</span> : sug.toFixed(2)}</TableCell>
                    <TableCell className="min-w-56 text-xs">{s.warnings.join(' ')}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

/** 4. Chọn 3–5 đặc điểm (đánh giá 5 khía cạnh điểm 1–5, đánh dấu chọn). */
export function SelectTab() {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { run, split } = useRun()
  if (!run) return null
  const features = db.list('feature')
  const chosen = features.filter((f) => assessmentOf(f, run.id).selected)
  const write = (f: GrowthRecord, patch: Parameters<typeof withAssessment>[2]) => act.patch('feature', f.id, withAssessment(db.get('feature', f.id)!, run.id, patch), { summary: `Đánh giá đặc điểm “${f.name}”` })
  return (
    <div className="space-y-3">
      <Callout tone={chosen.length >= 3 && chosen.length <= 5 ? 'info' : 'warn'}>
        Đang chọn <b>{chosen.length}</b> đặc điểm (cần 3–5). Không tự động chọn theo tỷ lệ cao — đánh giá đủ 8 khía cạnh rồi mới đánh dấu chọn. Điểm 1–5.
      </Callout>
      {features.length === 0 && <Empty>Chưa có đặc điểm.</Empty>}
      {features.map((f) => {
        const s = featureStats(f, split.top, split.rest, db.settings.smallSampleThreshold)
        const a = assessmentOf(f, run.id)
        return (
          <Section
            key={f.id}
            title={f.name}
            actions={
              <label className="flex items-center gap-1.5 text-xs">
                <Checkbox checked={a.selected} onCheckedChange={(v) => void write(f, { selected: !!v })} /> Chọn đặc điểm này
              </label>
            }
          >
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
              <span>Tỷ lệ Top: <b>{pct(s.topRate)}</b> ({s.topHas}/{s.topKnown})</span>
              <span>Chênh so với còn lại: <b>{diffText(s.difference)}</b></span>
              <span>Số mẫu có dữ liệu: <b>{s.topKnown + s.restKnown}</b></span>
              <span>Nhận diện trước bán: <b>{f.observableBeforePurchase ? 'Có' : 'Không'}</b></span>
            </div>
            {s.warnings.length > 0 && <p className="mt-1 text-xs text-destructive">{s.warnings.join(' ')}</p>}
            <div className="mt-3 flex flex-wrap gap-3">
              {ASSESS_KEYS.map(([key, label]) => (
                <Lbl key={key} label={label} className="w-40">
                  <SimpleSelect value={String((a as unknown as Record<string, unknown>)[key] ?? '')} placeholder="—" onChange={(v) => void write(f, { [key]: v ? Number(v) : null })} options={[{ value: '', label: '—' }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }))]} />
                </Lbl>
              ))}
            </div>
            <Lbl label="Ghi chú đánh giá" className="mt-3">
              <BlurArea value={a.note} rows={1} onCommit={(v) => void write(f, { note: v })} />
            </Lbl>
          </Section>
        )
      })}
    </div>
  )
}
