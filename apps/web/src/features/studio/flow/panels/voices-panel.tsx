// Giọng nhân vật: nhân vật trong video Flow chỉ nói bằng 15 giọng gốc. Giọng custom = giọng gốc + prompt cách nói (sếp nam,
// nhân viên nữ…), lưu ở server để bot đọc qua MCP aios flow_voice_presets. Nghe thử qua Google AI Studio (cùng bộ giọng),
// không tốn credit Flow. Giọng "Chọn" được điền sẵn khi tạo nhân vật mới (giọng gốc + cách nói vào ô Tính cách).
import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AudioLines, Check, ExternalLink, KeyRound, Loader2, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  FLOW_BASE_VOICES, FLOW_VOICE_PITCH_LABELS, FLOW_VOICE_STYLE_LABELS, FLOW_VOICE_STYLES,
  type FlowBaseVoice, type FlowVoicePitch, type FlowVoicePreset, type FlowVoiceStyle,
} from '@aios/shared'
import { cn } from 'cn'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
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

const SAMPLE = 'Xin chào, mình là trợ lý của bạn. Hôm nay mình sẽ chỉ bạn cách làm video nhanh hơn gấp mười lần.'
const BASE = new Map(FLOW_BASE_VOICES.map((v) => [v.name, v]))
const genderText = (v?: FlowBaseVoice) => (v?.gender === 'nu' ? 'Nữ' : 'Nam')

interface Take { output: string; engine?: string }
type Gender = 'all' | 'nam' | 'nu'
type Pitch = 'all' | FlowVoicePitch
type Style = 'all' | FlowVoiceStyle

function KeyBlock({ ready }: { ready: boolean | undefined }) {
  const qc = useQueryClient()
  const [key, setKey] = useState('')
  const [open, setOpen] = useState(false)
  const save = useMutation({
    mutationFn: () => flowApi.call('set_key', { key: key.trim() }),
    onSuccess: () => { setKey(''); setOpen(false); toast.success('Google đã nhận khoá, đã lưu trên máy này.'); void qc.invalidateQueries({ queryKey: FLOW_KEYS.voices }) },
    onError: (e) => toast.error(errText(e)),
  })
  if (ready && !open) {
    return (
      <div className="flex items-center gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm">
        <Check className="size-4 text-emerald-600" /> <span className="flex-1">Đã có khoá Google AI Studio, nghe thử được.</span>
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Đổi khoá</Button>
      </div>
    )
  }
  return (
    <Block title="Khoá Google AI Studio" aside={ready === false ? <span className="text-xs text-muted-foreground">Chưa có khoá</span> : null}>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (key.trim()) save.mutate() }}>
        <Input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} maxLength={200}
          placeholder={ready ? 'Dán khoá mới để thay' : 'Dán khoá vào đây'} aria-label="Khoá Google AI Studio" className="min-w-0 flex-1" />
        <Button type="submit" disabled={!key.trim() || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />} Lưu</Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Lấy khoá miễn phí ở{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">aistudio.google.com/apikey <ExternalLink className="size-3" /></a>.
        {' '}Google kiểm tra khoá rồi chỉ lưu trên máy này, không hiện lại. Chỉ dùng để nghe thử, không tốn credit Flow.
      </p>
    </Block>
  )
}

