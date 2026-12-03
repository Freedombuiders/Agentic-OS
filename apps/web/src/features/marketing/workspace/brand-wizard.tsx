import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Check, Loader2, Plus, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { BRAND_CTA_STYLES, BRAND_CTA_STYLE_LABELS, BRAND_LEVELS, marketingBrandSchema, type MarketingBrand, type MarketingWorkspace, type MktChannel } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { PLATFORM_NAME } from '../marketing-api'
import { ADDRESS_LABELS, QuestionsDialog, SuggestDialog, applySuggestion } from './brand-ai'
import { Field, RefField, SelectField, SourcesField } from './fields'
import { slug, workspaceApi } from './workspace-api'

export const STEPS = [
  { id: 1, title: 'Định vị & thông điệp', hint: 'Tên, định vị, trụ nội dung' },
  { id: 2, title: 'Khách hàng mục tiêu', hint: 'Viết cho ai' },
  { id: 3, title: 'Giọng & cách nói', hint: 'Xưng hô, năng lượng, pha trộn' },
  { id: 4, title: 'Nhân vật & giọng đọc', hint: 'Người dẫn video' },
  { id: 5, title: 'Kênh đăng', hint: 'Gán kênh đã kết nối' },
  { id: 6, title: 'Luật content Kane', hint: 'Mức thương hiệu, lỗi cần tránh' },
] as const
const STATUS = { draft: 'Bản nháp', active: 'Đang dùng', paused: 'Tạm ngưng' }
const TARGETS = { feelings: 25, facts: 20, fun: 15 } as const
const MIX_LABEL = { feelings: 'Cảm xúc', facts: 'Dữ kiện', fun: 'Vui' } as const
const CTA_EXAMPLE: Record<(typeof BRAND_CTA_STYLES)[number], string> = {
  democratic: '"Anh chị muốn thử cách này cho đội mình không?"',
  benevolent: '"Mình để sẵn bản checklist cho anh chị nào đang kẹt ở bước này."',
  'laissez-faire': '"Cách này hợp với mình, anh chị xem thử nhé."',
}
const LEVEL_INFO: Record<(typeof BRAND_LEVELS)[number], { title: string; desc: string }> = {
  none: { title: 'Không thương hiệu', desc: 'Không logo, không intro. Nội dung đi một mình.' },
  end: { title: 'Cuối video', desc: 'Chỉ một logo hoặc câu chốt ở cuối video.' },
  subtle: { title: 'Góc nhỏ suốt video', desc: 'Logo nhỏ ở góc, không chiếm khung hình.' },
}
const DRIVERS = ['Phán xét giá trị: "tốt nhất", "bắt buộc phải", "ai cũng sai".', 'Kêu gọi kiểu ra lệnh: "Mua ngay!", "Đừng bỏ lỡ!".', 'Khoe thương hiệu trước khi có giá trị: intro dài, logo lớn.', 'Nội dung chỉ nói về mình, không giải quyết điều người xem quan tâm.']
const energyText = (n: number) => (n <= 3 ? 'điềm, chậm rãi' : n <= 6 ? 'cân bằng, tự nhiên' : n <= 8 ? 'thân thiện, không hô hào' : 'sôi nổi, nhiều nhịp')

export function stepDone(b: MarketingBrand, id: number): boolean {
  switch (id) {
    case 1: return !!b.name.trim() && !!b.positioning.trim() && b.pillars.some((p) => p.trim())
    case 2: return !!b.audience.trim()
    case 3: return !!b.voice.trim() || b.style.lastDabs.length > 0
    case 4: return b.personaIds.length > 0 && !!b.defaultPersonaId
    case 5: return b.channelIds.length > 0
    default: return !!b.rules.trim() || b.style.avoid.length > 0 || b.colors.length > 0 || !!b.logo
  }
}

