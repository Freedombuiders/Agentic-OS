// Tab Characters: lưới nhân vật + tạo/sửa/xoá + Codex vẽ chân dung + "Chép cho prompt". Không tạo nhân vật trên Google Flow.
import { useState } from 'react'
import { Copy, Loader2, Pencil, Plus, Sparkles, Trash2, User, Users } from 'lucide-react'
import { toast } from 'sonner'
import type { CastCharacter } from '@aios/shared'
import { Button } from '@/components/ui/button'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { studioI18n } from '@/i18n/studio'
import { errText } from '../flow/flow-api'
import { PanelHead } from '../flow/ui'
import { castImageUrl, useCast, useDeleteCast, useDrawPortrait } from './cast-api'
import { CastDialog } from './cast-dialog'

export function CastTab() {
  const t = studioI18n.useT()
  const list = useCast()
  const [editing, setEditing] = useState<CastCharacter | 'new' | null>(null)
  const [deleting, setDeleting] = useState<CastCharacter | null>(null)
  const del = useDeleteCast()
  const characters = list.data ?? []

  return (
    <div className="space-y-4">
      <PanelHead icon={<Users />} title={t('tab.characters')} desc={t('page.descCharacters')}
        right={<Button onClick={() => setEditing('new')}><Plus />{t('cast.new')}</Button>} />
      {list.isError ? <p className="text-sm text-destructive">{t('cast.loadFailed')} {errText(list.error)}</p> : null}
      {list.isLoading ? <p className="text-sm text-muted-foreground">{t('common.loading')}</p> : null}
      {list.data && characters.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed bg-card px-6 py-14 text-center">
          <div className="flex size-11 items-center justify-center rounded-[12px] bg-tint text-tint-foreground"><Users className="size-5" /></div>
          <h3 className="text-base font-semibold">{t('cast.emptyTitle')}</h3>
          <p className="max-w-lg text-sm text-muted-foreground">{t('cast.emptyDesc')}</p>
          <Button onClick={() => setEditing('new')}><Plus />{t('cast.new')}</Button>
        </div>
      ) : null}
      {characters.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {characters.map((c) => <CastCard key={c.id} c={c} onEdit={() => setEditing(c)} onDelete={() => setDeleting(c)} />)}
        </div>
      ) : null}

      <CastDialog open={editing !== null} character={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />

      <AlertDialog open={deleting !== null} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('cast.deleteTitle', { name: deleting?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('cast.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => {
              if (!deleting) return
              del.mutate(deleting.id, { onSuccess: () => toast.success(t('cast.deleted')), onError: (e) => toast.error(errText(e)) })
            }}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function CastCard({ c, onEdit, onDelete }: { c: CastCharacter; onEdit: () => void; onDelete: () => void }) {
  const t = studioI18n.useT()
  const draw = useDrawPortrait()

  const voiceLine = c.voiceBase ? (c.voiceStyle ? t('cast.customVoice', { base: c.voiceBase }) : c.voiceBase) : c.voiceStyle ? t('cast.customVoice', { base: '—' }) : t('cast.noVoice')

  const copy = async () => {
    const text = [c.look.trim(), c.voiceStyle.trim() ? `VOICE: ${c.voiceStyle.trim()}` : ''].filter(Boolean).join('\n')
    if (!text) { toast.error(t('cast.copyEmpty')); return }
    try { await navigator.clipboard.writeText(text); toast.success(t('cast.copied')) } catch { toast.error(t('cast.copyFailed')) }
  }

  const drawPortrait = () => {
    if (!c.look.trim()) { toast.error(t('cast.drawNeedsLook')); return }
    draw.mutate({ id: c.id }, {
      onSuccess: () => toast.success(t('cast.drawn', { name: c.name })),
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-[14px] border bg-card shadow-xs">
      <div className="relative aspect-[3/4] bg-muted">
        {c.hasImage
          ? <img src={castImageUrl(c)} alt={c.name} loading="lazy" className="size-full object-cover" />
          : <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground"><User className="size-10" /><span className="text-xs">{t('cast.noImage')}</span></div>}
        {draw.isPending ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/70 text-sm text-foreground backdrop-blur-[1px]">
            <Loader2 className="size-5 animate-spin" />{t('cast.drawing')}
          </div>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{c.name}</h3>
          {c.role ? <p className="truncate text-xs text-muted-foreground">{c.role}</p> : null}
          <p className="mt-1 truncate text-xs text-muted-foreground">{voiceLine}</p>
        </div>
        <Button size="sm" variant={c.hasImage ? 'outline' : 'default'} onClick={drawPortrait} disabled={draw.isPending} className="mt-auto" title={t('cast.drawHint')}>
          {draw.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {draw.isPending ? t('cast.drawing') : c.hasImage ? t('cast.redraw') : t('cast.draw')}
        </Button>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" className="flex-1" onClick={onEdit}><Pencil />{t('cast.edit')}</Button>
          <Button size="icon-sm" variant="outline" title={t('cast.copy')} aria-label={t('cast.copy')} onClick={() => void copy()}><Copy /></Button>
          <Button size="icon-sm" variant="outline" title={t('cast.delete')} aria-label={t('cast.delete')} onClick={onDelete}><Trash2 /></Button>
        </div>
      </div>
    </article>
  )
}
