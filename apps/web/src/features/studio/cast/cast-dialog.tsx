// Form tạo/sửa nhân vật (dùng chung): ảnh tham chiếu, ngoại hình, giọng.
import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { FLOW_BASE_VOICES, type CastCharacter, type CastInput } from '@aios/shared'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { studioI18n } from '@/i18n/studio'
import { Field } from '../flow/ui'
import { errText } from '../flow/flow-api'
import { castImageUrl, useSaveCast } from './cast-api'

const EMPTY: CastInput = {
  name: '', role: '', look: '', personality: '', voiceBase: '', voiceStyle: '', voiceSample: '', notes: '',
  flowProjectId: '', flowProjectUrl: '', flowProjectTitle: '', flowCharacterName: '',
}
const NO_VOICE = '__none'
const MAX_IMAGE = 15 * 1024 * 1024

export function CastDialog({ open, character, onClose }: { open: boolean; character: CastCharacter | null; onClose: () => void }) {
  const t = studioI18n.useT()
  const save = useSaveCast()
  const [form, setForm] = useState<CastInput>(EMPTY)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const pick = useRef<HTMLInputElement>(null)

  // Mở lại thì nạp lại dữ liệu của nhân vật đang sửa (hoặc form trống).
  useEffect(() => {
    if (!open) return
    setForm(character ? {
      name: character.name, role: character.role, look: character.look, personality: character.personality,
      voiceBase: character.voiceBase, voiceStyle: character.voiceStyle, voiceSample: character.voiceSample, notes: character.notes,
      flowProjectId: character.flowProjectId, flowProjectUrl: character.flowProjectUrl, flowProjectTitle: character.flowProjectTitle, flowCharacterName: character.flowCharacterName,
    } : EMPTY)
    setFile(null)
    setPreview(character?.hasImage ? castImageUrl(character) : null)
  }, [open, character])

  // Giải phóng URL tạm của ảnh vừa chọn.
  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview) }, [preview])

  const set = <K extends keyof CastInput>(k: K, v: CastInput[K]) => setForm((f) => ({ ...f, [k]: v }))

  const take = (f: File | undefined) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_IMAGE) { toast.error(t('cast.f.imageBad')); return }
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  const submit = () => {
    if (!form.name.trim()) { toast.error(t('cast.f.nameRequired')); return }
    save.mutate({ id: character?.id, input: form, image: file }, {
      onSuccess: () => { toast.success(t('cast.saved')); onClose() },
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !save.isPending) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{character ? t('cast.dialogEdit') : t('cast.dialogNew')}</DialogTitle>
          <DialogDescription>{t('cast.dialogDesc')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <Field label={t('cast.f.image')} hint={t('cast.f.imageHint')}>
            <button type="button" onClick={() => pick.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]) }}
              className={cn('relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-[12px] border border-dashed bg-muted text-muted-foreground transition-colors hover:border-primary',
                drag && 'border-primary bg-tint')}>
              {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <ImagePlus className="size-8" />}
              {preview ? <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-xs text-white">{t('cast.f.imageReplace')}</span> : null}
            </button>
            <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
          </Field>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('cast.f.name')} htmlFor="cast-name">
                <Input id="cast-name" value={form.name} maxLength={60} onChange={(e) => set('name', e.target.value)} />
              </Field>
              <Field label={t('cast.f.role')} htmlFor="cast-role">
                <Input id="cast-role" value={form.role} maxLength={80} placeholder={t('cast.f.rolePh')} onChange={(e) => set('role', e.target.value)} />
              </Field>
            </div>
            <Field label={t('cast.f.look')} htmlFor="cast-look" hint={t('cast.f.lookHint')}>
              <Textarea id="cast-look" rows={4} value={form.look} maxLength={1500} onChange={(e) => set('look', e.target.value)} />
            </Field>
            <Field label={t('cast.f.personality')} htmlFor="cast-pers">
              <Textarea id="cast-pers" rows={2} value={form.personality} maxLength={500} onChange={(e) => set('personality', e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="space-y-3">
          <Field label={t('cast.f.voiceBase')}>
            <Select value={form.voiceBase || NO_VOICE} onValueChange={(v) => set('voiceBase', v === NO_VOICE ? '' : v)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_VOICE}>{t('cast.noVoice')}</SelectItem>
                {FLOW_BASE_VOICES.map((v) => (
                  <SelectItem key={v.name} value={v.name}>{v.name} · {v.gender === 'nu' ? '♀' : '♂'} · {v.desc}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t('cast.f.voiceStyle')} htmlFor="cast-vs" hint={t('cast.f.voiceStyleHint')}>
            <Textarea id="cast-vs" rows={3} value={form.voiceStyle} maxLength={600} onChange={(e) => set('voiceStyle', e.target.value)} />
          </Field>
          <Field label={t('cast.f.voiceSample')} htmlFor="cast-sample" hint={`${form.voiceSample.length}/120`}>
            <Input id="cast-sample" value={form.voiceSample} maxLength={120} onChange={(e) => set('voiceSample', e.target.value)} />
          </Field>
          <Field label={t('cast.f.notes')} htmlFor="cast-notes">
            <Textarea id="cast-notes" rows={2} value={form.notes} maxLength={1000} onChange={(e) => set('notes', e.target.value)} />
          </Field>
          <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
            <Field label={t('cast.f.flowProjectTitle')} htmlFor="cast-fp-title">
              <Input id="cast-fp-title" value={form.flowProjectTitle} maxLength={120} placeholder="Cast · Chloe" onChange={(e) => set('flowProjectTitle', e.target.value)} />
            </Field>
            <Field label={t('cast.f.flowCharacterName')} htmlFor="cast-fp-char">
              <Input id="cast-fp-char" value={form.flowCharacterName} maxLength={80} placeholder="Chloe" onChange={(e) => set('flowCharacterName', e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t('cast.f.flowProjectUrl')} htmlFor="cast-fp-url" hint={t('cast.f.flowProjectHint')}>
                <Input id="cast-fp-url" value={form.flowProjectUrl} maxLength={400} placeholder="https://flow.google.com/project/..." onChange={(e) => {
                  const url = e.target.value
                  const m = /\/project\/([a-zA-Z0-9_-]+)/.exec(url)
                  setForm((f) => ({ ...f, flowProjectUrl: url, ...(m ? { flowProjectId: m[1]! } : {}) }))
                }} />
              </Field>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>{t('common.cancel')}</Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="animate-spin" /> : null}{t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
