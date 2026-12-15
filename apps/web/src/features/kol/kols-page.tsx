// /kol: module KOL AI — quản lý danh sách nhân vật KOL AI, bộ ảnh nhận diện, giọng nói, dự án Flow và tăng trưởng.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AtSign, Camera, Check, Clapperboard, Copy, Film, Images, Loader2, Mic, MoreHorizontal, Pencil, Plus, Sparkles, Trash2, TrendingUp, User, UserRound, Users } from 'lucide-react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { refHandle, type CastCharacter } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { kolI18n } from '@/i18n/kol'
import { studioI18n } from '@/i18n/studio'
import { errText } from '@/features/studio/flow/flow-api'
import { castImageUrl, useCastLive, useDeleteCast, useDrawPortrait, useSyncCastFlow } from '@/features/studio/cast/cast-api'
import { CastDialog } from '@/features/studio/cast/cast-dialog'
import { PackDialog } from '@/features/studio/cast/pack-dialog'
import { copyMention } from '@/features/studio/cast/copy-mention'

export function KolsPage() {
  const tk = kolI18n.useT()
  const t = studioI18n.useT()
  const list = useCastLive()
  const [packId, setPackId] = useState<string | null>(null)
  const [editing, setEditing] = useState<CastCharacter | 'new' | null>(null)
  const [deleting, setDeleting] = useState<CastCharacter | null>(null)
  const del = useDeleteCast()
  const characters = list.data ?? []

  return (
    <Page>
      <PageTitle
        title={tk('kol.page.title')}
        description={tk('kol.page.desc')}
        actions={<Button onClick={() => setEditing('new')}><Plus />{tk('kol.new')}</Button>}
      />
      {list.isError ? <p className="text-sm text-destructive">{t('cast.loadFailed')} {errText(list.error)}</p> : null}
      {list.isLoading ? <p className="text-sm text-muted-foreground">{t('common.loading')}</p> : null}
      {list.data && characters.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed bg-card px-6 py-14 text-center">
          <div className="flex size-11 items-center justify-center rounded-[12px] bg-tint text-tint-foreground"><Users className="size-5" /></div>
          <h3 className="text-base font-semibold">{tk('kol.emptyTitle')}</h3>
          <p className="max-w-lg text-sm text-muted-foreground">{tk('kol.emptyDesc')}</p>
          <Button onClick={() => setEditing('new')}><Plus />{tk('kol.new')}</Button>
        </div>
      ) : null}
      {characters.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3">
          {characters.map((c) => <KolCard key={c.id} c={c} onEdit={() => setEditing(c)} onDelete={() => setDeleting(c)} onPack={() => setPackId(c.id)} />)}
        </div>
      ) : null}

      <PackDialog character={characters.find((c) => c.id === packId) ?? null} onClose={() => setPackId(null)} />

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
    </Page>
  )
}

function KolCard({ c, onEdit, onDelete, onPack }: { c: CastCharacter; onEdit: () => void; onDelete: () => void; onPack: () => void }) {
  const t = studioI18n.useT()
  const tk = kolI18n.useT()
  const navigate = useNavigate()
  const draw = useDrawPortrait()
  const syncFlow = useSyncCastFlow()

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

  const onSyncFlow = () => {
    syncFlow.mutate({ id: c.id, registerCharacter: true }, {
      onSuccess: (updated) => toast.success(t('cast.flowSynced', { name: updated.name })),
      onError: (e) => toast.error(errText(e)),
    })
  }

  const generating = c.images.some((i) => i.status === 'generating')
  const approvedRoles = new Set(c.images.filter((i) => i.status === 'approved').map((i) => i.role)).size
  const busy = draw.isPending || syncFlow.isPending

  return (
    <article className="group flex flex-col overflow-hidden rounded-[14px] border bg-card shadow-xs transition-shadow hover:shadow-md">
      <button type="button" onClick={onPack} title={t('pack.openHint')} className="relative block aspect-[4/5] w-full overflow-hidden bg-muted text-left">
        {c.hasImage
          ? <img src={castImageUrl(c)} alt={c.name} loading="lazy" className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]" />
          : <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground"><User className="size-10" /><span className="text-xs">{t('cast.noImage')}</span></div>}
        <span className={cn('absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium shadow-xs backdrop-blur',
          c.packComplete ? 'bg-ok/90 text-ok-foreground' : 'bg-card/85 text-foreground')}>
          {generating ? <Loader2 className="size-3 animate-spin" /> : c.packComplete ? <Check className="size-3" /> : <Images className="size-3" />}
          {c.packComplete ? t('pack.completeShort') : t('pack.countShort', { n: approvedRoles })}
        </span>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-3 pb-2.5 pt-10 text-white">
          <h3 className="truncate text-[15px] font-semibold leading-tight">{c.name}</h3>
          {c.role ? <p className="truncate text-xs text-white/80">{c.role}</p> : null}
        </div>
        {busy ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/70 text-sm text-foreground backdrop-blur-[1px]">
            <Loader2 className="size-5 animate-spin" />{draw.isPending ? t('cast.drawing') : t('cast.flowSyncing')}
          </div>
        ) : null}
      </button>
      <div className="flex flex-col gap-2 p-2.5">
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Mic className="size-3.5 shrink-0" /><span className="truncate">{voiceLine}</span>
          {c.flowProjectUrl ? (
            <a href={c.flowProjectUrl} target="_blank" rel="noreferrer" title={`${c.flowProjectTitle || t('cast.flowProjectOpen')}${c.flowCharacterName ? ` · asset:${c.flowCharacterName}` : ''}`}
              className="ml-auto inline-flex shrink-0 items-center gap-0.5 font-medium text-primary hover:underline">
              <Film className="size-3.5" />Flow
            </a>
          ) : null}
        </div>
        <div className="flex gap-1">
          <Button size="sm" className="flex-1" onClick={() => navigate(`/kol/${c.id}`)}><UserRound />{tk('kol.open')}</Button>
          <Button size="icon-sm" variant="outline" title="Studio" aria-label="Studio" onClick={() => navigate(`/kol/${c.id}?tab=studio`)}><Camera /></Button>
          <Button size="icon-sm" variant="outline" title={t('pack.open')} aria-label={t('pack.open')} onClick={onPack}><Images /></Button>
          <Button size="icon-sm" variant="outline" title={t('cast.edit')} aria-label={t('cast.edit')} onClick={onEdit}><Pencil /></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="outline" aria-label={t('cast.more')} title={t('cast.more')}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem onSelect={onSyncFlow} disabled={syncFlow.isPending}>
                <Film />{c.flowProjectId ? t('cast.flowResync') : t('cast.flowCreate')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={drawPortrait} disabled={draw.isPending}>
                <Sparkles />{c.hasImage ? t('cast.redraw') : t('cast.draw')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void copyMention(`@${refHandle(c.name)}`, t)}><AtSign />{t('refs.copyMention', { m: `@${refHandle(c.name)}` })}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void copy()}><Copy />{t('cast.copy')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate(`/kol/${c.id}?tab=videos`)}><Clapperboard />{t('cast.videos')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate(`/kol/${c.id}?tab=growth`)}><TrendingUp />{t('cast.growth')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 />{t('cast.delete')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </article>
  )
}
