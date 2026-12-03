// Giọng nhân vật: nhân vật trong video Flow chỉ nói bằng 15 giọng gốc. Giọng custom = giọng gốc + prompt cách nói (sếp nam,
// nhân viên nữ…), lưu ở server để bot đọc qua MCP aios flow_voice_presets. Nghe thử qua Google AI Studio (cùng bộ giọng),
// không tốn credit Flow. Giọng "Chọn" được điền sẵn khi tạo nhân vật mới (giọng gốc + cách nói vào ô Tính cách).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AudioLines, Check, ExternalLink, KeyRound, Loader2, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  FLOW_BASE_VOICES, FLOW_VOICE_STYLES,
  type FlowBaseVoice, type FlowVoicePitch, type FlowVoicePreset, type FlowVoiceStyle,
} from '@aios/shared'
import { cn } from 'cn'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { studioI18n } from '@/i18n/studio'
import { FLOW_KEYS, errText, flowApi, mediaUrl, useVoicePresets, voicePresetsApi } from '../flow-api'
import { Block, Field, PanelHead, Seg } from '../ui'

// ── Giọng được chọn cho nhân vật mới (mục Nhân vật đọc) ─────────────────────────────────────────────────────────────
export const VOICE_PREF_KEY = 'aios.flow.voice'
export interface VoicePref { voice: string; prompt?: string; label: string }
export const readVoicePref = (): VoicePref | null => {
  try {
    const raw = localStorage.getItem(VOICE_PREF_KEY)
    if (!raw) return null
    if (!raw.startsWith('{')) return { voice: raw, label: raw } // bản cũ chỉ lưu tên giọng
    return JSON.parse(raw) as VoicePref
  } catch { return null }
}
const writeVoicePref = (p: VoicePref) => { try { localStorage.setItem(VOICE_PREF_KEY, JSON.stringify(p)) } catch { /* bỏ qua */ } }

const PITCH_KEYS: Record<FlowVoicePitch, 'flow.voices.pitch.tram' | 'flow.voices.pitch.vua' | 'flow.voices.pitch.cao'> = {
  tram: 'flow.voices.pitch.tram', vua: 'flow.voices.pitch.vua', cao: 'flow.voices.pitch.cao',
}
const STYLE_KEYS: Record<FlowVoiceStyle, 'flow.voices.style.than-thien' | 'flow.voices.style.ro-rang' | 'flow.voices.style.manh-me' | 'flow.voices.style.nhe-nhang' | 'flow.voices.style.tre-trung' | 'flow.voices.style.chin-chan'> = {
  'than-thien': 'flow.voices.style.than-thien', 'ro-rang': 'flow.voices.style.ro-rang', 'manh-me': 'flow.voices.style.manh-me',
  'nhe-nhang': 'flow.voices.style.nhe-nhang', 'tre-trung': 'flow.voices.style.tre-trung', 'chin-chan': 'flow.voices.style.chin-chan',
}
const BASE_DESC_KEYS = {
  Achernar: 'flow.voices.base.Achernar', Achird: 'flow.voices.base.Achird', Algenib: 'flow.voices.base.Algenib', Algieba: 'flow.voices.base.Algieba',
  Alnilam: 'flow.voices.base.Alnilam', Aoede: 'flow.voices.base.Aoede', Autonoe: 'flow.voices.base.Autonoe', Callirrhoe: 'flow.voices.base.Callirrhoe',
  Charon: 'flow.voices.base.Charon', Despina: 'flow.voices.base.Despina', Enceladus: 'flow.voices.base.Enceladus', Erinome: 'flow.voices.base.Erinome',
  Fenrir: 'flow.voices.base.Fenrir', Gacrux: 'flow.voices.base.Gacrux', Iapetus: 'flow.voices.base.Iapetus',
} as const
const BASE = new Map(FLOW_BASE_VOICES.map((v) => [v.name, v]))
const baseDesc = (name: string, fallback: string, t: ReturnType<typeof studioI18n.useT>) => {
  const k = BASE_DESC_KEYS[name as keyof typeof BASE_DESC_KEYS]
  return k ? t(k) : fallback
}
const genderText = (v: FlowBaseVoice | undefined, t: ReturnType<typeof studioI18n.useT>) => (v?.gender === 'nu' ? t('flow.voices.female') : t('flow.voices.male'))

interface Take { output: string; engine?: string }
type Gender = 'all' | 'nam' | 'nu'
type Pitch = 'all' | FlowVoicePitch
type Style = 'all' | FlowVoiceStyle

