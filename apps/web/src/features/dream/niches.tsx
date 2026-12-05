import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Layers, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamChannelFull, Niche, NicheInput, NicheSummary } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { dreamI18n } from '@/i18n/dream'
import { api } from '@/lib/api'
import { useLocale } from '@/lib/i18n'
import { errMsg as msg } from './analysis-common'
import { studioApi } from './dream-api'
import { useDreamNav } from './dream-nav'
import { useScope } from '@/components/scope-bar'
import { useMarketingWorkspace } from '@/features/marketing/workspace/workspace-api'

// Ngách nghiên cứu dùng chung cho nhiều brand (docs/NICHES.md).
const j = (b: unknown) => JSON.stringify(b)
export const nichesApi = {
  list: () => api<{ niches: NicheSummary[] }>('/niches').then((r) => r.niches),
  create: (input: NicheInput) => api<{ niche: Niche }>('/niches', { method: 'POST', body: j(input) }).then((r) => r.niche),
  update: (id: string, patch: Partial<NicheInput>) => api<{ niche: Niche }>(`/niches/${encodeURIComponent(id)}`, { method: 'PATCH', body: j(patch) }).then((r) => r.niche),
  remove: (id: string) => api<{ ok: true }>(`/niches/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
export const useNiches = () => useQuery({ queryKey: ['niches'], queryFn: nichesApi.list, staleTime: 30_000 })

/**
 * Ngách đang xem ở màn Nghiên cứu: chọn tay (?niche=) thắng; không chọn mà thanh "Đang xem" có brand
 * thì lấy mọi ngách brand đó theo dõi; còn lại là mọi ngách.
 */
export function useResearchNiches(): { nicheId?: string; nicheIds?: string[]; brandName: string | null } {
  const nav = useDreamNav()
  const scope = useScope()
  const ws = useMarketingWorkspace()
  if (nav.niche) return { nicheId: nav.niche, brandName: null }
  const b = scope.brandId ? ws.data?.workspace.catalog.brands.find((x) => x.id === scope.brandId) : undefined
  if (b?.nicheIds.length) return { nicheIds: b.nicheIds, brandName: b.name }
  return { brandName: null }
}

/** Ô ngách của một kênh có nằm trong phạm vi đang xem không. */
export function inResearchScope(nicheId: string | null, r: { nicheId?: string; nicheIds?: string[] }): boolean {
  if (r.nicheId === 'none') return !nicheId
  if (r.nicheId) return nicheId === r.nicheId
  if (r.nicheIds) return !!nicheId && r.nicheIds.includes(nicheId)
  return true
}

/** Giá trị bộ chọn: '' = mọi ngách, 'none' = chưa xếp ngách, còn lại là mã ngách. */
export function NicheSelect({ value, onChange, className = 'w-48', allLabel }: { value: string; onChange: (v: string) => void; className?: string; allLabel?: string }) {
  const t = dreamI18n.useT()
  const niches = useNiches()
  return (
    <Select value={value || '__all'} onValueChange={(v) => onChange(v === '__all' ? '' : v)}>
      <SelectTrigger className={className} aria-label={t('niche.filterAria')}><Layers className="size-4 text-muted-foreground" aria-hidden /><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="__all">{allLabel ?? t('niche.all')}</SelectItem>
        {(niches.data ?? []).map((n) => <SelectItem key={n.id} value={n.id}>{n.name}</SelectItem>)}
        <SelectItem value="none">{t('niche.none')}</SelectItem>
      </SelectContent>
    </Select>
  )
}

/** Thanh ngách đầu trang Nghiên cứu: chọn ngách đang xem + mở quản lý ngách. */
export function NicheBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = dreamI18n.useT()
  const [open, setOpen] = useState(false)
  const scope = useResearchNiches()
  return (
    <div className="flex items-center gap-2">
      <NicheSelect value={value} onChange={onChange} className="w-56" allLabel={scope.brandName ? t('niche.ofBrand', { name: scope.brandName }) : undefined} />
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>{t('niche.manage')}</Button>
      <NicheManager open={open} onOpenChange={setOpen} />
    </div>
  )
}

const EMPTY: NicheInput = { name: '', description: '', owner: '', spacingDays: 7 }

function NicheForm({ initial, pending, submitLabel, onSubmit, onCancel }: { initial: NicheInput; pending: boolean; submitLabel: string; onSubmit: (v: NicheInput) => void; onCancel?: () => void }) {
  const t = dreamI18n.useT()
  const [v, setV] = useState(initial)
  const set = <K extends keyof NicheInput>(k: K, x: NicheInput[K]) => setV((o) => ({ ...o, [k]: x }))
  return (
    <form className="space-y-3 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); if (v.name.trim()) onSubmit({ ...v, name: v.name.trim() }) }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="niche-name">{t('niche.name')}</Label><Input id="niche-name" value={v.name} maxLength={80} placeholder={t('niche.namePlaceholder')} onChange={(e) => set('name', e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="niche-owner">{t('niche.owner')}</Label><Input id="niche-owner" value={v.owner} maxLength={120} placeholder={t('niche.ownerPlaceholder')} onChange={(e) => set('owner', e.target.value)} /></div>
      </div>
      <div className="space-y-1.5"><Label htmlFor="niche-desc">{t('niche.description')}</Label><Textarea id="niche-desc" rows={2} maxLength={1000} value={v.description} onChange={(e) => set('description', e.target.value)} /></div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5"><Label htmlFor="niche-spacing">{t('niche.spacing')}</Label><Input id="niche-spacing" type="number" min={0} max={90} className="w-28" value={v.spacingDays} onChange={(e) => set('spacingDays', Math.max(0, Math.min(90, Math.round(Number(e.target.value) || 0))))} /></div>
        <p className="min-w-48 flex-1 text-xs text-muted-foreground">{t('niche.spacingHint')}</p>
        <div className="flex gap-2">
          {onCancel ? <Button type="button" variant="ghost" onClick={onCancel}>×</Button> : null}
          <Button type="submit" disabled={!v.name.trim() || pending}>{pending ? <Loader2 className="animate-spin" /> : null}{submitLabel}</Button>
        </div>
      </div>
    </form>
  )
}

function NicheManager({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const niches = useNiches()
  const [editing, setEditing] = useState<string | null>(null)
  const [formKey, setFormKey] = useState(0)
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['niches'] }); void qc.invalidateQueries({ queryKey: ['dream'] }) }
  const create = useMutation({ mutationFn: nichesApi.create, onSuccess: () => { toast.success(t('niche.created')); setFormKey((k) => k + 1); refresh() }, onError: (e) => toast.error(msg(e, locale)) })
  const update = useMutation({ mutationFn: (a: { id: string; v: NicheInput }) => nichesApi.update(a.id, a.v), onSuccess: () => { toast.success(t('niche.saved')); setEditing(null); refresh() }, onError: (e) => toast.error(msg(e, locale)) })
  const remove = useMutation({ mutationFn: nichesApi.remove, onSuccess: () => { toast.success(t('niche.deleted')); refresh() }, onError: (e) => toast.error(msg(e, locale)) })
  const list = niches.data ?? []
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('niche.manageTitle')}</DialogTitle>
          <DialogDescription>{t('niche.manageDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {niches.isPending ? <Loader2 className="animate-spin text-muted-foreground" /> : list.length === 0 ? <p className="text-sm text-muted-foreground">{t('niche.empty')}</p> : (
            <ul className="space-y-2">
              {list.map((n) => editing === n.id ? (
                <li key={n.id}><NicheForm initial={{ name: n.name, description: n.description, owner: n.owner, spacingDays: n.spacingDays }} pending={update.isPending} submitLabel={t('niche.save')} onSubmit={(v) => update.mutate({ id: n.id, v })} onCancel={() => setEditing(null)} /></li>
              ) : (
                <li key={n.id} className="flex items-start gap-3 rounded-lg border p-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium">{n.name} <code className="text-xs font-normal text-muted-foreground">{n.id}</code></p>
                    {n.description ? <p className="text-sm text-muted-foreground">{n.description}</p> : null}
                    <p className="text-xs text-muted-foreground">{t('niche.stats', { channels: n.channelCount, videos: n.videoCount, days: n.spacingDays })}{n.owner ? ` · ${t('niche.ownerShort', { name: n.owner })}` : ''}</p>
                    <div className="flex flex-wrap gap-1">{n.brands.length ? n.brands.map((b) => <Badge key={b.id} variant="secondary">{b.name}</Badge>) : <span className="text-xs text-muted-foreground">{t('niche.noBrand')}</span>}</div>
                  </div>
                  <Button variant="ghost" size="icon" aria-label={t('niche.edit', { name: n.name })} onClick={() => setEditing(n.id)}><Pencil /></Button>
                  <Button variant="ghost" size="icon" aria-label={t('niche.delete', { name: n.name })} disabled={remove.isPending} onClick={() => remove.mutate(n.id)}><Trash2 /></Button>
                </li>
              ))}
            </ul>
          )}
          <NicheForm key={formKey} initial={EMPTY} pending={create.isPending} submitLabel={t('niche.create')} onSubmit={(v) => create.mutate(v)} />
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Ô ngách của một kênh Dream (bảng Kênh). */
export function NicheCell({ c }: { c: DreamChannelFull }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const niches = useNiches()
  const [open, setOpen] = useState(false)
  const patch = useMutation({
    mutationFn: (nicheId: string | null) => studioApi.patchChannel(c.id, { nicheId }),
    onSuccess: () => { setOpen(false); void qc.invalidateQueries({ queryKey: ['dream'] }); void qc.invalidateQueries({ queryKey: ['niches'] }) },
    onError: (e) => toast.error(msg(e, locale)),
  })
  const current = (niches.data ?? []).find((n) => n.id === c.nicheId)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 font-normal" aria-label={t('niche.changeAria', { name: c.name })}>{current?.name ?? <span className="text-muted-foreground">{t('niche.none')}</span>}</Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 space-y-0.5 p-2" align="start">
        <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => patch.mutate(null)}>{!c.nicheId ? <Check /> : null} {t('niche.none')}</Button>
        {(niches.data ?? []).map((n) => <Button key={n.id} variant="ghost" size="sm" className="w-full justify-start" onClick={() => patch.mutate(n.id)}>{c.nicheId === n.id ? <Check /> : null} {n.name}</Button>)}
        {niches.data?.length === 0 ? <p className="flex items-center gap-1 px-2 py-1 text-xs text-muted-foreground"><Plus className="size-3" />{t('niche.empty')}</p> : null}
      </PopoverContent>
    </Popover>
  )
}
