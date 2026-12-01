// Các danh sách con và khối riêng trong phiếu hồ sơ: mốc, link, kênh, dự án, câu nói, content, nhu cầu, tín hiệu, nhật ký tiếp cận, chấm điểm, phù hợp/trạng thái.
import { NeedsTop } from '../../ui/needs-wheel'
import { useState } from 'react'
import { ExternalLink, Info } from 'lucide-react'
import type { GrowthFields, GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { Callout, useConfirm } from '../../ui/common'
import { ChoiceChips, FieldInput, FilesField } from '../../ui/field-form'
import { num, today } from '../../lib/format'
import {
  CRITERIA,
  arr,
  channelOf,
  evaluate,
  milestonesSorted,
  newContact,
  newContent,
  newHouse,
  newMilestone,
  newNeed,
  newQuote,
  newSignal,
  newSocial,
  newStoryLink,
  parseLikesViews,
  rankOf,
  scoreOf,
  sortMilestones,
  starsMismatch,
  type Criteria,
} from '../../domain/market-research'
import {
  MR_ACTIVITY,
  MR_BUILDERS,
  MR_CONTENT_TOPICS,
  MR_COST_SOURCES,
  MR_EVIDENCE,
  MR_FIT_LABEL,
  MR_HOUSE_STATUS,
  MR_HOUSE_STYLES,
  MR_HOUSE_TYPES,
  MR_NEED_DEFS,
  MR_NEED_KINDS,
  MR_QUOTE_KINDS,
  MR_SIGNAL_TYPES,
  MR_SOCIAL_CHANNELS,
  MR_STATUSES,
  MR_STATUS_LABEL,
} from '../../domain/market-research-data'
import { ListEditor, RankBadge, ScoreCell, Stars } from './bits'

type Rec = GrowthRecord
type SetFn = (patch: GrowthFields) => void
interface P {
  rec: Rec
  set: SetFn
  disabled?: boolean
}

const NONE = '__none__'
function Pick({ value, onChange, options, placeholder = '— Chọn —', disabled }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string; disabled?: boolean }) {
  const all = value && !options.some((o) => o.value === value) ? [...options, { value, label: value }] : options
  return (
    <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? '' : v)} disabled={disabled}>
      <SelectTrigger className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{placeholder}</SelectItem>
        {all.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
const opts = (l: string[]) => l.map((x) => ({ value: x, label: x }))
const recOpts = (r: Record<string, string>) => Object.entries(r).map(([value, label]) => ({ value, label }))
const NumIn = ({ value, onChange, placeholder, disabled }: { value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; disabled?: boolean }) => (
  <Input type="number" inputMode="decimal" min={0} value={value == null ? '' : String(value)} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value.trim() === '' ? null : Number(e.target.value.replace(',', '.')))} />
)
const Lbl = ({ children }: { children: React.ReactNode }) => <p className="mb-1 text-xs font-medium">{children}</p>
const Ext = ({ url }: { url: string }) => (url.startsWith('http') ? <a className="inline-flex items-center gap-0.5 text-xs text-primary hover:underline" href={url} target="_blank" rel="noopener noreferrer">Mở <ExternalLink className="size-3" /></a> : null)