function KeyBlock({ ready }: { ready: boolean | undefined }) {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const [key, setKey] = useState('')
  const [open, setOpen] = useState(false)
  const save = useMutation({
    mutationFn: () => flowApi.call('set_key', { key: key.trim() }),
    onSuccess: () => { setKey(''); setOpen(false); toast.success(t('flow.voices.keySaved')); void qc.invalidateQueries({ queryKey: FLOW_KEYS.voices }) },
    onError: (e) => toast.error(errText(e)),
  })
  if (ready && !open) {
    return (
      <div className="flex items-center gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm">
        <Check className="size-4 text-emerald-600" /> <span className="flex-1">{t('flow.voices.keyReadyBanner')}</span>
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>{t('flow.voices.changeKey')}</Button>
      </div>
    )
  }
  return (
    <Block title={t('flow.voices.keyTitle')} aside={ready === false ? <span className="text-xs text-muted-foreground">{t('flow.voices.noKeyYet')}</span> : null}>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (key.trim()) save.mutate() }}>
        <Input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} maxLength={200}
          placeholder={ready ? t('flow.voices.keyReplacePlaceholder') : t('flow.voices.keyPastePlaceholder')} aria-label={t('flow.voices.keyTitle')} className="min-w-0 flex-1" />
        <Button type="submit" disabled={!key.trim() || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />} {t('common.save')}</Button>
      </form>
      <p className="text-xs text-muted-foreground">
        {t('flow.voices.keyHintBefore')}{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">aistudio.google.com/apikey <ExternalLink className="size-3" /></a>.
        {' '}{t('flow.voices.keyHintAfter')}
      </p>
    </Block>
  )
}

