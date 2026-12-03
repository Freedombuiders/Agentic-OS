import { useEffect, useState } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { KANE_DOWN_DRIVERS, KANE_FORMAT_STATUSES, KANE_HYPOTHESIS_STATUSES, KANE_MEDIA, KANE_TIERS, KANE_TIER_LABELS, KANE_UP_DRIVERS, type KaneBeat, type KaneFormat, type KaneFormatStatus, type KaneGsbRow, type KaneHypothesis, type KaneMedia, type KaneTier } from '@aios/shared'
import { useKaneLabels } from './labels-en'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { kaneI18n } from '@/i18n/kane'
import { cn } from '@/lib/utils'
import { kaneApi, useKaneMutation } from './kane-api'

type UpKey = (typeof KANE_UP_DRIVERS)[number]
const numOrNull = (s: string) => (s.trim() === '' ? null : Math.max(0, Math.round(Number(s.replace(/\D/g, '')) || 0)))
export const MARK = ['○', '◐', '●'] as const
const MARK_KEYS = ['common.mark.no', 'common.mark.partly', 'common.mark.yes'] as const

function Field({ label, children, id }: { label: string; children: React.ReactNode; id?: string }) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}</div>
}
function Pick<T extends string>({ id, value, onChange, items }: { id?: string; value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
    </Select>
  )
}