// ---------- câu chuyện ----------
export function Milestones({ rec, set, disabled }: P) {
  const list = arr<{ id: string; year: string; event: string; link: string }>(rec.milestones)
  const shown = sortMilestones(list.filter((m) => m.year || m.event))
  return (
    <div className="space-y-2">
      <Lbl>Các mốc chính</Lbl>
      {shown.length > 0 && (
        <ol className="space-y-0.5 border-l-2 pl-3 text-sm">
          {shown.map((m) => (
            <li key={m.id}><b className="mr-2 tabular-nums">{m.year || '?'}</b>{m.event} {m.link?.startsWith('http') && <Ext url={m.link} />}</li>
          ))}
        </ol>
      )}
      <ListEditor
        items={list}
        onChange={(milestones) => set({ milestones })}
        make={newMilestone}
        addLabel="Thêm mốc"
        noun="mốc"
        title={(m) => [m.year, m.event].filter(Boolean).join(' · ')}
        isBlank={(m) => !m.year && !m.event && !m.link}
        extra={list.length > 1 && !milestonesSorted(list) && <Button type="button" size="xs" variant="ghost" onClick={() => set({ milestones: sortMilestones(list) })}>⇅ Xếp theo năm</Button>}
        render={(m, up) => (
          <div className="grid gap-1.5 sm:grid-cols-[80px_1fr_1fr_auto]">
            <Input placeholder="Năm" value={m.year} disabled={disabled} onChange={(e) => up({ year: e.target.value })} />
            <Input placeholder="Sự kiện, ví dụ: Mở chi nhánh thứ 3 ở Đà Nẵng" value={m.event} disabled={disabled} onChange={(e) => up({ event: e.target.value })} />
            <Input placeholder="Link chứng minh mốc này" value={m.link ?? ''} disabled={disabled} onChange={(e) => up({ link: e.target.value })} />
            <Ext url={m.link ?? ''} />
          </div>
        )}
      />
    </div>
  )
}

export function StoryLinks({ rec, set, disabled }: P) {
  return (
    <div className="space-y-2">
      <Lbl>Link chứng minh câu chuyện <span className="font-normal text-muted-foreground">— bài họ tự kể, video phỏng vấn, báo chí viết về họ</span></Lbl>
      <ListEditor
        items={arr<{ id: string; title: string; url: string; channel: string }>(rec.storyLinks)}
        onChange={(storyLinks) => set({ storyLinks })}
        make={newStoryLink}
        addLabel="Thêm link"
        noun="link"
        sortable={false}
        title={(l) => l.title || l.url}
        isBlank={(l) => !l.title && !l.url}
        render={(l, up) => (
          <div className="grid gap-1.5 sm:grid-cols-[1fr_1fr_auto_auto]">
            <Input placeholder="Tiêu đề, ví dụ: Phỏng vấn trên VnExpress 2023" value={l.title} disabled={disabled} onChange={(e) => up({ title: e.target.value })} />
            <Input placeholder="https://…" value={l.url} disabled={disabled} onChange={(e) => up({ url: e.target.value, channel: channelOf(e.target.value) })} />
            {l.channel ? <Badge variant="secondary">{l.channel}</Badge> : <span />}
            <Ext url={l.url} />
          </div>
        )}
      />
    </div>
  )
}

// ---------- mạng xã hội ----------
export function Socials({ rec, set, disabled }: P) {
  const list = arr<{ id: string; channel: string; url: string; followers: number | null; activity: string; shots: string[] }>(rec.socials)
  const total = list.reduce((a, s) => a + (s.followers ?? 0), 0)
  return (
    <div className="space-y-2">
      {list.length > 1 && <p className="text-xs text-muted-foreground">{list.length} kênh · {num(total)} người theo dõi</p>}
      <ListEditor
        items={list}
        onChange={(socials) => set({ socials })}
        make={newSocial}
        addLabel="Thêm kênh"
        noun="kênh"
        sortable={false}
        title={(s) => [s.channel, s.url].filter(Boolean).join(' · ')}
        isBlank={(s) => !s.url && !s.shots.length && s.followers === null}
        render={(s, up) => (
          <div className="space-y-1.5">
            <div className="grid gap-1.5 sm:grid-cols-[140px_1fr_120px_150px_auto]">
              <Pick value={s.channel} onChange={(channel) => up({ channel })} options={opts(MR_SOCIAL_CHANNELS)} placeholder="— Kênh —" disabled={disabled} />
              <Input placeholder="https://…" value={s.url} disabled={disabled} onChange={(e) => up({ url: e.target.value, channel: (!s.channel || s.channel === channelOf(s.url)) && channelOf(e.target.value) ? channelOf(e.target.value) : s.channel })} />
              <NumIn value={s.followers} onChange={(followers) => up({ followers })} placeholder="Số theo dõi" disabled={disabled} />
              <Pick value={s.activity} onChange={(activity) => up({ activity })} options={recOpts(MR_ACTIVITY)} placeholder="— Mức hoạt động —" disabled={disabled} />
              <Ext url={s.url} />
            </div>
            <FilesField recordId={rec.id} value={s.shots} onChange={(shots) => up({ shots })} accept="image/*" maxFiles={5} prefix="mang-xa-hoi" disabled={disabled} />
          </div>
        )}
      />
    </div>
  )
}

