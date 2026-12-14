// Bộ ảnh nhân vật: mỗi vai (góc nhìn) một ô. Sinh bằng ChatGPT hoặc Nano Banana 3 từ ảnh chuẩn đã duyệt, máy chấm điểm giống,
// chủ duyệt. Chỉ ảnh đã duyệt được bot dùng làm tham chiếu (docs/KE-HOACH-NHAN-VAT-DONG-NHAT.md).
import { useRef, useState } from 'react'
import { Check, ImagePlus, Loader2, Sparkles, Trash2, Undo2, X } from 'lucide-react'
import { toast } from 'sonner'
import { CAST_IMAGE_ROLES, CAST_REQUIRED_ROLES, type CastCharacter, type CastImage, type CastImageEngine, type CastImageRole } from '@aios/shared'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { studioI18n } from '@/i18n/studio'
import { Field, Seg } from '../flow/ui'
import { errText } from '../flow/flow-api'
import {
  packImageUrl, useCastSettings, useDeletePackImage, useGeneratePack, useSaveCastSettings, useSetPackStatus, useUploadPackImage,
} from './cast-api'

const MAX_IMAGE = 15 * 1024 * 1024

export function PackDialog({ character, onClose }: { character: CastCharacter | null; onClose: () => void }) {
  const t = studioI18n.useT()
  const settings = useCastSettings()
  const saveSettings = useSaveCastSettings()
  const gen = useGeneratePack()
  const [outfit, setOutfit] = useState('')
  const c = character
  const engine: CastImageEngine = settings.data?.engine ?? 'chatgpt'
  const approvedFront = !!c?.images.some((i) => i.role === 'front' && i.status === 'approved' && i.path)
  const busy = !!c?.images.some((i) => i.status === 'generating')
  const missing = c ? CAST_REQUIRED_ROLES.filter((r) => r !== 'front' && !c.images.some((i) => i.role === r && i.status === 'approved')) : []

  const generate = (roles: CastImageRole[]) => {
    if (!c) return
    gen.mutate({ id: c.id, roles, engine, outfit: roles.includes('outfit') ? outfit.trim() : undefined }, {
      onSuccess: () => toast.success(t('pack.queued', { n: roles.length })),
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <Dialog open={!!c} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{t('pack.title', { name: c?.name ?? '' })}</DialogTitle>
          <DialogDescription>{t('pack.desc')}</DialogDescription>
        </DialogHeader>
        {c ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3 rounded-[12px] border bg-muted/40 p-3">
              <Seg label={t('pack.engine')} value={engine}
                options={[{ value: 'chatgpt', label: 'ChatGPT' }, { value: 'nano-banana-3', label: 'Nano Banana 3' }]}
                onChange={(v) => saveSettings.mutate({ engine: v }, { onError: (e) => toast.error(errText(e)) })}
                hint={engine === 'chatgpt' ? t('pack.engineChatgpt') : t('pack.engineNb3')} />
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', c.packComplete ? 'bg-ok text-ok-foreground' : 'bg-warn text-warn-foreground')}>
                  {c.packComplete ? t('pack.complete') : t('pack.missing', { n: missing.length + (approvedFront ? 0 : 1) })}
                </span>
                <Button onClick={() => generate(missing)} disabled={!approvedFront || !missing.length || busy || gen.isPending}
                  title={approvedFront ? undefined : t('pack.needFront')}>
                  {busy || gen.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}{t('pack.fillMissing')}
                </Button>
              </div>
            </div>
            {!approvedFront ? <p className="text-sm text-muted-foreground">{t('pack.frontFirst')}</p> : null}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
              {CAST_IMAGE_ROLES.map((role) => (
                <RoleSlot key={role} c={c} role={role} canGenerate={(role === 'front' ? !!c.look.trim() || approvedFront : approvedFront) && !busy}
                  outfit={outfit} setOutfit={setOutfit} onGenerate={() => generate([role])} />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t('pack.threshold', { n: settings.data?.threshold ?? 7 })}</p>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function RoleSlot({ c, role, canGenerate, outfit, setOutfit, onGenerate }: {
  c: CastCharacter; role: CastImageRole; canGenerate: boolean; outfit: string; setOutfit: (v: string) => void; onGenerate: () => void
}) {
  const t = studioI18n.useT()
  const upload = useUploadPackImage()
  const pick = useRef<HTMLInputElement>(null)
  const imgs = c.images.filter((i) => i.role === role && i.status !== 'rejected')
  const [showOld, setShowOld] = useState(false)
  const old = c.images.filter((i) => i.role === role && i.status === 'rejected')
  const required = CAST_REQUIRED_ROLES.includes(role)

  const take = (f: File | undefined) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_IMAGE) { toast.error(t('cast.f.imageBad')); return }
    if (role === 'outfit' && !outfit.trim()) { toast.error(t('pack.outfitNeeded')); return }
    upload.mutate({ id: c.id, role, file: f, outfit: role === 'outfit' ? outfit.trim() : undefined }, { onError: (e) => toast.error(errText(e)) })
  }

  return (
    <section className="flex flex-col gap-2 rounded-[12px] border bg-card p-2.5">
      <div className="flex items-center gap-1.5">
        <h4 className="text-sm font-semibold">{t(`pack.role.${role}`)}</h4>
        {required ? <span className="text-[11px] text-muted-foreground">{t('pack.required')}</span> : null}
        <div className="ml-auto flex gap-1">
          <Button size="icon-sm" variant="ghost" title={t('pack.upload')} aria-label={t('pack.upload')} onClick={() => pick.current?.click()} disabled={upload.isPending}>
            {upload.isPending ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          </Button>
          <Button size="icon-sm" variant="ghost" title={t('pack.generate')} aria-label={t('pack.generate')} onClick={onGenerate}
            disabled={!canGenerate || (role === 'outfit' && !outfit.trim())}><Sparkles /></Button>
        </div>
        <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {role === 'outfit' ? <Field label={t('pack.outfitLabel')}><Input value={outfit} maxLength={200} placeholder="navy business suit, white shirt" onChange={(e) => setOutfit(e.target.value)} /></Field> : null}
      {imgs.length === 0 ? (
        <button type="button" onClick={() => pick.current?.click()}
          className="flex aspect-[3/4] items-center justify-center rounded-[10px] border border-dashed bg-muted text-xs text-muted-foreground hover:border-primary">
          {t('pack.empty')}
        </button>
      ) : imgs.map((img) => <PackImage key={img.id} c={c} img={img} />)}
      {old.length ? (
        <button type="button" className="text-left text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={() => setShowOld((v) => !v)}>
          {showOld ? t('pack.hideOld') : t('pack.showOld', { n: old.length })}
        </button>
      ) : null}
      {showOld ? old.map((img) => <PackImage key={img.id} c={c} img={img} />) : null}
    </section>
  )
}

function PackImage({ c, img }: { c: CastCharacter; img: CastImage }) {
  const t = studioI18n.useT()
  const setStatus = useSetPackStatus()
  const del = useDeletePackImage()
  const act = (status: 'approved' | 'rejected' | 'draft') =>
    setStatus.mutate({ id: c.id, imageId: img.id, status }, { onError: (e) => toast.error(errText(e)) })
  const tone = img.status === 'approved' ? 'border-ok' : img.status === 'failed' ? 'border-destructive' : img.status === 'rejected' ? 'opacity-60' : ''

  return (
    <div className={cn('overflow-hidden rounded-[10px] border', tone)}>
      <div className="relative aspect-[3/4] bg-muted">
        {img.path ? <img src={packImageUrl(c, img)} alt="" loading="lazy" className="size-full object-cover" /> : null}
        {img.status === 'generating' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-background/70 text-xs"><Loader2 className="size-4 animate-spin" />{t('pack.generating')}</div>
        ) : null}
        <span className={cn('absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
          img.status === 'approved' ? 'bg-ok text-ok-foreground' : img.status === 'failed' ? 'bg-destructive text-white' : 'bg-card/90 text-foreground')}>
          {t(`pack.status.${img.status}`)}
        </span>
        {img.score !== null ? (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-card/90 px-1.5 py-0.5 text-[10px] font-semibold" title={t('pack.scoreHint')}>{img.score.toFixed(1)}/10</span>
        ) : null}
      </div>
      <div className="space-y-1.5 p-1.5">
        {img.outfit ? <p className="truncate text-[11px] text-muted-foreground">{img.outfit}</p> : null}
        {img.note ? <p className="line-clamp-3 text-[11px] text-muted-foreground" title={img.note}>{img.note}</p> : null}
        <p className="text-[10px] text-muted-foreground">{t(`pack.source.${img.source}`)}</p>
        {img.status !== 'generating' ? (
          <div className="flex gap-1">
            {img.status !== 'approved' && img.path ? <Button size="sm" className="h-7 flex-1 px-2 text-xs" onClick={() => act('approved')} disabled={setStatus.isPending}><Check />{t('pack.approve')}</Button> : null}
            {img.status === 'approved' || img.status === 'draft' ? (
              <Button size="sm" variant="outline" className="h-7 flex-1 px-2 text-xs" onClick={() => act('rejected')} disabled={setStatus.isPending}><X />{t('pack.reject')}</Button>
            ) : null}
            {img.status === 'rejected' ? <Button size="icon-sm" variant="outline" title={t('pack.restore')} aria-label={t('pack.restore')} onClick={() => act('draft')}><Undo2 /></Button> : null}
            <Button size="icon-sm" variant="outline" title={t('common.delete')} aria-label={t('common.delete')} disabled={del.isPending}
              onClick={() => del.mutate({ id: c.id, imageId: img.id }, { onError: (e) => toast.error(errText(e)) })}><Trash2 /></Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