// ── Format ────────────────────────────────────────────────────────────────
export function FormatDialog({ open, onOpenChange, format, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; format: KaneFormat | null; onSaved?: (f: KaneFormat) => void }) {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const [name, setName] = useState('')
  const [status, setStatus] = useState<KaneFormatStatus>('watching')
  const [media, setMedia] = useState<KaneMedia>('short')
  const [skill, setSkill] = useState('')
  const [sources, setSources] = useState('')
  const [drivers, setDrivers] = useState<UpKey[]>([])
  const [beats, setBeats] = useState<KaneBeat[]>([])
  const [repeat, setRepeat] = useState('0')
  const [base, setBase] = useState('')
  const [gold, setGold] = useState('')
  const [bronze, setBronze] = useState('')
  const [notes, setNotes] = useState('')
  useEffect(() => {
    if (!open) return
    setName(format?.name ?? ''); setStatus(format?.status ?? 'watching'); setMedia(format?.media ?? 'short'); setSkill(format?.skill ?? '')
    setSources((format?.sources ?? []).join(', ')); setDrivers(format?.coreDrivers ?? []); setBeats(format?.beats ?? [])
    setRepeat(String(format?.repeatCount ?? 0)); setBase(format?.baselineViews?.toString() ?? ''); setGold(format?.goldThreshold?.toString() ?? '')
    setBronze(format?.bronzeThreshold?.toString() ?? ''); setNotes(format?.notes ?? '')
  }, [open, format])
  const save = useKaneMutation(
    (body: Record<string, unknown>) => (format ? kaneApi.patchFormat(format.id, body) : kaneApi.createFormat(body as never)),
    { ok: (f) => { onOpenChange(false); onSaved?.(f) } },
  )
  const submit = () => save.mutate({
    name: name.trim(), status, media, skill: skill.trim(), repeatCount: Number(repeat) || 0,
    sources: sources.split(',').map((s) => s.trim()).filter(Boolean), coreDrivers: drivers,
    beats: beats.filter((b) => b.label.trim()), baselineViews: numOrNull(base), goldThreshold: numOrNull(gold), bronzeThreshold: numOrNull(bronze), notes,
  })
  const setBeat = (i: number, p: Partial<KaneBeat>) => setBeats((b) => b.map((x, k) => (k === i ? { ...x, ...p } : x)))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) submit() }} className="space-y-4">
          <DialogHeader><DialogTitle>{format ? t('formatDlg.editTitle') : t('formatDlg.newTitle')}</DialogTitle></DialogHeader>
          <Field label={t('formatDlg.name')} id="kf-name"><Input id="kf-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('formatDlg.namePlaceholder')} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('formatDlg.status')} id="kf-status"><Pick id="kf-status" value={status} onChange={setStatus} items={KANE_FORMAT_STATUSES.map((s) => [s, labels.formatStatus[s]])} /></Field>
            <Field label={t('formatDlg.media')} id="kf-media"><Pick id="kf-media" value={media} onChange={setMedia} items={KANE_MEDIA.map((s) => [s, labels.media[s]])} /></Field>
          </div>
          <Field label={t('formatDlg.skill')} id="kf-skill"><Input id="kf-skill" value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="mkt-kane-reels-…" /></Field>
          <Field label={t('formatDlg.sources')} id="kf-src"><Input id="kf-src" value={sources} onChange={(e) => setSources(e.target.value)} /></Field>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">{t('formatDlg.coreDrivers')}</legend>
            <div className="flex flex-wrap gap-1.5">
              {KANE_UP_DRIVERS.map((d) => {
                const on = drivers.includes(d)
                return <button key={d} type="button" aria-pressed={on} onClick={() => setDrivers((x) => (on ? x.filter((k) => k !== d) : [...x, d]))} className={cn('rounded-full border px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring', on ? 'border-tint-border bg-tint text-tint-foreground' : 'text-muted-foreground hover:bg-accent')}>{labels.up[d]}</button>
              })}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label={t('formatDlg.repeatCount')} id="kf-rep"><Input id="kf-rep" inputMode="numeric" value={repeat} onChange={(e) => setRepeat(e.target.value)} /></Field>
            <Field label={t('formatDlg.baseline')} id="kf-base"><Input id="kf-base" inputMode="numeric" value={base} onChange={(e) => setBase(e.target.value)} placeholder={t('formatDlg.baselinePlaceholder')} /></Field>
            <Field label={t('formatDlg.goldThreshold')} id="kf-gold"><Input id="kf-gold" inputMode="numeric" value={gold} onChange={(e) => setGold(e.target.value)} placeholder={t('formatDlg.goldPlaceholder')} /></Field>
            <Field label={t('formatDlg.bronzeThreshold')} id="kf-bronze"><Input id="kf-bronze" inputMode="numeric" value={bronze} onChange={(e) => setBronze(e.target.value)} placeholder={t('formatDlg.bronzePlaceholder')} /></Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('formatDlg.beats')}</legend>
            {beats.map((b, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label={t('formatDlg.beatTimeAria', { n: i + 1 })} className="w-20" placeholder="0–3s" value={b.at} onChange={(e) => setBeat(i, { at: e.target.value })} />
                <Input aria-label={t('formatDlg.beatNameAria', { n: i + 1 })} placeholder={t('formatDlg.beatNamePlaceholder')} value={b.label} onChange={(e) => setBeat(i, { label: e.target.value })} />
                <Input aria-label={t('formatDlg.beatNoteAria', { n: i + 1 })} placeholder={t('formatDlg.beatNotePlaceholder')} value={b.note} onChange={(e) => setBeat(i, { note: e.target.value })} />
                <Button type="button" size="icon" variant="ghost" aria-label={t('formatDlg.beatRemoveAria', { n: i + 1 })} onClick={() => setBeats((x) => x.filter((_, k) => k !== i))}><Trash2 /></Button>
              </div>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => setBeats((x) => [...x, { at: '', label: '', note: '' }])}><Plus /> {t('formatDlg.addBeat')}</Button>
          </fieldset>
          <Field label={t('formatDlg.notes')} id="kf-notes"><Textarea id="kf-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={!name.trim() || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null} {t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ── Dòng GSB ──────────────────────────────────────────────────────────────
function MarkCycle({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const t = kaneI18n.useT()
  return (
    <button type="button" onClick={() => onChange((value + 1) % 3)} aria-label={t('common.markAria', { label, state: t(MARK_KEYS[value] ?? 'common.mark.no') })} className="flex w-full items-center justify-between rounded-[10px] border bg-inner px-2.5 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
      <span>{label}</span><span aria-hidden className="text-base">{MARK[value]}</span>
    </button>
  )
}

export function GsbDialog({ open, onOpenChange, formatId, row }: { open: boolean; onOpenChange: (o: boolean) => void; formatId: string; row: KaneGsbRow | null }) {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [views, setViews] = useState('')
  const [tier, setTier] = useState<KaneTier>('silver')
  const [eov, setEov] = useState('')
  const [tactics, setTactics] = useState('')
  const [up, setUp] = useState<number[]>([0, 0, 0, 0, 0])
  const [down, setDown] = useState<number[]>([0, 0, 0, 0])
  useEffect(() => {
    if (!open) return
    setTitle(row?.title ?? ''); setUrl(row?.url ?? ''); setViews(row?.views?.toString() ?? ''); setTier(row?.tier ?? 'silver'); setEov(row?.eov ?? '')
    setTactics(row?.tactics ?? ''); setUp(row?.up ?? [0, 0, 0, 0, 0]); setDown(row?.down ?? [0, 0, 0, 0])
  }, [open, row])
  const save = useKaneMutation(
    () => {
      const body = { title: title.trim(), url: url.trim(), views: numOrNull(views), tier, eov: eov.trim(), tactics: tactics.trim(), up, down }
      return row ? kaneApi.patchGsb(row.id, body) : kaneApi.addGsb(formatId, { videoId: null, ...body })
    },
    { ok: () => onOpenChange(false) },
  )
  const set = (arr: number[], i: number, v: number) => arr.map((x, k) => (k === i ? v : x))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) save.mutate(undefined) }} className="space-y-4">
          <DialogHeader><DialogTitle>{row ? t('gsbDlg.editTitle') : t('gsbDlg.addTitle')}</DialogTitle></DialogHeader>
          <Field label={t('gsbDlg.videoTitle')} id="g-title"><Input id="g-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('gsbDlg.link')} id="g-url"><Input id="g-url" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
            <Field label={t('gsbDlg.views')} id="g-views"><Input id="g-views" inputMode="numeric" value={views} onChange={(e) => setViews(e.target.value)} /></Field>
            <Field label={t('gsbDlg.rank')} id="g-tier"><Pick id="g-tier" value={tier} onChange={setTier} items={KANE_TIERS.map((ti) => [ti, KANE_TIER_LABELS[ti]])} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('gsbDlg.eov')} id="g-eov"><Input id="g-eov" value={eov} onChange={(e) => setEov(e.target.value)} /></Field>
            <Field label={t('gsbDlg.tactics')} id="g-tac"><Input id="g-tac" value={tactics} onChange={(e) => setTactics(e.target.value)} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="space-y-1.5"><legend className="text-sm font-medium">{t('gsbDlg.liftDrivers')}</legend>
              {KANE_UP_DRIVERS.map((d, i) => <MarkCycle key={d} label={labels.up[d]} value={up[i] ?? 0} onChange={(v) => setUp((a) => set(a, i, v))} />)}
            </fieldset>
            <fieldset className="space-y-1.5"><legend className="text-sm font-medium">{t('gsbDlg.dragDrivers')}</legend>
              {KANE_DOWN_DRIVERS.map((d, i) => <MarkCycle key={d} label={labels.down[d]} value={down[i] ?? 0} onChange={(v) => setDown((a) => set(a, i, v))} />)}
            </fieldset>
          </div>
          <p className="text-xs text-muted-foreground">{t('gsbDlg.legend')}</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={!title.trim() || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null} {t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ── Giả thuyết ────────────────────────────────────────────────────────────
export function HypothesisDialog({ open, onOpenChange, formatId, hyp }: { open: boolean; onOpenChange: (o: boolean) => void; formatId: string; hyp: KaneHypothesis | null }) {
  const t = kaneI18n.useT()
  const labels = useKaneLabels()
  const [text, setText] = useState('')
  const [evidence, setEvidence] = useState('')
  const [status, setStatus] = useState<KaneHypothesis['status']>('gia-thuyet')
  useEffect(() => { if (open) { setText(hyp?.text ?? ''); setEvidence(hyp?.evidence ?? ''); setStatus(hyp?.status ?? 'gia-thuyet') } }, [open, hyp])
  const save = useKaneMutation(
    () => (hyp ? kaneApi.patchHypothesis(hyp.id, { text: text.trim(), evidence: evidence.trim(), status }) : kaneApi.addHypothesis(formatId, { text: text.trim(), evidence: evidence.trim(), status })),
    { ok: () => onOpenChange(false) },
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) save.mutate(undefined) }} className="space-y-4">
          <DialogHeader><DialogTitle>{hyp ? t('hypDlg.editTitle', { code: hyp.code }) : t('hypDlg.addTitle')}</DialogTitle></DialogHeader>
          <Field label={t('hypDlg.hypothesis')} id="h-text"><Textarea id="h-text" autoFocus rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <Field label={t('hypDlg.evidence')} id="h-ev"><Textarea id="h-ev" rows={2} value={evidence} onChange={(e) => setEvidence(e.target.value)} /></Field>
          <Field label={t('hypDlg.status')} id="h-st"><Pick id="h-st" value={status} onChange={setStatus} items={KANE_HYPOTHESIS_STATUSES.map((s) => [s, labels.hypothesis[s]])} /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={!text.trim() || save.isPending}>{t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