// ---------- hành trình tăng trưởng (dự án) ----------
type House = ReturnType<typeof newHouse>
export function Houses({ rec, set, disabled }: P) {
  const list = arr<House>(rec.houses)
  const [open, setOpen] = useState<Set<string>>(new Set(list.length < 3 ? list.map((h) => h.id) : []))
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return (
    <ListEditor
      items={list}
      onChange={(houses) => set({ houses })}
      make={() => { const h = newHouse(); setOpen((o) => new Set(o).add(h.id)); return h }}
      addLabel="Thêm dự án"
      noun="dự án"
      title={(h) => h.name}
      isBlank={(h) => !h.name && !h.forWhom && !h.link}
      render={(h, up) => {
        const isOpen = open.has(h.id)
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Button type="button" size="xs" variant="ghost" onClick={() => toggle(h.id)}>{isOpen ? '▾' : '▸'}</Button>
              <Input className="font-medium" placeholder="Tên dự án đã / đang triển khai" value={h.name} disabled={disabled} onChange={(e) => up({ name: e.target.value })} />
              {!isOpen && h.status && <Badge variant="secondary">{MR_HOUSE_STATUS[h.status] ?? h.status}</Badge>}
            </div>
            {isOpen && (
              <div className="space-y-3 pl-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div><Lbl>Triển khai cho ai</Lbl><Input value={h.forWhom} disabled={disabled} onChange={(e) => up({ forWhom: e.target.value })} /></div>
                  <div><Lbl>Năm</Lbl><Input value={h.year} disabled={disabled} onChange={(e) => up({ year: e.target.value })} /></div>
                  <div><Lbl>Nơi triển khai</Lbl><Input value={h.place} disabled={disabled} onChange={(e) => up({ place: e.target.value })} /></div>
                  <div><Lbl>Loại hình doanh nghiệp</Lbl><Pick value={h.houseType} onChange={(houseType) => up({ houseType })} options={opts(MR_HOUSE_TYPES)} disabled={disabled} /></div>
                  <div><Lbl>Cách triển khai</Lbl><Pick value={h.style} onChange={(style) => up({ style })} options={opts(MR_HOUSE_STYLES)} disabled={disabled} /></div>
                  <div><Lbl>Số phòng ban</Lbl><NumIn value={h.floors} onChange={(floors) => up({ floors })} disabled={disabled} /></div>
                  <div><Lbl>Tình trạng</Lbl><Pick value={h.status} onChange={(status) => up({ status })} options={recOpts(MR_HOUSE_STATUS)} disabled={disabled} /></div>
                  <div><Lbl>Đơn vị tư vấn / triển khai</Lbl><Pick value={h.builder} onChange={(builder) => up({ builder })} options={[...recOpts(MR_BUILDERS)]} disabled={disabled} /></div>
                  {h.builder === 'don-vi-khac' && <div><Lbl>Tên đơn vị</Lbl><Input value={h.builderName} disabled={disabled} onChange={(e) => up({ builderName: e.target.value })} /></div>}
                  <div>
                    <Lbl>Chi phí (VND)</Lbl>
                    <FieldInput field={{ key: 'cost', label: 'Chi phí', type: 'money' }} record={h as unknown as Rec} kind="researchProfile" onChange={(_, v) => up({ cost: v as number | null })} disabled={disabled} />
                  </div>
                  <div><Lbl>Nguồn con số</Lbl><Pick value={h.costSource} onChange={(costSource) => up({ costSource })} options={opts(MR_COST_SOURCES)} disabled={disabled} /></div>
                  <div className="sm:col-span-2"><Lbl>Link bài đăng</Lbl><div className="flex items-center gap-2"><Input value={h.link} disabled={disabled} onChange={(e) => up({ link: e.target.value })} /><Ext url={h.link} /></div></div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div><Lbl>👍 Họ khen gì</Lbl><Textarea rows={2} value={h.praise} disabled={disabled} onChange={(e) => up({ praise: e.target.value })} /></div>
                  <div><Lbl>👎 Họ chê / tiếc gì</Lbl><Textarea rows={2} value={h.regret} disabled={disabled} onChange={(e) => up({ regret: e.target.value })} /></div>
                </div>
                <div><Lbl>Ảnh dự án</Lbl><FilesField recordId={rec.id} value={h.photos ?? []} onChange={(photos) => up({ photos })} accept="image/*" maxFiles={10} prefix="du-an" disabled={disabled} /></div>
              </div>
            )}
          </div>
        )
      }}
    />
  )
}

