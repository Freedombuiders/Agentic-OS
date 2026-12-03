// Nhân vật: danh sách nhân vật trong dự án Flow đang mở, tạo từ mô tả hoặc ảnh, sửa ngoại hình.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Pencil, Plus, RefreshCw, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { studioI18n } from '@/i18n/studio'
import { FLOW_KEYS, errText, flowApi, mediaUrl, useFlowOutputs } from '../flow-api'
import { ActionBar, Block, Field, MediaSlot, More, PanelHead, Seg } from '../ui'
import { readVoicePref } from './voices-panel'

interface Voices { gemini: { name: string; description: string }[] }
const NO_VOICE = '__none'

function useCast() {
  const chars = useQuery({ queryKey: FLOW_KEYS.characters, queryFn: () => flowApi.call<{ name: string; use_as: string }[]>('characters'), retry: false })
  const outs = useFlowOutputs()
  const cast = outs.data?.projects.find((p) => p.name === '_cast')
  const portrait = (name: string) => {
    const stem = name.toLowerCase().replace(/[^\w.-]+/g, '_').slice(0, 8)
    return cast?.files.find((f) => f.name.toLowerCase().startsWith(stem))?.path
  }
  return { chars, portrait }
}

function EditDialog({ name, onClose }: { name: string | null; onClose: () => void }) {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const [change, setChange] = useState('')
  const [look, setLook] = useState('')
  const edit = useMutation({
    mutationFn: () => flowApi.call('character_edit', { name, change: change.trim() || undefined, look: look.trim() || undefined }),
    onSuccess: () => {
      toast.success(t('flow.cast.updatedToast'))
      setChange(''); setLook(''); onClose()
      void qc.invalidateQueries({ queryKey: FLOW_KEYS.characters }); void qc.invalidateQueries({ queryKey: FLOW_KEYS.outputs })
    },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Dialog open={!!name} onOpenChange={(o) => { if (!o && !edit.isPending) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('flow.cast.editTitle', { name: name ?? '' })}</DialogTitle>
          <DialogDescription>{t('flow.cast.editDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="cast-edit-change">{t('flow.cast.editChangeLabel')}</Label>
            <Textarea id="cast-edit-change" value={change} onChange={(e) => setChange(e.target.value)} maxLength={600} rows={3} placeholder={t('flow.cast.editChangePlaceholder')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cast-edit-look">{t('flow.cast.editLookLabel')}</Label>
            <Textarea id="cast-edit-look" value={look} onChange={(e) => setLook(e.target.value)} maxLength={1500} rows={3} placeholder={t('flow.cast.editLookPlaceholder')} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={edit.isPending} onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={edit.isPending} onClick={() => edit.mutate()}>{edit.isPending ? <><Loader2 className="animate-spin" /> {t('flow.cast.redrawing')}</> : t('flow.cast.saveChanges')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function CastPanel() {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const { chars, portrait } = useCast()
  const voices = useQuery({ queryKey: FLOW_KEYS.voices, queryFn: () => flowApi.call<Voices>('voices'), retry: false })
  const [editing, setEditing] = useState<string | null>(null)
  const [from, setFrom] = useState<'describe' | 'image'>('describe')
  const [name, setName] = useState('')
  const [describe, setDescribe] = useState('')
  const [image, setImage] = useState('')
  const [look, setLook] = useState('')
  const [personality, setPersonality] = useState(() => readVoicePref()?.prompt ?? '')
  const [voice, setVoice] = useState(() => readVoicePref()?.voice ?? NO_VOICE)
  const byImage = from === 'image'

  const create = useMutation({
    mutationFn: () => flowApi.call<{ name: string; portrait?: string }>('character', {
      name: name.trim(),
      describe: byImage ? undefined : describe.trim() || undefined,
      image: byImage ? image || undefined : undefined,
      look: byImage ? look.trim() || undefined : undefined,
      personality: personality.trim() || undefined,
      voice: voice === NO_VOICE ? undefined : voice,
    }),
    onSuccess: (r) => {
      toast.success(t('flow.cast.createdToast', { name: r.name }))
      setName(''); setDescribe(''); setImage(''); setLook(''); setPersonality('')
      void qc.invalidateQueries({ queryKey: FLOW_KEYS.characters }); void qc.invalidateQueries({ queryKey: FLOW_KEYS.outputs })
    },
    onError: (e) => toast.error(errText(e)),
  })
  const submit = () => {
    if (!name.trim()) return toast.error(t('flow.cast.needName'))
    if (byImage ? !image : !describe.trim()) return toast.error(byImage ? t('flow.cast.needImage') : t('flow.cast.needDescribe'))
    create.mutate()
  }

  const list = chars.data ?? []
  return (
    <div className="space-y-4">
      <PanelHead icon={<Users />} title={t('flow.cast.title')} tag={t('flow.cast.free')} tagTone="free"
        desc={t('flow.cast.desc')}
        right={<Button type="button" size="icon" variant="ghost" aria-label={t('flow.cast.reloadAria')} onClick={() => void chars.refetch()} disabled={chars.isFetching}><RefreshCw className={chars.isFetching ? 'animate-spin' : ''} /></Button>} />

      <Block title={t('flow.cast.existing')}>
        {chars.isLoading ? <p className="text-sm text-muted-foreground">{t('common.loading')}</p> : null}
        {chars.isError ? <p className="text-sm text-destructive">{errText(chars.error)}</p> : null}
        {chars.data && !list.length ? <p className="text-sm text-muted-foreground">{t('flow.cast.empty')}</p> : null}
        {list.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {list.map((c) => {
              const p = portrait(c.name)
              return (
                <li key={c.name} className="min-w-0 space-y-1.5">
                  {p ? <img src={mediaUrl(p)} alt={c.name} loading="lazy" className="aspect-square w-full rounded-lg border object-cover" />
                    : <div className="aspect-square w-full rounded-lg border bg-muted" aria-hidden />}
                  <div className="flex items-center gap-1">
                    <p className="min-w-0 flex-1 truncate text-sm font-medium" title={c.use_as}>{c.name}</p>
                    <Button size="icon" variant="ghost" className="size-7" aria-label={t('flow.cast.editAria', { name: c.name })} onClick={() => setEditing(c.name)}><Pencil /></Button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : null}
      </Block>

      <Block title={t('flow.cast.createTitle')}
        aside={<Seg value={from} onChange={setFrom} options={[{ value: 'describe', label: t('flow.cast.fromDescribe') }, { value: 'image', label: t('flow.cast.fromImage') }]} />}>
        {byImage ? (
          <div className="flex flex-wrap items-start gap-3">
            <MediaSlot label={t('flow.cast.imageSlot')} size="lg" allowAsset value={image} onChange={setImage} />
            <Textarea rows={3} value={look} onChange={(e) => setLook(e.target.value)} maxLength={1200} aria-label={t('flow.cast.lookAria')}
              placeholder={t('flow.cast.lookPlaceholder')} className="min-w-0 flex-1 basis-48" />
          </div>
        ) : (
          <Textarea rows={3} value={describe} onChange={(e) => setDescribe(e.target.value)} maxLength={1200} aria-label={t('flow.cast.describeAria')}
            placeholder={t('flow.cast.describePlaceholder')} />
        )}
        <Field label={t('flow.cast.nameLabel')} htmlFor="cast-name">
          <Input id="cast-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t('flow.cast.namePlaceholder')} />
        </Field>
        <More>
          <Field label={t('flow.cast.personalityLabel')} htmlFor="cast-personality">
            <Input id="cast-personality" value={personality} onChange={(e) => setPersonality(e.target.value)} maxLength={500} placeholder={t('flow.cast.personalityPlaceholder')} />
          </Field>
          <Field label={t('flow.cast.voiceLabel')} htmlFor="cast-voice">
            <Select value={voice} onValueChange={setVoice}>
              <SelectTrigger id="cast-voice" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_VOICE}>{t('common.none')}</SelectItem>
                {(voices.data?.gemini ?? []).map((v) => <SelectItem key={v.name} value={v.name}>{v.name} ({v.description})</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </More>
      </Block>

      <ActionBar big={t('flow.cast.zeroCredit')} sub={create.isPending ? t('flow.cast.drawingSub') : t('flow.cast.freeSub')}>
        <Button type="button" onClick={submit} disabled={create.isPending}>
          {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />} {t('flow.cast.createBtn')}
        </Button>
      </ActionBar>

      <EditDialog key={editing ?? ''} name={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