function ChipsEditor({ label, value, onChange, placeholder, max }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder: string; max: number }) {
  const [draft, setDraft] = useState('')
  const add = () => { const v = draft.trim(); if (v && !value.includes(v) && value.length < max) onChange([...value, v]); setDraft('') }
  return <div className="space-y-2"><div className="flex flex-wrap gap-1.5">{value.map((v) => <Badge key={v} variant="secondary" className="gap-1">{v}<button type="button" aria-label={`Bỏ ${v}`} className="rounded-full hover:text-destructive" onClick={() => onChange(value.filter((x) => x !== v))}><X className="size-3" aria-hidden /></button></Badge>)}</div>
    <div className="flex gap-2"><Input aria-label={label} value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} /><Button type="button" variant="outline" onClick={add} disabled={!draft.trim()}><Plus aria-hidden />Thêm</Button></div></div>
}
function Block({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return <div className="space-y-3 border-t py-4 first:border-t-0"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{title}</h3>{right}</div>{children}</div>
}
function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ id: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="inline-flex flex-wrap overflow-hidden rounded-lg border">{options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${value === o.id ? 'bg-primary text-primary-foreground' : 'bg-card hover:bg-accent'}`}>{o.label}</button>)}</div>
}

function VoiceTest({ brand }: { brand: MarketingBrand }) {
  const run = useMutation({ mutationFn: () => workspaceApi.voiceSample(brand) })
  const d = run.data
  return <Block title="Thử giọng" right={<Button type="button" size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}{d ? 'Viết lại đoạn mẫu' : 'Viết đoạn mẫu'}</Button>}>
    {!d && !run.isError && <p className="text-sm text-muted-foreground">Nhờ bot viết khoảng 80 từ đúng giọng đang chọn (dùng cả phần chưa lưu) để nghe thử.</p>}
    {run.isError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{run.error.message}</p>}
    {d && <><p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm leading-relaxed">{d.text}</p>
      <div className="flex flex-wrap gap-1.5">{d.mix ? (Object.keys(MIX_LABEL) as Array<keyof typeof MIX_LABEL>).map((k) => <Badge key={k} variant={d.mix![k] >= TARGETS[k] ? 'secondary' : 'outline'}>{MIX_LABEL[k]} ~{d.mix![k]}%</Badge>) : <Badge variant="outline">Bot chưa ước lượng tỉ lệ</Badge>}</div>
      <p className="text-xs text-muted-foreground">Tỉ lệ chỉ là ước lượng của bot, không phải số đo chính xác.</p></>}
  </Block>
}

function Step3({ b, set, setStyle }: { b: MarketingBrand; set: <K extends keyof MarketingBrand>(k: K, v: MarketingBrand[K]) => void; setStyle: (p: Partial<MarketingBrand['style']>) => void }) {
  const s = b.style
  const total = s.mix.feelings + s.mix.facts + s.mix.fun
  return <>
    <Block title="Xưng hô"><Seg label="Xưng hô" value={s.address} onChange={(address) => setStyle({ address })} options={(['tony-anh-chi', 'minh-ban', 'toi-cac-ban', 'custom'] as const).map((id) => ({ id, label: ADDRESS_LABELS[id] }))} />
      {s.address === 'custom' && <Field label="Cách xưng hô riêng" value={s.addressCustom} onChange={(addressCustom) => setStyle({ addressCustom })} placeholder="em / các chị" />}</Block>
    <Block title="Năng lượng giọng" right={<span className="text-sm text-muted-foreground">{s.energy}/10 · {energyText(s.energy)}</span>}>
      <div className="flex items-center gap-3"><span className="text-xs text-muted-foreground">Điềm</span><input type="range" aria-label="Năng lượng giọng" min={1} max={10} value={s.energy} onChange={(e) => setStyle({ energy: Number(e.target.value) })} className="h-2 flex-1 accent-primary" /><span className="text-xs text-muted-foreground">Sôi nổi</span></div></Block>
    <Block title="Pha trộn Cảm xúc · Dữ kiện · Vui" right={<Badge variant={total >= 75 ? 'secondary' : 'outline'} className={total >= 75 ? '' : 'border-destructive text-destructive'}>Tổng {total}% · cần ≥ 75%</Badge>}>
      <div className="grid grid-cols-[72px_minmax(0,1fr)_88px] items-center gap-x-3 gap-y-3 text-sm">{(Object.keys(MIX_LABEL) as Array<keyof typeof MIX_LABEL>).map((k) => <MixRow key={k} k={k} v={s.mix[k]} onChange={(v) => setStyle({ mix: { ...s.mix, [k]: v } })} />)}</div>
      <div className="space-y-3 pt-1">
        <label className="flex items-center gap-3 text-sm"><Switch checked={s.blockValues} onCheckedChange={(blockValues) => setStyle({ blockValues })} aria-label="Chặn câu phán xét giá trị" /><span>Chặn câu phán xét giá trị <span className="text-muted-foreground">("tốt nhất", "bắt buộc phải")</span></span></label>
        <label className="flex items-center gap-3 text-sm"><Switch checked={s.blockAutocratic} onCheckedChange={(blockAutocratic) => setStyle({ blockAutocratic })} aria-label="Chặn lời kêu gọi kiểu ra lệnh" /><span>Chặn lời kêu gọi kiểu ra lệnh <span className="text-muted-foreground">("Mua ngay!", "Đừng bỏ lỡ!")</span></span></label>
      </div></Block>
    <Block title="Kiểu kêu gọi hành động ưa dùng"><div className="grid gap-2 sm:grid-cols-3">{BRAND_CTA_STYLES.map((id) => <button key={id} type="button" aria-pressed={s.ctaStyle === id} onClick={() => setStyle({ ctaStyle: id })} className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring ${s.ctaStyle === id ? 'border-primary bg-secondary ring-1 ring-primary' : 'bg-card hover:bg-accent'}`}><b className="text-sm font-semibold">{BRAND_CTA_STYLE_LABELS[id]}</b><span className="text-xs text-muted-foreground">{CTA_EXAMPLE[id]}</span></button>)}</div></Block>
    <Block title="Từ giữ nguyên tiếng Anh"><ChipsEditor label="Thêm từ giữ tiếng Anh" value={s.keepEnglish} onChange={(keepEnglish) => setStyle({ keepEnglish })} placeholder="AI Agent, Workflow…" max={40} /></Block>
    <Block title="Câu chốt mẫu (Last Dab)"><Textarea aria-label="Câu chốt mẫu" rows={3} value={s.lastDabs.join('\n')} onChange={(e) => setStyle({ lastDabs: e.target.value.split('\n').map((x) => x.slice(0, 300)) })} /><p className="text-xs text-muted-foreground">Mỗi dòng một câu chốt.</p></Block>
    <VoiceTest brand={b} />
    <details className="rounded-lg border px-3 py-2"><summary className="cursor-pointer text-sm font-medium">Chi tiết thêm</summary><div className="space-y-4 py-3">
      <Field label="Giọng văn & cách xưng hô" multiline value={b.voice} onChange={(v) => set('voice', v)} placeholder="Gần gũi, thẳng, có chút hài…" />
      <Field label="Quy tắc lời thoại video" multiline value={b.speaking} onChange={(v) => set('speaking', v)} />
      <Field label="Giọng trả lời khách" multiline value={b.chat} onChange={(v) => set('chat', v)} />
    </div></details>
  </>
}
function MixRow({ k, v, onChange }: { k: keyof typeof MIX_LABEL; v: number; onChange: (v: number) => void }) {
  return <><span>{MIX_LABEL[k]}</span><input type="range" aria-label={`${MIX_LABEL[k]} %`} min={0} max={100} step={1} value={v} onChange={(e) => onChange(Number(e.target.value))} className="h-2 accent-primary" /><span className={v >= TARGETS[k] ? 'text-muted-foreground' : 'text-destructive'}>{v}% · ≥{TARGETS[k]}</span></>
}