// ---------- bên trong họ ----------
export function Quotes({ rec, set, disabled }: P) {
  return (
    <div className="space-y-2">
      <Lbl>Câu nói đáng giá <span className="font-normal text-muted-foreground">— chép nguyên văn kèm link</span></Lbl>
      <ListEditor
        items={arr<ReturnType<typeof newQuote>>(rec.quotes)}
        onChange={(quotes) => set({ quotes })}
        make={newQuote}
        addLabel="Thêm câu nói"
        noun="câu nói"
        sortable={false}
        title={(q) => q.text.slice(0, 40)}
        isBlank={(q) => !q.text && !q.link}
        render={(q, up) => (
          <div className="space-y-1.5">
            <Textarea rows={2} placeholder="Nguyên văn câu nói" value={q.text} disabled={disabled} onChange={(e) => up({ text: e.target.value })} />
            <div className="grid gap-1.5 sm:grid-cols-[1fr_180px_auto]">
              <Input placeholder="Link nguồn" value={q.link} disabled={disabled} onChange={(e) => up({ link: e.target.value })} />
              <Pick value={q.kind} onChange={(kind) => up({ kind: kind || 'ho-tu-noi' })} options={recOpts(MR_QUOTE_KINDS)} disabled={disabled} />
              <Ext url={q.link} />
            </div>
          </div>
        )}
      />
    </div>
  )
}

export function Contents({ rec, set, disabled }: P) {
  return (
    <div className="space-y-2">
      <Lbl>Content họ hay đăng</Lbl>
      <ListEditor
        items={arr<ReturnType<typeof newContent>>(rec.contents)}
        onChange={(contents) => set({ contents })}
        make={newContent}
        addLabel="Thêm content"
        noun="content"
        title={(c) => c.title}
        isBlank={(c) => !c.title && !c.link}
        render={(c, up) => <ContentRow c={c} up={up} rec={rec} disabled={disabled} />}
      />
    </div>
  )
}
function ContentRow({ c, up, rec, disabled }: { c: ReturnType<typeof newContent>; up: (p: Partial<ReturnType<typeof newContent>>) => void; rec: Rec; disabled?: boolean }) {
  const [text, setText] = useState(() => [c.likes != null ? `${c.likes}` : '', c.views != null ? `${c.views}` : ''].filter(Boolean).join('/'))
  const [err, setErr] = useState('')
  return (
    <div className="space-y-1.5">
      <div className="grid gap-1.5 sm:grid-cols-[1fr_1fr_auto]">
        <Input placeholder="Tiêu đề / chủ đề bài" value={c.title} disabled={disabled} onChange={(e) => up({ title: e.target.value })} />
        <Input placeholder="Link bài" value={c.link} disabled={disabled} onChange={(e) => up({ link: e.target.value, channel: c.channel || channelOf(e.target.value) })} />
        <Ext url={c.link} />
      </div>
      <div className="grid gap-1.5 sm:grid-cols-3">
        <Pick value={c.channel} onChange={(channel) => up({ channel })} options={opts(MR_SOCIAL_CHANNELS)} placeholder="— Kênh —" disabled={disabled} />
        <Input type="date" value={c.date} disabled={disabled} onChange={(e) => up({ date: e.target.value })} />
        <div>
          <Input placeholder="Thích / xem · vd 948/51K" value={text} disabled={disabled} aria-invalid={!!err}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => { const r = parseLikesViews(text); if ('error' in r) setErr(r.error); else { setErr(''); up({ likes: r.likes, views: r.views }) } }} />
          {err && <p className="text-[11px] text-destructive">{err}</p>}
        </div>
      </div>
      <ChoiceChips value={c.topics} choices={MR_CONTENT_TOPICS} multi onChange={(topics) => up({ topics })} disabled={disabled} />
      <Textarea rows={2} placeholder="Quan điểm họ nêu trong bài" value={c.viewpoint} disabled={disabled} onChange={(e) => up({ viewpoint: e.target.value })} />
      <FilesField recordId={rec.id} value={c.shots ?? []} onChange={(shots) => up({ shots })} accept="image/*" maxFiles={5} prefix="content" disabled={disabled} />
    </div>
  )
}