/** Một dòng giọng: tên, mô tả, nút nghe và chọn (+ sửa/xoá cho giọng custom). */
function VoiceRow({ title, sub, note, selected, playing, canPlay, onPlay, onChoose, onEdit, onDelete }: {
  title: React.ReactNode; sub: string; note?: string; selected: boolean; playing: boolean; canPlay: boolean
  onPlay: () => void; onChoose: () => void; onEdit?: () => void; onDelete?: () => void
}) {
  return (
    <li className={cn('flex items-center gap-2 rounded-lg border p-2 pl-3', selected && 'border-primary bg-primary/5')}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{sub}</p>
        {note ? <p className="line-clamp-2 text-xs italic text-muted-foreground" title={note}>“{note}”</p> : null}
      </div>
      <Button type="button" size="icon" variant="outline" className="size-8 shrink-0" aria-label="Nghe thử" disabled={!canPlay} onClick={onPlay}>
        {playing ? <Loader2 className="animate-spin" /> : <Play />}
      </Button>
      {onEdit ? <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Sửa" onClick={onEdit}><Pencil /></Button> : null}
      {onDelete ? <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Xoá" onClick={onDelete}><Trash2 /></Button> : null}
      <Button type="button" size="sm" variant={selected ? 'default' : 'ghost'} className="h-8 shrink-0" onClick={onChoose} aria-pressed={selected}>
        {selected ? <><Check /> Đã chọn</> : 'Chọn'}
      </Button>
    </li>
  )
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'giong'

function PresetDialog({ preset, groups, onClose, onSave, onListen, canPlay, playing }: {
  preset: FlowVoicePreset; groups: string[]; onClose: () => void; onSave: (p: FlowVoicePreset) => void
  onListen: (base: string, prompt: string) => void; canPlay: boolean; playing: boolean
}) {
  const [d, setD] = useState<FlowVoicePreset>(preset)
  const set = (p: Partial<FlowVoicePreset>) => setD({ ...d, ...p })
  const ok = d.name.trim() && d.prompt.trim() && BASE.has(d.base)
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{preset.name ? `Sửa giọng "${preset.name}"` : 'Thêm giọng custom'}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tên giọng" htmlFor="vp-name"><Input id="vp-name" value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} placeholder="Sếp nam" /></Field>
            <Field label="Nhóm" htmlFor="vp-group">
              <Input id="vp-group" list="vp-groups" value={d.group} onChange={(e) => set({ group: e.target.value })} maxLength={40} placeholder="Công ty" />
              <datalist id="vp-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            </Field>
          </div>
          <Field label="Giọng gốc của Flow" htmlFor="vp-base">
            <Select value={d.base} onValueChange={(v) => set({ base: v as FlowVoicePreset['base'] })}>
              <SelectTrigger id="vp-base" className="w-full"><SelectValue placeholder="Chọn giọng gốc" /></SelectTrigger>
              <SelectContent>
                {FLOW_BASE_VOICES.map((v) => <SelectItem key={v.name} value={v.name}>{v.name} · {genderText(v)} · {v.desc}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Cách nói (prompt)" htmlFor="vp-prompt" hint={`${d.prompt.length}/200 · Ngắn gọn vài cụm từ: tuổi, vai, cảm xúc, tốc độ. Ghi chú dài làm giọng đọc lan man.`}>
            <Textarea id="vp-prompt" rows={3} value={d.prompt} onChange={(e) => set({ prompt: e.target.value })} maxLength={200} placeholder="Sếp nam điềm tĩnh, chắc chắn, nói chậm và rõ" />
          </Field>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="outline" disabled={!canPlay || !ok || playing} onClick={() => onListen(d.base, d.prompt)}>
            {playing ? <Loader2 className="animate-spin" /> : <Play />} Nghe thử
          </Button>
          <Button type="button" disabled={!ok} onClick={() => onSave({ ...d, name: d.name.trim(), prompt: d.prompt.trim(), group: d.group.trim() })}>Lưu giọng</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function VoicesPanel() {
  const qc = useQueryClient()
  const voices = useQuery({ queryKey: FLOW_KEYS.voices, queryFn: () => flowApi.call<{ gemini_ready: boolean }>('voices'), retry: false })
  const presetsQ = useVoicePresets()
  const presets = presetsQ.data ?? []
  const ready = voices.data?.gemini_ready
  const [text, setText] = useState(SAMPLE)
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
  const grouped = useMemo(() => {
    const m = new Map<string, FlowVoicePreset[]>()
    for (const p of customs) m.set(p.group || 'Khác', [...(m.get(p.group || 'Khác') ?? []), p])
    return [...m]
  }, [customs])

  const save = useMutation({
    mutationFn: voicePresetsApi.save,
    onSuccess: (list) => qc.setQueryData(['flow', 'voice-presets'], list),
    onError: (e) => toast.error(errText(e)),
  })
  const reset = useMutation({
    mutationFn: voicePresetsApi.reset,
    onSuccess: (list) => { qc.setQueryData(['flow', 'voice-presets'], list); setResetting(false); toast.success('Đã khôi phục bộ giọng mẫu.') },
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
      const t = await flowApi.call<Take>('narrate', { project: '_nghe-thu-giong', engine: 'gemini', voice: base, text: text.trim(), ...(prompt ? { style: prompt } : {}) })
      if (t.engine === 'kokoro') toast.warning('Google đã hết hạn mức hôm nay, bản này là giọng khác (Kokoro), không phải giọng Flow.')
      setTakes((x) => ({ ...x, [k]: t }))
      play(mediaUrl(t.output))
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setBusy(null)
    }
  }
  const choose = (p: VoicePref) => { writeVoicePref(p); setPref(p); toast.success(`Nhân vật mới sẽ dùng giọng "${p.label}".`) }
  const upsert = (p: FlowVoicePreset) => {
    const exists = presets.some((x) => x.id === p.id)
    const id = exists ? p.id : (() => { let s = slug(p.name); while (presets.some((x) => x.id === s)) s = `${slug(p.name)}-${Math.random().toString(36).slice(2, 5)}`; return s })()
    save.mutate(exists ? presets.map((x) => (x.id === p.id ? p : x)) : [...presets, { ...p, id }], {
      onSuccess: () => { setEditing(null); toast.success(exists ? 'Đã lưu giọng.' : 'Đã thêm giọng.') },
    })
  }
  const canPlay = !!ready && !!text.trim() && busy === null
  const empty = (s: string) => <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">{s}</p>

  return (
    <div className="space-y-4">
      <PanelHead icon={<AudioLines />} title="Giọng nhân vật" tag="Miễn phí" tagTone="free"
        desc="Nhân vật trong video Flow chỉ nói bằng 15 giọng gốc. Giọng custom = giọng gốc + cách nói, bot cũng dùng được." />
      <KeyBlock ready={ready} />

      <Block>
        <Field label="Câu nghe thử" htmlFor="vp-sample" hint={ready === false ? 'Lưu khoá ở trên để nghe thử.' : undefined}>
          <Textarea id="vp-sample" rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} />
        </Field>
        <div className="flex flex-wrap gap-x-5 gap-y-3">
          <Seg label="Giới tính" value={gender} onChange={setGender} options={[{ value: 'all', label: 'Tất cả' }, { value: 'nam', label: 'Nam' }, { value: 'nu', label: 'Nữ' }]} />
          <Seg label="Độ trầm" value={pitch} onChange={setPitch} options={[{ value: 'all', label: 'Tất cả' }, ...(['tram', 'vua', 'cao'] as const).map((p) => ({ value: p, label: FLOW_VOICE_PITCH_LABELS[p] }))]} />
          <Seg label="Kiểu giọng" value={style} onChange={setStyle} options={[{ value: 'all', label: 'Tất cả' }, ...FLOW_VOICE_STYLES.map((s) => ({ value: s, label: FLOW_VOICE_STYLE_LABELS[s] }))]} />
        </div>
      </Block>

      <Block title={`Giọng gốc của Flow (${bases.length})`}>
        {bases.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {bases.map((v) => (
              <VoiceRow key={v.name} title={<>{v.name} <span className="font-normal text-muted-foreground">· {genderText(v)}</span></>}
                sub={`${v.desc} · ${v.styles.map((s) => FLOW_VOICE_STYLE_LABELS[s]).join(', ')}`}
                selected={!pref?.prompt && pref?.voice === v.name} playing={busy === v.name} canPlay={canPlay}
                onPlay={() => void listen(v.name, v.name)} onChoose={() => choose({ voice: v.name, label: v.name })} />
            ))}
          </ul>
        ) : empty('Không có giọng gốc nào khớp bộ lọc.')}
      </Block>

      <Block title={`Giọng custom (${customs.length})`} aside={
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setResetting(true)}><RotateCcw /> Khôi phục mẫu</Button>
          <Button size="sm" variant="outline" onClick={() => setEditing({ id: '', name: '', group: groups[0] ?? '', base: gender === 'nu' ? 'Aoede' : 'Charon', prompt: '' })}><Plus /> Thêm giọng</Button>
        </div>
      }>
        {presetsQ.isError ? <p className="text-sm text-destructive">{errText(presetsQ.error)}</p> : null}
        {presetsQ.data && !customs.length ? empty(presets.length ? 'Không có giọng custom nào khớp bộ lọc.' : 'Chưa có giọng custom. Bấm Thêm giọng hoặc Khôi phục mẫu.') : null}
        {grouped.map(([g, list]) => (
          <div key={g} className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{g}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {list.map((p) => (
                <VoiceRow key={p.id} title={p.name} sub={`${p.base} · ${genderText(BASE.get(p.base))}`} note={p.prompt}
                  selected={pref?.label === p.name && pref?.voice === p.base && !!pref?.prompt} playing={busy === p.id} canPlay={canPlay}
                  onPlay={() => void listen(p.id, p.base, p.prompt)} onChoose={() => choose({ voice: p.base, prompt: p.prompt, label: p.name })}
                  onEdit={() => setEditing(p)} onDelete={() => setRemoving(p)} />
              ))}
            </ul>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">Chọn một giọng thì nó được điền sẵn khi tạo nhân vật mới (giọng gốc + cách nói vào ô Tính cách). Bot GenBot đọc danh sách này qua công cụ flow_voice_presets.</p>
      </Block>
      <audio ref={audio} className="hidden" />

      {editing ? <PresetDialog key={editing.id || 'new'} preset={editing} groups={groups} onClose={() => setEditing(null)} onSave={upsert}
        onListen={(b, pr) => void listen('dialog', b, pr)} canPlay={canPlay} playing={busy === 'dialog'} /> : null}

      <AlertDialog open={!!removing} onOpenChange={(o) => { if (!o) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá giọng "{removing?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>Nhân vật đã tạo không bị ảnh hưởng. Bộ giọng mẫu lấy lại được bằng Khôi phục mẫu.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Thôi</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing) save.mutate(presets.filter((x) => x.id !== removing.id), { onSuccess: () => toast.success('Đã xoá giọng.') }); setRemoving(null) }}>Xoá</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={resetting} onOpenChange={setResetting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Khôi phục bộ giọng mẫu?</AlertDialogTitle>
            <AlertDialogDescription>Danh sách giọng custom sẽ trở về 15 giọng mẫu; các giọng bạn tự thêm hoặc đã sửa sẽ mất.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Thôi</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); reset.mutate() }} disabled={reset.isPending}>Khôi phục</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