/** Một dòng giọng: tên, mô tả, nút nghe và chọn (+ sửa/xoá cho giọng custom). */
function VoiceRow({ title, sub, note, selected, playing, canPlay, onPlay, onChoose, onEdit, onDelete }: {
  title: React.ReactNode; sub: string; note?: string; selected: boolean; playing: boolean; canPlay: boolean
  onPlay: () => void; onChoose: () => void; onEdit?: () => void; onDelete?: () => void
}) {
  const t = studioI18n.useT()
  return (
    <li className={cn('flex items-center gap-2 rounded-[10px] border p-2 pl-3', selected && 'border-primary bg-tint')}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{sub}</p>
        {note ? <p className="line-clamp-2 text-xs italic text-muted-foreground" title={note}>“{note}”</p> : null}
      </div>
      <Button type="button" size="icon" variant="outline" className="size-8 shrink-0" aria-label={t('flow.voices.preview')} disabled={!canPlay} onClick={onPlay}>
        {playing ? <Loader2 className="animate-spin" /> : <Play />}
      </Button>
      {onEdit ? <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label={t('flow.voices.edit')} onClick={onEdit}><Pencil /></Button> : null}
      {onDelete ? <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label={t('common.delete')} onClick={onDelete}><Trash2 /></Button> : null}
      <Button type="button" size="sm" variant={selected ? 'default' : 'ghost'} className="h-8 shrink-0" onClick={onChoose} aria-pressed={selected}>
        {selected ? <><Check /> {t('flow.voices.selected')}</> : t('flow.voices.select')}
      </Button>
    </li>
  )
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'voice'

function PresetDialog({ preset, groups, onClose, onSave, onListen, canPlay, playing }: {
  preset: FlowVoicePreset; groups: string[]; onClose: () => void; onSave: (p: FlowVoicePreset) => void
  onListen: (base: string, prompt: string) => void; canPlay: boolean; playing: boolean
}) {
  const t = studioI18n.useT()
  const [d, setD] = useState<FlowVoicePreset>(preset)
  const set = (p: Partial<FlowVoicePreset>) => setD({ ...d, ...p })
  const ok = d.name.trim() && d.prompt.trim() && BASE.has(d.base)
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{preset.name ? t('flow.voices.editDialogTitle', { name: preset.name }) : t('flow.voices.addDialogTitle')}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('flow.voices.voiceName')} htmlFor="vp-name"><Input id="vp-name" value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} placeholder={t('flow.voices.voiceNamePlaceholder')} /></Field>
            <Field label={t('flow.voices.group')} htmlFor="vp-group">
              <Input id="vp-group" list="vp-groups" value={d.group} onChange={(e) => set({ group: e.target.value })} maxLength={40} placeholder={t('flow.voices.groupPlaceholder')} />
              <datalist id="vp-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            </Field>
          </div>
          <Field label={t('flow.voices.baseVoice')} htmlFor="vp-base">
            <Select value={d.base} onValueChange={(v) => set({ base: v as FlowVoicePreset['base'] })}>
              <SelectTrigger id="vp-base" className="w-full"><SelectValue placeholder={t('flow.voices.chooseBasePlaceholder')} /></SelectTrigger>
              <SelectContent>
                {FLOW_BASE_VOICES.map((v) => <SelectItem key={v.name} value={v.name}>{v.name} · {genderText(v, t)} · {baseDesc(v.name, v.desc, t)}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('flow.voices.deliveryLabel')} htmlFor="vp-prompt" hint={t('flow.voices.deliveryHint', { len: d.prompt.length })}>
            <Textarea id="vp-prompt" rows={3} value={d.prompt} onChange={(e) => set({ prompt: e.target.value })} maxLength={200} placeholder={t('flow.voices.deliveryPlaceholder')} />
          </Field>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="outline" disabled={!canPlay || !ok || playing} onClick={() => onListen(d.base, d.prompt)}>
            {playing ? <Loader2 className="animate-spin" /> : <Play />} {t('flow.voices.preview')}
          </Button>
          <Button type="button" disabled={!ok} onClick={() => onSave({ ...d, name: d.name.trim(), prompt: d.prompt.trim(), group: d.group.trim() })}>{t('flow.voices.saveVoice')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function VoicesPanel() {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const voices = useQuery({ queryKey: FLOW_KEYS.voices, queryFn: () => flowApi.call<{ gemini_ready: boolean }>('voices'), retry: false })
  const presetsQ = useVoicePresets()
  const presets = presetsQ.data ?? []
  const ready = voices.data?.gemini_ready
  const [text, setText] = useState(() => studioI18n.t('flow.voices.sample'))
  useEffect(() => {
    const sample = studioI18n.messages['flow.voices.sample']
    setText((cur) => (cur === sample.en || cur === sample.vi ? t('flow.voices.sample') : cur))
  }, [t])
  const [gender, setGender] = useState<Gender>('all')
  const [pitch, setPitch] = useState<Pitch>('all')
  const [style, setStyle] = useState<Style>('all')
  const [pref, setPref] = useState<VoicePref | null>(readVoicePref)
  const [takes, setTakes] = useState<Record<string, Take>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<FlowVoicePreset | null>(null)
  const [removing, setRemoving] = useState<FlowVoicePreset | null>(null)
  const [resetting, setResetting] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)

  const keep = (v: FlowBaseVoice | undefined) => !!v && (gender === 'all' || v.gender === gender) && (pitch === 'all' || v.pitch === pitch) && (style === 'all' || v.styles.includes(style))
  const bases = FLOW_BASE_VOICES.filter(keep)
  const customs = presets.filter((p) => keep(BASE.get(p.base)))
  const groups = useMemo(() => [...new Set(presets.map((p) => p.group).filter(Boolean))], [presets])
  const otherLabel = t('flow.voices.groupOther')
  const grouped = useMemo(() => {
    const m = new Map<string, FlowVoicePreset[]>()
    for (const p of customs) m.set(p.group || otherLabel, [...(m.get(p.group || otherLabel) ?? []), p])
    return [...m]
  }, [customs, otherLabel])

  const save = useMutation({
    mutationFn: voicePresetsApi.save,
    onSuccess: (list) => qc.setQueryData(['flow', 'voice-presets'], list),
    onError: (e) => toast.error(errText(e)),
  })
  const reset = useMutation({
    mutationFn: voicePresetsApi.reset,
    onSuccess: (list) => { qc.setQueryData(['flow', 'voice-presets'], list); setResetting(false); toast.success(t('flow.voices.restoredToast')) },
    onError: (e) => toast.error(errText(e)),
  })

  const play = (src: string) => {
    const a = audio.current
    if (!a) return
    a.src = src
    void a.play().catch(() => {})
  }
  const listen = async (id: string, base: string, prompt?: string) => {
    const k = `${base}|${prompt ?? ''}|${text}`
    if (takes[k]) return play(mediaUrl(takes[k].output))
    setBusy(id)
    try {
      const tk = await flowApi.call<Take>('narrate', { project: '_nghe-thu-giong', engine: 'gemini', voice: base, text: text.trim(), ...(prompt ? { style: prompt } : {}) })
      if (tk.engine === 'kokoro') toast.warning(t('flow.voices.kokoroWarn'))
      setTakes((x) => ({ ...x, [k]: tk }))
      play(mediaUrl(tk.output))
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setBusy(null)
    }
  }
  const choose = (p: VoicePref) => { writeVoicePref(p); setPref(p); toast.success(t('flow.voices.chooseToast', { label: p.label })) }
  const upsert = (p: FlowVoicePreset) => {
    const exists = presets.some((x) => x.id === p.id)
    const id = exists ? p.id : (() => { let s = slug(p.name); while (presets.some((x) => x.id === s)) s = `${slug(p.name)}-${Math.random().toString(36).slice(2, 5)}`; return s })()
    save.mutate(exists ? presets.map((x) => (x.id === p.id ? p : x)) : [...presets, { ...p, id }], {
      onSuccess: () => { setEditing(null); toast.success(exists ? t('flow.voices.savedToast') : t('flow.voices.addedToast')) },
    })
  }
  const canPlay = !!ready && !!text.trim() && busy === null
  const empty = (s: string) => <p className="rounded-[10px] border border-dashed p-4 text-center text-xs text-muted-foreground">{s}</p>

  return (
    <div className="space-y-4">
      <PanelHead icon={<AudioLines />} title={t('flow.voices.title')} tag={t('flow.cast.free')} tagTone="free"
        desc={t('flow.voices.desc')} />
      <KeyBlock ready={ready} />

      <Block>
        <Field label={t('flow.voices.previewSentence')} htmlFor="vp-sample" hint={ready === false ? t('flow.voices.saveKeyHint') : undefined}>
          <Textarea id="vp-sample" rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} />
        </Field>
        <div className="flex flex-wrap gap-x-5 gap-y-3">
          <Seg label={t('flow.voices.filterGender')} value={gender} onChange={setGender} options={[{ value: 'all', label: t('flow.voices.genderAll') }, { value: 'nam', label: t('flow.voices.male') }, { value: 'nu', label: t('flow.voices.female') }]} />
          <Seg label={t('flow.voices.filterPitch')} value={pitch} onChange={setPitch} options={[{ value: 'all', label: t('flow.voices.genderAll') }, ...(['tram', 'vua', 'cao'] as const).map((p) => ({ value: p, label: t(PITCH_KEYS[p]) }))]} />
          <Seg label={t('flow.voices.filterStyle')} value={style} onChange={setStyle} options={[{ value: 'all', label: t('flow.voices.genderAll') }, ...FLOW_VOICE_STYLES.map((s) => ({ value: s, label: t(STYLE_KEYS[s]) }))]} />
        </div>
      </Block>

      <Block title={t('flow.voices.baseSection', { count: bases.length })}>
        {bases.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {bases.map((v) => (
              <VoiceRow key={v.name} title={<>{v.name} <span className="font-normal text-muted-foreground">· {genderText(v, t)}</span></>}
                sub={`${baseDesc(v.name, v.desc, t)} · ${v.styles.map((s) => t(STYLE_KEYS[s])).join(', ')}`}
                selected={!pref?.prompt && pref?.voice === v.name} playing={busy === v.name} canPlay={canPlay}
                onPlay={() => void listen(v.name, v.name)} onChoose={() => choose({ voice: v.name, label: v.name })} />
            ))}
          </ul>
        ) : empty(t('flow.voices.noBaseMatch'))}
      </Block>

      <Block title={t('flow.voices.customSection', { count: customs.length })} aside={
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setResetting(true)}><RotateCcw /> {t('flow.voices.restoreDefaults')}</Button>
          <Button size="sm" variant="outline" onClick={() => setEditing({ id: '', name: '', group: groups[0] ?? '', base: gender === 'nu' ? 'Aoede' : 'Charon', prompt: '' })}><Plus /> {t('flow.voices.addVoice')}</Button>
        </div>
      }>
        {presetsQ.isError ? <p className="text-sm text-destructive">{errText(presetsQ.error)}</p> : null}
        {presetsQ.data && !customs.length ? empty(presets.length ? t('flow.voices.noCustomMatch') : t('flow.voices.noCustomYet')) : null}
        {grouped.map(([g, list]) => (
          <div key={g} className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{g}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {list.map((p) => (
                <VoiceRow key={p.id} title={p.name} sub={`${p.base} · ${genderText(BASE.get(p.base), t)}`} note={p.prompt}
                  selected={pref?.label === p.name && pref?.voice === p.base && !!pref?.prompt} playing={busy === p.id} canPlay={canPlay}
                  onPlay={() => void listen(p.id, p.base, p.prompt)} onChoose={() => choose({ voice: p.base, prompt: p.prompt, label: p.name })}
                  onEdit={() => setEditing(p)} onDelete={() => setRemoving(p)} />
              ))}
            </ul>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">{t('flow.voices.footerNote')}</p>
      </Block>
      <audio ref={audio} className="hidden" />

      {editing ? <PresetDialog key={editing.id || 'new'} preset={editing} groups={groups} onClose={() => setEditing(null)} onSave={upsert}
        onListen={(b, pr) => void listen('dialog', b, pr)} canPlay={canPlay} playing={busy === 'dialog'} /> : null}

      <AlertDialog open={!!removing} onOpenChange={(o) => { if (!o) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('flow.voices.deleteTitle', { name: removing?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('flow.voices.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing) save.mutate(presets.filter((x) => x.id !== removing.id), { onSuccess: () => toast.success(t('flow.voices.deletedToast')) }); setRemoving(null) }}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={resetting} onOpenChange={setResetting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('flow.voices.resetTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('flow.voices.resetDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); reset.mutate() }} disabled={reset.isPending}>{t('flow.voices.restore')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