// ---------- Việc · Đau · Sướng ----------
type Need = ReturnType<typeof newNeed>
export function Needs({ rec, set, disabled }: P) {
  const needs = arr<Need>(rec.needs)
  const jobs = needs.filter((n) => n.kind === 'job' && n.text.trim())
  // Bấm múi bánh xe / tiêu đề cột → cuộn tới danh sách sửa loại đó (như plugin).
  const pick = (k: string) => setTimeout(() => document.getElementById(`mr-needs-${rec.id}-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  return (
    <div className="space-y-4">
      <NeedsTop needs={needs} onPick={pick} />
      {MR_NEED_KINDS.map((kind) => {
        const def = MR_NEED_DEFS[kind]!
        const mine = needs.filter((n) => n.kind === kind)
        const used = new Set(mine.map((n) => n.text.trim().toLowerCase()))
        const upd = (id: string, patch: Partial<Need>) => set({ needs: needs.map((n) => (n.id === id ? { ...n, ...patch } : n)) })
        return (
          <div key={kind} id={`mr-needs-${rec.id}-${kind}`} className="scroll-mt-4 space-y-2 rounded-md border p-3">
            <p className="text-sm"><span className="mr-1">{def.icon}</span><b>{def.label}</b> <span className="text-xs text-muted-foreground">— {def.question} · {mine.length} ý</span></p>
            {mine.map((n) => (
              <NeedRow key={n.id} n={n} kind={kind} jobs={jobs} onChange={(p) => upd(n.id, p)} onRemove={() => set({ needs: needs.filter((x) => x.id !== n.id) })} disabled={disabled} />
            ))}
            <div className="flex flex-wrap gap-1">
              {(def.suggest ?? []).filter((s) => !used.has(s.toLowerCase())).slice(0, 12).map((s) => (
                <button key={s} type="button" disabled={disabled} className="rounded-full border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted" onClick={() => set({ needs: [...needs, newNeed(kind, s)] })}>+ {s}</button>
              ))}
            </div>
            <Button type="button" size="xs" variant="outline" disabled={disabled} onClick={() => set({ needs: [...needs, newNeed(kind)] })}>+ Ý khác…</Button>
          </div>
        )
      })}
    </div>
  )
}
function NeedRow({ n, kind, jobs, onChange, onRemove, disabled }: { n: Need; kind: string; jobs: Need[]; onChange: (p: Partial<Need>) => void; onRemove: () => void; disabled?: boolean }) {
  const def = MR_NEED_DEFS[kind]!
  const { ask, dialog } = useConfirm()
  const [more, setMore] = useState(false)
  return (
    <div className={cn('space-y-1.5 rounded border p-2', n.star && 'border-amber-300 bg-amber-50/50 dark:bg-amber-950/20')}>
      <div className="flex items-center gap-1.5">
        <button type="button" disabled={disabled} className={cn('text-lg leading-none', !n.star && 'opacity-30')} title="⭐ Quan trọng nhất" onClick={() => onChange({ star: !n.star })}>⭐</button>
        <Input value={n.text} disabled={disabled} placeholder={def.suggest?.[0] ? `Ví dụ: ${def.suggest[0]}` : ''} onChange={(e) => onChange({ text: e.target.value })} />
        <Button type="button" size="xs" variant="ghost" onClick={() => setMore(!more)}>{more ? '▴' : '▾'}</Button>
        <Button type="button" size="icon-xs" variant="ghost" aria-label="Bỏ ý" onClick={async () => { if (!n.text.trim() || (await ask({ title: `Bỏ ý “${n.text.slice(0, 40)}”?`, confirmText: 'Bỏ', danger: true }))) onRemove() }}>×</Button>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <Pick value={n.type} onChange={(type) => onChange({ type })} options={opts(def.types)} placeholder="— Loại —" disabled={disabled} />
        <Pick value={n.weight == null ? '' : String(n.weight)} onChange={(v) => onChange({ weight: v ? Number(v) : null })} options={[1, 2, 3, 4, 5].map((x) => ({ value: String(x), label: `${def.weightLabel}: ${x}/5` }))} placeholder={`— ${def.weightLabel} —`} disabled={disabled} />
      </div>
      {more && (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {kind === 'job' ? (
            <>
              <div><Lbl>Cách họ đang làm</Lbl><Input value={n.currentWay} disabled={disabled} onChange={(e) => onChange({ currentWay: e.target.value })} /></div>
              <div><Lbl>Mức hài lòng</Lbl><Pick value={n.satisfied} onChange={(satisfied) => onChange({ satisfied })} options={[{ value: 'hai-long', label: 'Hài lòng' }, { value: 'chua-hai-long', label: 'Chưa hài lòng' }]} disabled={disabled} /></div>
            </>
          ) : (
            <>
              <div><Lbl>Gắn với việc nào</Lbl><Pick value={n.jobId} onChange={(jobId) => onChange({ jobId })} options={jobs.map((j) => ({ value: j.id, label: j.text }))} placeholder="— Chưa gắn —" disabled={disabled} /></div>
              <div><Lbl>Họ đã thử gì</Lbl><Input value={n.tried} disabled={disabled} onChange={(e) => onChange({ tried: e.target.value })} /></div>
              <div><Lbl>Giải pháp của mình giải được không</Lbl><Pick value={n.fit} onChange={(fit) => onChange({ fit })} options={recOpts(MR_FIT_LABEL)} disabled={disabled} /></div>
              <div><Lbl>Giải bằng cách nào</Lbl><Input value={n.fitHow} disabled={disabled} onChange={(e) => onChange({ fitHow: e.target.value })} /></div>
            </>
          )}
          <div><Lbl>Bằng chứng</Lbl><Input value={n.evidence} placeholder="Nguồn, mốc thời gian…" disabled={disabled} onChange={(e) => onChange({ evidence: e.target.value })} /></div>
          <div className="flex items-end gap-2"><div className="flex-1"><Lbl>Link bằng chứng</Lbl><Input value={n.link} disabled={disabled} onChange={(e) => onChange({ link: e.target.value })} /></div><Ext url={n.link} /></div>
        </div>
      )}
      {dialog}
    </div>
  )
}

// ---------- tín hiệu mua ----------
export function Signals({ rec, set, disabled }: P) {
  return (
    <div className="space-y-2">
      <Lbl><b>Tín hiệu mua</b> <span className="font-normal text-muted-foreground">— đúng người, đúng lúc: họ sắp đầu tư</span></Lbl>
      <ListEditor
        items={arr<ReturnType<typeof newSignal>>(rec.signals)}
        onChange={(signals) => set({ signals })}
        make={() => newSignal('', today(), '', '')}
        addLabel="Thêm tín hiệu"
        noun="tín hiệu"
        sortable={false}
        title={(s) => s.type}
        isBlank={(s) => !s.type && !s.note}
        render={(s, up) => (
          <div className="grid gap-1.5 sm:grid-cols-[200px_140px_1fr_1fr_auto]">
            <Pick value={s.type} onChange={(type) => up({ type })} options={opts(MR_SIGNAL_TYPES)} placeholder="— Loại tín hiệu —" disabled={disabled} />
            <Input type="date" value={s.date} disabled={disabled} onChange={(e) => up({ date: e.target.value })} />
            <Input placeholder="Link bài đăng" value={s.link} disabled={disabled} onChange={(e) => up({ link: e.target.value })} />
            <Input placeholder="Ghi chú" value={s.note} disabled={disabled} onChange={(e) => up({ note: e.target.value })} />
            <Ext url={s.link} />
          </div>
        )}
      />
    </div>
  )
}

// ---------- chấm điểm ----------
export function Scoring({ rec, set, criteria, disabled }: P & { criteria: Criteria }) {
  const [info, setInfo] = useState('')
  const ev = evaluate(rec, criteria)
  const notes = (rec.scoreNotes ?? {}) as Record<string, { reason?: string; evidence?: string }>
  const setNote = (k: string, patch: { reason?: string; evidence?: string }) => set({ scoreNotes: { ...notes, [k]: { reason: '', evidence: '', ...notes[k], ...patch } } })
  const stars = rec.potentialStars as number | null
  return (
    <div className="space-y-3">
      <p className="text-sm">Bấm số 0–10; bấm lại để bỏ (về “chưa chấm”, không phải 0). Mỗi điểm ghi một dòng lý do. <b>Mức độ cạnh tranh: 10 = Ít cạnh tranh, mình dễ thắng.</b></p>
      {CRITERIA.map((c) => {
        const v = scoreOf(rec, c.key)
        const n = notes[c.key] ?? { reason: '', evidence: '' }
        const noReason = v !== null && !(n.reason ?? '').trim()
        return (
          <div key={c.key} className="space-y-1.5 rounded-md border p-2.5">
            <div className="flex items-center gap-2">
              <b className="text-sm">{c.label}</b>
              <button type="button" className="text-muted-foreground" onClick={() => setInfo(info === c.key ? '' : c.key)} aria-label="Câu hỏi gợi ý"><Info className="size-3.5" /></button>
              <ScoreCell v={v} />
              {rec.criteriaVersion !== criteria.version && v !== null && <Badge variant="outline" className="text-[10px]">v{rec.criteriaVersion}</Badge>}
              {criteria.weights[c.key] !== 1 && <Badge variant="secondary" className="text-[10px]">×{criteria.weights[c.key]}</Badge>}
            </div>
            {info === c.key && <Callout>{c.question}{'note' in c && c.note ? <div className="mt-1 font-medium">{c.note}</div> : null}</Callout>}
            <div className="flex flex-wrap gap-1" role="group" aria-label={c.label}>
              {Array.from({ length: 11 }, (_, i) => i).map((i) => (
                <button key={i} type="button" disabled={disabled} className={cn('size-7 rounded border text-xs tabular-nums', v === i ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')} onClick={() => set({ [`score_${c.key}`]: v === i ? null : i, criteriaVersion: criteria.version })}>{i}</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Input className="min-w-48 flex-1" aria-invalid={noReason} placeholder={noReason ? 'Chưa ghi lý do chấm' : 'Lý do chấm (một dòng bằng chứng)'} value={n.reason ?? ''} disabled={disabled} onChange={(e) => setNote(c.key, { reason: e.target.value })} />
              {(['bang-chung', 'doan'] as const).map((k) => (
                <button key={k} type="button" disabled={disabled} className={cn('rounded-full border px-2 py-0.5 text-xs', n.evidence === k && 'border-primary bg-primary/10 text-primary')} onClick={() => setNote(c.key, { evidence: n.evidence === k ? '' : k })}>{MR_EVIDENCE[k]}</button>
              ))}
            </div>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-3 rounded-md bg-muted/50 p-2.5 text-sm">
        <span>Tổng <b>{ev.total === null ? `chưa đủ (${ev.scored}/8)` : `${ev.total}/80`}</b></span>
        <RankBadge rank={rankOf(ev.total, criteria)} />
        <span className="text-xs text-muted-foreground">Bộ tiêu chí v{criteria.version}{rec.criteriaVersion !== criteria.version ? ` · hồ sơ chấm lần cuối theo v${rec.criteriaVersion}` : ''} · A ≥ {criteria.thresholdA} · B {criteria.thresholdB}–{criteria.thresholdA - 1} · C &lt; {criteria.thresholdB}</span>
        <span className="ml-auto flex items-center gap-1.5">Tiềm năng: <Stars value={stars} onChange={disabled ? undefined : (v) => set({ potentialStars: v })} /></span>
      </div>
      {starsMismatch(stars, ev.total) && <Callout tone="warn">⚠ {stars} sao lệch xa tổng {ev.total}/80 (tương đương ~{Math.round(((ev.total ?? 0) / 16) * 10) / 10} sao). Xem lại cảm nhận hoặc điểm từng tiêu chí.</Callout>}
    </div>
  )
}

// ---------- phù hợp để + trạng thái + nhật ký ----------
export function FitBlock({ rec, set, disabled }: P) {
  const rows: [string, string, string][] = [['fitCustomer', 'fitCustomerNote', 'Khách hàng'], ['fitPartner', 'fitPartnerNote', 'Đối tác'], ['fitAffiliate', 'fitAffiliateNote', 'Affiliater']]
  return (
    <div className="space-y-2">
      <Lbl>Họ phù hợp để <span className="font-normal text-muted-foreground">— tích được nhiều</span></Lbl>
      {rows.map(([k, nk, label]) => (
        <div key={k} className="grid items-center gap-2 sm:grid-cols-[150px_1fr]">
          <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={!!rec[k]} disabled={disabled} onCheckedChange={(v) => set({ [k]: !!v })} />{label}</label>
          <Input placeholder="Cách hợp tác đề xuất" value={(rec[nk] as string) ?? ''} disabled={disabled} onChange={(e) => set({ [nk]: e.target.value })} />
        </div>
      ))}
    </div>
  )
}

export function StatusBlock({ rec, onStatus, disabled }: { rec: Rec; onStatus: (s: string) => void; disabled?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Lbl>Trạng thái tiếp cận</Lbl>
      <div className="flex flex-wrap gap-1.5">
        {MR_STATUSES.map((s) => (
          <button key={s} type="button" disabled={disabled} className={cn('rounded-full border px-2.5 py-1 text-xs', rec.status === s ? (s === 'loai' ? 'border-destructive bg-destructive/10 text-destructive' : 'border-primary bg-primary/10 font-medium text-primary') : 'hover:bg-muted')} onClick={() => onStatus(s)}>{MR_STATUS_LABEL[s]}</button>
        ))}
      </div>
    </div>
  )
}

export function Contacts({ rec, set, disabled }: P) {
  const list = arr<ReturnType<typeof newContact>>(rec.contacts)
  return (
    <div className="space-y-2">
      <Lbl>Nhật ký tiếp cận</Lbl>
      <ListEditor
        items={list}
        onChange={(contacts) => set({ contacts })}
        make={newContact}
        addLabel="Ghi lần liên hệ"
        noun="dòng liên hệ"
        sortable={false}
        title={(c) => [c.date, c.channel, c.content].filter(Boolean).join(' · ')}
        isBlank={(c) => !c.content && !c.response}
        render={(c, up) => (
          <div className="grid gap-1.5 sm:grid-cols-[140px_130px_1fr_1fr]">
            <Input type="date" value={c.date} disabled={disabled} onChange={(e) => up({ date: e.target.value })} />
            <Input placeholder="Messenger" value={c.channel} disabled={disabled} onChange={(e) => up({ channel: e.target.value })} />
            <Input placeholder="Hỏi thăm dự án" value={c.content} disabled={disabled} onChange={(e) => up({ content: e.target.value })} />
            <Input placeholder="Hẹn nói chuyện cuối tuần" value={c.response} disabled={disabled} onChange={(e) => up({ response: e.target.value })} />
          </div>
        )}
      />
    </div>
  )
}