export function BrandWizard({ initial, w, channels, step, onStep, onSaved, onUpdated, quickBrain }: {
  initial: MarketingBrand | null; w: MarketingWorkspace; channels: MktChannel[]; step: number; onStep: (n: number) => void
  onSaved: (w: MarketingWorkspace, id: string) => void; onUpdated?: () => void; quickBrain?: React.ReactNode
}) {
  const [brand, setBrand] = useState<MarketingBrand>(() => initial ?? { ...marketingBrandSchema.parse({ id: 'thuong-hieu-moi', name: 'Thương hiệu mới' }), name: '' })
  const [base, setBase] = useState({ folderId: w.folderId, hash: w.hash })
  const [created, setCreated] = useState(!!initial)
  const [customId, setCustomId] = useState(false)
  const [colors, setColors] = useState(brand.colors.join(', '))
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'suggest' | 'questions' | null>(null)
  const set = <K extends keyof MarketingBrand>(k: K, v: MarketingBrand[K]) => setBrand((b) => ({ ...b, [k]: v }))
  const setStyle = (p: Partial<MarketingBrand['style']>) => setBrand((b) => ({ ...b, style: { ...b.style, ...p } }))
  const cur = STEPS.find((s) => s.id === step) ?? STEPS[0]
  const merged = useMemo(() => ({ ...brand, colors: colors.split(/[,\s]+/).filter((c) => /^#[a-f0-9]{6}$/i.test(c)) }), [brand, colors])
  const done = STEPS.map((s) => stepDone(merged, s.id))
  const count = done.filter(Boolean).length
  const missing = STEPS.filter((_, i) => !done[i]).map((s) => s.title)
  const stale = w.hash !== base.hash
  const save = useMutation({ mutationFn: (b: MarketingBrand) => workspaceApi.saveBrand(base, b, !created), onError: (e: Error) => setError(e.message) })
  const owned = new Map(w.catalog.brands.filter((b) => b.id !== initial?.id).flatMap((b) => b.channelIds.map((id) => [id, b.name] as const)))

  function submit(next: number | null) {
    const parsed = marketingBrandSchema.safeParse({ ...brand, pillars: brand.pillars.filter((p) => p.trim()), style: { ...brand.style, lastDabs: brand.style.lastDabs.map((x) => x.trim()).filter(Boolean) }, colors: colors.split(/[,\s]+/).filter(Boolean) })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Kiểm tra dữ liệu'); return }
    setError('')
    save.mutate(parsed.data, { onSuccess: (r) => { setBase({ folderId: r.workspace.folderId, hash: r.workspace.hash }); setCreated(true); setBrand(parsed.data); onSaved(r.workspace, parsed.data.id); toast.success('Đã lưu hồ sơ vào Brain'); if (next) onStep(next) } })
  }
  const nextLabel = step < 6 ? `Lưu & sang bước ${step + 1}` : 'Lưu & hoàn tất'
  const nextStep = step < 6 ? step + 1 : null
  const noSteps = (c: MktChannel) => `${PLATFORM_NAME[c.platform] ?? c.platform} · ${c.status === 'active' ? 'Đã kết nối' : 'Cần kiểm tra kết nối'}`

  return <div className="space-y-4">
    <Card className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-2"><div className="flex flex-wrap items-baseline gap-2"><span className="text-2xl font-bold">{count}/6</span><span className="text-sm text-muted-foreground">bước đã xong{count < 6 ? ' · agent đã dùng được, nhưng chấm bài chưa đủ luật' : ' · agent có đủ thông tin để viết và chấm bài'}</span></div><Progress value={(count / 6) * 100} aria-label="Tiến độ thiết lập" className="h-2" /></div>
      <div className="flex flex-wrap gap-1.5">{missing.map((m) => <Badge key={m} variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-400">Thiếu: {m}</Badge>)}</div>
      <Button type="button" onClick={() => setDialog('suggest')} disabled={!brand.name.trim()}><Sparkles aria-hidden />AI điền giúp</Button>
    </Card>
    <div className="grid items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)] 2xl:grid-cols-[230px_minmax(0,1fr)_300px]">
      <nav aria-label="Các bước thiết lập" className="flex gap-1 overflow-x-auto lg:flex-col">{STEPS.map((s, i) => <button key={s.id} type="button" aria-current={step === s.id ? 'step' : undefined} onClick={() => onStep(s.id)} className={`flex min-w-44 items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring lg:min-w-0 ${step === s.id ? 'border-border bg-card' : 'border-transparent'}`}>
        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${step === s.id ? 'bg-primary text-primary-foreground' : done[i] ? 'bg-emerald-600 text-white' : 'bg-muted'}`}>{done[i] && step !== s.id ? <Check className="size-3.5" aria-label="Đã xong" /> : s.id}</span>
        <span className="min-w-0"><span className="block text-sm font-semibold">{s.title}</span><span className="block text-xs text-muted-foreground">{step === s.id ? 'Đang sửa' : s.hint}</span></span></button>)}</nav>
      <Card className="min-w-0 gap-0 p-5">
        <div className="space-y-1 pb-3"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bước {step} / 6</span><h2 className="text-lg font-bold">{cur.title}</h2></div>
        {step === 1 && <>
          <div className="grid gap-4 py-3 sm:grid-cols-2"><Field label="Tên thương hiệu" required value={brand.name} onChange={(name) => setBrand((b) => ({ ...b, name, ...(!created && !customId ? { id: slug(name) || 'thuong-hieu-moi' } : {}) }))} /><Field label="Mã thương hiệu" value={brand.id} disabled={created} onChange={(id) => { setCustomId(true); set('id', id) }} hint="Mã cố định để liên kết nội dung và video." /></div>
          <div className="grid gap-4 pb-3 sm:grid-cols-2"><SelectField label="Loại thương hiệu" value={brand.kind} onChange={(v) => set('kind', v as MarketingBrand['kind'])}><option value="personal">Cá nhân</option><option value="company">Công ty</option><option value="product">Sản phẩm</option></SelectField><SelectField label="Trạng thái" value={brand.status} onChange={(v) => set('status', v as MarketingBrand['status'])}><option value="draft">Bản nháp</option><option value="active">Đang dùng</option><option value="paused">Tạm ngưng</option></SelectField></div>
          <div className="space-y-4 border-t py-4"><Field label="Định vị & thông điệp" multiline value={brand.positioning} onChange={(v) => set('positioning', v)} /><Field label="Trụ nội dung" multiline value={brand.pillars.join('\n')} onChange={(v) => set('pillars', v.split('\n'))} hint="Mỗi dòng một trụ. Dùng riêng cho thương hiệu này." /><Field label="Lời kêu gọi hành động & link đích" multiline value={brand.cta} onChange={(v) => set('cta', v)} /></div>
          <Block title="Tài liệu nguồn từ Brain"><SourcesField value={brand.sources} onChange={(v) => set('sources', v)} w={w} /></Block>
        </>}
        {step === 2 && <div className="space-y-4 py-3"><Field label="Khách hàng mục tiêu" multiline value={brand.audience} onChange={(v) => set('audience', v)} hint="Họ là ai, đang kẹt ở đâu, muốn đạt điều gì. Bot viết cho đúng người này." /></div>}
        {step === 3 && <Step3 b={brand} set={set} setStyle={setStyle} />}
        {step === 4 && <div className="space-y-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">Một thương hiệu dùng được nhiều nhân vật; một nhân vật gán được cho nhiều thương hiệu. Logo, giọng văn và nội dung theo thương hiệu của video.</p>
          {w.catalog.personas.length ? w.catalog.personas.map((p) => <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border p-3 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={brand.personaIds.includes(p.id)} onChange={(e) => setBrand((b) => ({ ...b, personaIds: e.target.checked ? [...b.personaIds, p.id] : b.personaIds.filter((id) => id !== p.id), defaultPersonaId: !e.target.checked && b.defaultPersonaId === p.id ? null : b.defaultPersonaId }))} />{p.name}</label>) : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Chưa có nhân vật. Thêm nhân vật trong thư viện trước khi gán.</p>}
          <SelectField label="Nhân vật mặc định" value={brand.defaultPersonaId ?? ''} onChange={(v) => set('defaultPersonaId', v || null)}><option value="">Không có người dẫn mặc định</option>{w.catalog.personas.filter((p) => brand.personaIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField>
          <Button type="button" variant="outline" asChild><Link to="/marketing/setup?tab=personas">Mở thư viện nhân vật & giọng đọc<ArrowRight aria-hidden /></Link></Button>
        </div>}
        {step === 5 && <div className="space-y-3 py-3">
          <p className="text-xs text-muted-foreground">Mỗi kênh có một thương hiệu quản lý chính. Gỡ gán ở thương hiệu cũ trước khi chuyển.</p>
          {channels.length ? channels.map((c) => <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border p-3"><input type="checkbox" className="size-4 accent-primary" checked={brand.channelIds.includes(c.id)} disabled={owned.has(c.id)} onChange={(e) => set('channelIds', e.target.checked ? [...brand.channelIds, c.id] : brand.channelIds.filter((id) => id !== c.id))} /><span className="min-w-0 flex-1"><span className="block text-sm">{c.name}</span><span className="text-xs text-muted-foreground">{noSteps(c)}{owned.has(c.id) ? ` · thuộc ${owned.get(c.id)}` : ''}</span></span></label>) : <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">Chưa có kênh. Kết nối và đồng bộ kênh trước, rồi quay lại gán.</p>}
          {brand.channelIds.filter((id) => !channels.some((c) => c.id === id)).map((id) => <label key={id} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked onChange={() => set('channelIds', brand.channelIds.filter((v) => v !== id))} />{id} · chưa đồng bộ</label>)}
          <Button type="button" variant="outline" asChild><Link to="/marketing/channels">Kết nối & đồng bộ kênh<ArrowRight aria-hidden /></Link></Button>
        </div>}
        {step === 6 && <>
          <Block title="Mức hiện diện thương hiệu"><p className="text-sm leading-relaxed text-muted-foreground">Theo Brendan Kane: bắt đầu với thương hiệu tối thiểu để format được lan truyền trước, rồi thêm dần sau khi format đã viral.</p>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Mức hiện diện thương hiệu">{BRAND_LEVELS.map((id) => <button key={id} type="button" role="radio" aria-checked={brand.style.brandLevel === id} onClick={() => setStyle({ brandLevel: id })} className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring ${brand.style.brandLevel === id ? 'border-primary bg-secondary ring-1 ring-primary' : 'bg-card hover:bg-accent'}`}><b className="text-sm font-semibold">{LEVEL_INFO[id].title}</b><span className="text-xs text-muted-foreground">{LEVEL_INFO[id].desc}</span></button>)}</div></Block>
          <Block title="4 lỗi kéo hiệu quả xuống (luật cố định)"><ul className="list-disc space-y-1 pl-5 text-sm">{DRIVERS.map((d) => <li key={d}>{d}</li>)}</ul><p className="text-xs text-muted-foreground">Bot Kiểm duyệt chấm bài theo các luật này cho mọi thương hiệu.</p></Block>
          <Block title="Điều cần tránh thêm"><ChipsEditor label="Thêm điều cần tránh" value={brand.style.avoid} onChange={(avoid) => setStyle({ avoid })} placeholder="Ví dụ: nhắc đối thủ, số liệu chưa kiểm chứng" max={30} /></Block>
          <Block title="Luật bắt buộc & điều cần tránh (mô tả tự do)"><Field label="Luật bắt buộc" multiline value={brand.rules} onChange={(v) => set('rules', v)} /></Block>
          <Block title="Nhận diện"><div className="grid gap-4 sm:grid-cols-2"><Field label="Màu nhận diện" value={colors} onChange={setColors} hint="Mã màu #RRGGBB, ngăn cách bằng dấu phẩy." /><Field label="Font chữ" value={brand.font} onChange={(v) => set('font', v)} /></div><RefField label="Logo" value={brand.logo} onChange={(v) => set('logo', v)} w={w} media /></Block>
        </>}
        {error && <div role="alert" className="mt-3 space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"><p>{error}</p>{(stale || /đã đổi/.test(error)) && <Button type="button" size="sm" variant="outline" onClick={() => { setBase({ folderId: w.folderId, hash: w.hash }); setError(''); onUpdated?.() }}>Dùng hồ sơ mới nhất làm nền rồi lưu lại</Button>}</div>}
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" disabled={step <= 1 || save.isPending} onClick={() => onStep(step - 1)}>Quay lại</Button>
          <Button type="button" disabled={save.isPending || !brand.name.trim()} onClick={() => submit(nextStep)}>{save.isPending ? 'Đang lưu vào Brain…' : nextLabel}</Button>
        </div>
      </Card>
      <aside className="min-w-0 space-y-3 lg:col-span-2 2xl:col-span-1" aria-label="Agent sẽ đọc">
        <Card className="gap-0 p-4 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Agent sẽ đọc</span>
          <Kv label="Thương hiệu"><b>{brand.name || 'Chưa đặt tên'}</b> · {{ personal: 'Cá nhân', company: 'Công ty', product: 'Sản phẩm' }[brand.kind]} · {STATUS[brand.status]}</Kv>
          <Kv label="Định vị">{brand.positioning || <span className="text-muted-foreground">Chưa có</span>}</Kv>
          <Kv label="Viết cho ai">{brand.audience || <span className="text-muted-foreground">Chưa có</span>}</Kv>
          <Kv label="Giọng">{ADDRESS_LABELS[brand.style.address]} · năng lượng {brand.style.energy}/10 · Cảm xúc {brand.style.mix.feelings}% / Dữ kiện {brand.style.mix.facts}% / Vui {brand.style.mix.fun}%</Kv>
          <Kv label="Nhận diện"><span className="flex flex-wrap items-center gap-1.5">{merged.colors.map((c) => <span key={c} className="size-4 rounded border" style={{ backgroundColor: c }} title={c} />)}{brand.font && <span className="text-xs text-muted-foreground">{brand.font}</span>}{!merged.colors.length && !brand.font && <span className="text-muted-foreground">Chưa có</span>}</span></Kv>
          <Kv label="Kênh"><span className="flex flex-wrap gap-1">{brand.channelIds.map((id) => { const c = channels.find((x) => x.id === id); return <Badge key={id} variant={c ? 'secondary' : 'outline'}>{c?.name ?? `${id} chưa nối`}</Badge> })}{!brand.channelIds.length && <span className="text-muted-foreground">Chưa gán</span>}</span></Kv>
          <Kv label="Lưu ở"><code className="break-all text-xs">{w.folderName} › {w.path}</code></Kv>
          <div className="mt-3 space-y-2 rounded-lg bg-muted p-3"><b className="text-[13px]">Thiết lập nhanh cho thương hiệu mới</b>
            <Button type="button" size="sm" variant="outline" className="w-full justify-start" onClick={() => setDialog('questions')}>Trả lời 8 câu hỏi</Button>
            <Button type="button" size="sm" variant="outline" className="w-full justify-start" disabled title="Sắp có">Dán link website hoặc kênh · sắp có</Button>
            {quickBrain}
          </div>
        </Card>
      </aside>
    </div>
    {dialog === 'suggest' && <SuggestDialog brand={merged} folderId={w.folderId} onClose={() => setDialog(null)} onApply={(s, keys) => { setBrand((b) => applySuggestion(b, s, keys)); toast.success('Đã điền vào form. Chưa lưu, xem lại rồi bấm Lưu.') }} />}
    {dialog === 'questions' && <QuestionsDialog brand={brand} onClose={() => setDialog(null)} onApply={(b) => { setBrand(b); toast.success('Đã điền vào form. Chưa lưu, xem lại rồi bấm Lưu.') }} />}
  </div>
}
function Kv({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-0.5 border-t py-2.5 first-of-type:border-t-0"><span className="block text-xs text-muted-foreground">{label}</span><span className="block break-words">{children}</span></div>
}
