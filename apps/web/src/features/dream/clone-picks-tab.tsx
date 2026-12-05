import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clapperboard, ExternalLink, Loader2, Pencil, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamClonePick, DreamClonePickStatus, DreamCloneRule, DreamCloneRuleInput, DreamVideoFull } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { PlatformChips } from '@/components/platform-chips'
import { PlatformIcon } from '@/components/social-icons'
import { BotSelect } from '@/features/care/bot-select'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg } from './analysis-common'
import { CloneStatusBadge, useCloneTasks } from './clone-video'
import { fmtRatio, fmtViews, PLATFORM_LABEL, studioApi } from './dream-api'
import { useDreamNav } from './dream-nav'
import { fmtPostedDate, isVertical, timeAgo } from './video-format'
import { ChannelPicker } from './videos-filters'

type T = ReturnType<typeof dreamI18n.useT>

const DEFAULT_RULE: DreamCloneRuleInput = {
  name: '', channelIds: [], platforms: [], minLikes: 0, minComments: 0, minViews: 0, minRatio: 0,
  minAgeHours: 48, maxAgeDays: 90, videoOnly: true, keywords: '', excludeKeywords: '', active: true,
}

/** Mẫu rule bấm một lần là điền. */
const PRESETS: { key: keyof typeof dreamI18n.messages; patch: Partial<DreamCloneRuleInput> }[] = [
  { key: 'picks.preset.likes1k', patch: { minLikes: 1000 } },
  { key: 'picks.preset.likes5k', patch: { minLikes: 5000 } },
  { key: 'picks.preset.comments500', patch: { minComments: 500 } },
  { key: 'picks.preset.ratio2', patch: { minRatio: 2 } },
  { key: 'picks.preset.ratio5', patch: { minRatio: 5 } },
  { key: 'picks.preset.views100k', patch: { minViews: 100000 } },
]

const toInput = (r: DreamCloneRule): DreamCloneRuleInput => {
  const { id: _id, pending: _p, createdAt: _c, ...rest } = r
  return rest
}

/** Một dòng mô tả ngắn các ngưỡng của rule. */
function ruleSummary(r: DreamCloneRuleInput, t: T, locale: ReturnType<typeof useLocale>, channelName: (id: string) => string): string {
  const parts: string[] = []
  if (r.minLikes) parts.push(t('picks.sum.likes', { n: fmtViews(r.minLikes, locale) }))
  if (r.minComments) parts.push(t('picks.sum.comments', { n: fmtViews(r.minComments, locale) }))
  if (r.minViews) parts.push(t('picks.sum.views', { n: fmtViews(r.minViews, locale) }))
  if (r.minRatio) parts.push(t('picks.sum.ratio', { n: r.minRatio }))
  parts.push(t('picks.sum.age', { h: r.minAgeHours, d: r.maxAgeDays }))
  if (r.channelIds.length) parts.push(r.channelIds.length <= 2 ? r.channelIds.map(channelName).join(', ') : t('filters.selectedChannels', { count: r.channelIds.length }))
  if (r.platforms.length) parts.push(r.platforms.map((p) => PLATFORM_LABEL[p] ?? p).join('/'))
  if (r.keywords.trim()) parts.push(t('picks.sum.kw', { kw: r.keywords.trim() }))
  if (r.excludeKeywords.trim()) parts.push(t('picks.sum.exclude', { kw: r.excludeKeywords.trim() }))
  return parts.join(' · ')
}

function useDebounced<V>(value: V, ms: number): V {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

function Num({ id, label, value, onChange, step, hint }: { id: string; label: string; value: number; onChange: (n: number) => void; step?: number; hint?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} type="number" min={0} step={step} value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />
      {hint ? <p className="text-[11px] leading-tight text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function MiniVideo({ v }: { v: DreamVideoFull }) {
  const locale = useLocale()
  const t = dreamI18n.useT()
  return (
    <li className="flex items-center gap-2">
      <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-muted">
        {v.thumbnail ? <img src={v.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{v.title}</p>
        <p className="truncate text-[11px] text-muted-foreground">{v.channelName} · {timeAgo(v.postedAt, locale)}</p>
      </div>
      <span className="shrink-0 text-[11px] text-muted-foreground">{v.likes !== null ? t('picks.likes', { n: fmtViews(v.likes, locale) }) : ''}</span>
    </li>
  )
}

function RuleDialog({ rule, seed, open, onOpenChange, channels, onSaved }: {
  rule: DreamCloneRule | null; seed: Partial<DreamCloneRuleInput> | null; open: boolean; onOpenChange: (o: boolean) => void
  channels: Parameters<typeof ChannelPicker>[0]['channels']; onSaved: (added: number) => void
}) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [f, setF] = useState<DreamCloneRuleInput>(DEFAULT_RULE)
  const [openKey, setOpenKey] = useState('')
  const key = open ? (rule ? `r${rule.id}` : `new${JSON.stringify(seed)}`) : ''
  if (key !== openKey) {
    setOpenKey(key)
    if (open) setF(rule ? toInput(rule) : { ...DEFAULT_RULE, ...seed })
  }
  const set = (p: Partial<DreamCloneRuleInput>) => setF((x) => ({ ...x, ...p }))
  const chName = (id: string) => channels.find((c) => c.id === id)?.name ?? id

  const probe = useDebounced(f, 350)
  const preview = useQuery({
    queryKey: ['dream', 'clone-rule-preview', probe],
    queryFn: () => studioApi.previewCloneRule(probe),
    enabled: open,
    placeholderData: keepPreviousData,
  })

  const save = useMutation({
    mutationFn: () => (rule ? studioApi.updateCloneRule(rule.id, f) : studioApi.createCloneRule(f)),
    onSuccess: (r) => { onOpenChange(false); onSaved(r.added) },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const applyPreset = (p: Partial<DreamCloneRuleInput>, label: string) => setF((x) => ({ ...x, ...p, name: x.name.trim() ? x.name : label }))
  const valid = f.name.trim() && f.maxAgeDays >= 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{rule ? t('picks.rule.editTitle') : t('picks.rule.addTitle')}</DialogTitle>
          <DialogDescription>{t('picks.rule.desc')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-[1fr_300px]">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">{t('picks.rule.presets')}</Label>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <Button key={p.key} type="button" size="sm" variant="outline" className="h-7 rounded-full text-xs" onClick={() => applyPreset(p.patch, t(p.key))}>{t(p.key)}</Button>
                ))}
              </div>
            </div>
            <div className="space-y-1"><Label htmlFor="cr-name" className="text-xs">{t('picks.rule.name')}</Label><Input id="cr-name" value={f.name} placeholder={t('picks.rule.namePlaceholder')} onChange={(e) => set({ name: e.target.value })} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label className="text-xs">{t('picks.rule.channels')}</Label><ChannelPicker channels={channels} selected={f.channelIds} onChange={(ids) => set({ channelIds: ids })} /></div>
              <div className="space-y-1"><Label className="text-xs">{t('picks.rule.platforms')}</Label><PlatformChips value={f.platforms} onChange={(p) => set({ platforms: p as DreamCloneRuleInput['platforms'] })} /></div>
            </div>
            {f.channelIds.length ? (
              <div className="flex flex-wrap gap-1">
                {f.channelIds.map((id) => (
                  <Badge key={id} variant="secondary" className="gap-1">{chName(id)}<button type="button" aria-label={t('picks.rule.removeChannel', { name: chName(id) })} onClick={() => set({ channelIds: f.channelIds.filter((x) => x !== id) })}><X className="size-3" /></button></Badge>
                ))}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Num id="cr-likes" label={t('picks.rule.minLikes')} value={f.minLikes} onChange={(n) => set({ minLikes: Math.round(n) })} />
              <Num id="cr-comments" label={t('picks.rule.minComments')} value={f.minComments} onChange={(n) => set({ minComments: Math.round(n) })} />
              <Num id="cr-views" label={t('picks.rule.minViews')} value={f.minViews} onChange={(n) => set({ minViews: Math.round(n) })} hint={t('picks.rule.viewsHint')} />
              <Num id="cr-ratio" label={t('picks.rule.minRatio')} value={f.minRatio} step={0.5} onChange={(n) => set({ minRatio: n })} hint={t('picks.rule.ratioHint')} />
              <Num id="cr-minage" label={t('picks.rule.minAge')} value={f.minAgeHours} onChange={(n) => set({ minAgeHours: Math.round(n) })} />
              <Num id="cr-maxage" label={t('picks.rule.maxAge')} value={f.maxAgeDays} onChange={(n) => set({ maxAgeDays: Math.max(1, Math.round(n)) })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label htmlFor="cr-kw" className="text-xs">{t('picks.rule.keywords')}</Label><Input id="cr-kw" value={f.keywords} placeholder={t('picks.rule.keywordsPlaceholder')} onChange={(e) => set({ keywords: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="cr-ex" className="text-xs">{t('picks.rule.exclude')}</Label><Input id="cr-ex" value={f.excludeKeywords} placeholder={t('picks.rule.excludePlaceholder')} onChange={(e) => set({ excludeKeywords: e.target.value })} /></div>
            </div>
            <div className="flex flex-wrap gap-5">
              <label className="flex items-center gap-2 text-sm"><Switch checked={f.videoOnly} onCheckedChange={(v) => set({ videoOnly: v })} /> {t('picks.rule.videoOnly')}</label>
              <label className="flex items-center gap-2 text-sm"><Switch checked={f.active} onCheckedChange={(v) => set({ active: v })} /> {t('picks.rule.active')}</label>
            </div>
          </div>
          <div className="space-y-2 rounded-[12px] border bg-inner p-3">
            <p className="text-sm font-medium">
              {preview.data ? t('picks.rule.previewCount', { count: preview.data.count }) : t('picks.rule.previewLoading')}
              {preview.isFetching ? <Loader2 className="ml-1.5 inline size-3.5 animate-spin text-muted-foreground" /> : null}
            </p>
            <p className="text-xs text-muted-foreground">{ruleSummary(f, t, locale, chName)}</p>
            <ul className="space-y-2">{preview.data?.videos.map((v) => <MiniVideo key={v.id} v={v} />)}</ul>
            {preview.data && preview.data.count === 0 ? <p className="text-xs text-muted-foreground">{t('picks.rule.previewEmpty')}</p> : null}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button onClick={() => save.mutate()} disabled={!valid || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null} {t('picks.rule.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BulkCloneDialog({ picks, open, onOpenChange, onDone }: { picks: DreamClonePick[]; open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const hasVideo = picks.some((p) => p.video.kind !== 'post')
  const hasPost = picks.some((p) => p.video.kind === 'post')
  const videoBot = useQuery({ queryKey: ['dream', 'clone-bot'], queryFn: () => studioApi.getCloneBotFor('video'), enabled: open && hasVideo })
  const postBot = useQuery({ queryKey: ['dream', 'clone-bot', 'post'], queryFn: () => studioApi.getCloneBotFor('post'), enabled: open && hasPost })
  const saveBot = useMutation({
    mutationFn: ({ id, kind }: { id: string | null; kind: 'video' | 'post' }) => studioApi.saveCloneBot(id, kind),
    onSuccess: (b, v) => qc.setQueryData(v.kind === 'post' ? ['dream', 'clone-bot', 'post'] : ['dream', 'clone-bot'], b),
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const send = useMutation({
    mutationFn: () => studioApi.clonePicksAction({ ids: picks.map((p) => p.video.id), action: 'clone', note: note.trim() }),
    onSuccess: (r) => {
      if (r.changed) toast.success(t('picks.clone.sent', { count: r.changed }))
      if (r.failed.length) toast.error(t('picks.clone.failed', { count: r.failed.length, msg: r.failed[0]!.error }))
      void qc.invalidateQueries({ queryKey: ['dream', 'clone-tasks'] })
      setNote('')
      onOpenChange(false)
      onDone()
    },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const ready = (!hasVideo || !!videoBot.data?.botId) && (!hasPost || !!postBot.data?.botId)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('picks.clone.title', { count: picks.length })}</DialogTitle>
          <DialogDescription>{t('picks.clone.desc')}</DialogDescription>
        </DialogHeader>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {picks.slice(0, 12).map((p) => (
            <div key={p.video.id} className="h-16 w-12 shrink-0 overflow-hidden rounded bg-muted">{p.video.thumbnail ? <img src={p.video.thumbnail} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : null}</div>
          ))}
        </div>
        {hasVideo ? (
          <div className="space-y-1.5">
            <Label htmlFor="pk-bot">{t('clone.botLabel')}</Label>
            <BotSelect id="pk-bot" value={videoBot.data?.botId ?? null} onChange={(id) => saveBot.mutate({ id, kind: 'video' })} noneLabel={t('clone.noBot')} />
          </div>
        ) : null}
        {hasPost ? (
          <div className="space-y-1.5">
            <Label htmlFor="pk-bot-post">{t('clone.botLabelPost')}</Label>
            <BotSelect id="pk-bot-post" value={postBot.data?.botId ?? null} onChange={(id) => saveBot.mutate({ id, kind: 'post' })} noneLabel={t('clone.noBot')} />
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="pk-note">{t('clone.noteLabel')}</Label>
          <Textarea id="pk-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('clone.notePlaceholder')} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button onClick={() => send.mutate()} disabled={!ready || !picks.length || send.isPending || saveBot.isPending}>
            {send.isPending ? <Loader2 className="animate-spin" /> : <Clapperboard />} {t('picks.clone.btn', { count: picks.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PickRow({ p, selected, onToggle, onOpen }: { p: DreamClonePick; selected: boolean; onToggle: () => void; onOpen: () => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const tasks = useCloneTasks()
  const v = p.video
  const task = tasks.get(v.id)
  const posted = fmtPostedDate(v.postedAt, locale)
  return (
    <li className={cn('flex items-start gap-3 rounded-[12px] border bg-card p-2.5 shadow-xs transition-colors', selected && 'border-primary/60 bg-primary/5')}>
      <Checkbox className="mt-1" checked={selected} onCheckedChange={onToggle} aria-label={t('videoCard.selectAria', { title: v.title })} />
      <button type="button" onClick={onOpen} className={cn('shrink-0 overflow-hidden rounded-md bg-muted', isVertical(v) ? 'h-24 w-[54px]' : 'h-[54px] w-24')} aria-label={t('videoCard.openAria', { title: v.title })}>
        {v.thumbnail ? <img src={v.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : null}
      </button>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start gap-2">
          <button type="button" onClick={onOpen} className="line-clamp-2 flex-1 text-left text-sm font-medium leading-snug hover:underline">{v.title}</button>
          <a href={v.url} target="_blank" rel="noreferrer" className="shrink-0 text-muted-foreground hover:text-foreground" aria-label={t('picks.openOriginal')}><ExternalLink className="size-4" /></a>
        </div>
        <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          <PlatformIcon platform={v.platform} className="size-3" colored /> {v.channelHandle || v.channelName} · {timeAgo(v.postedAt, locale)}{posted ? ` (${posted})` : ''}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {v.ratio !== null ? <span className="rounded bg-ok px-1.5 py-0.5 font-semibold text-ok-foreground">{fmtRatio(v.ratio, locale)}</span> : null}
          {v.likes !== null ? <span className="rounded bg-muted px-1.5 py-0.5">{t('picks.likes', { n: fmtViews(v.likes, locale) })}</span> : null}
          {v.comments !== null ? <span className="rounded bg-muted px-1.5 py-0.5">{t('picks.comments', { n: fmtViews(v.comments, locale) })}</span> : null}
          {v.views !== null ? <span className="rounded bg-muted px-1.5 py-0.5">{t('common.views', { views: fmtViews(v.views, locale) })}</span> : null}
          <Badge variant="outline" className="font-normal">{p.ruleName ?? t('picks.manual')}</Badge>
          {p.status === 'cloned' && task ? <CloneStatusBadge task={task} /> : null}
        </div>
      </div>
    </li>
  )
}

export function ClonePicksTab() {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const nav = useDreamNav()
  const [status, setStatus] = useState<DreamClonePickStatus>('suggested')
  const [ruleId, setRuleId] = useState<number | undefined>(undefined)
  const [channels, setChannels] = useState<string[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<{ rule: DreamCloneRule | null; seed: Partial<DreamCloneRuleInput> | null } | null>(null)
  const [del, setDel] = useState<DreamCloneRule | null>(null)
  const [cloneOpen, setCloneOpen] = useState(false)

  const rules = useQuery({ queryKey: ['dream', 'clone-rules'], queryFn: studioApi.cloneRules })
  const chs = useQuery({ queryKey: ['dream', 'channels', 'full'], queryFn: studioApi.channels })
  const picks = useQuery({
    queryKey: ['dream', 'clone-picks', status, ruleId, channels],
    queryFn: () => studioApi.clonePicks({ status, ruleId, channels: channels.length ? channels : undefined }),
    placeholderData: keepPreviousData,
  })
  const list = useMemo(() => picks.data?.picks ?? [], [picks.data])
  const counts = picks.data?.counts
  const chList = (chs.data ?? []).filter((c) => c.id !== '_manual')
  const chName = (id: string) => chList.find((c) => c.id === id)?.name ?? id

  // đổi bộ lọc: bỏ chọn video không còn trong danh sách
  useEffect(() => {
    setSelected((s) => {
      const ids = new Set(list.map((p) => p.video.id))
      const n = new Set([...s].filter((id) => ids.has(id)))
      return n.size === s.size ? s : n
    })
  }, [list])

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['dream', 'clone-picks'] })
    void qc.invalidateQueries({ queryKey: ['dream', 'clone-rules'] })
  }
  const run = useMutation({
    mutationFn: studioApi.runCloneRules,
    onSuccess: (r) => { toast.success(t('picks.runToast', { count: r.added })); refresh() },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const toggleRule = useMutation({
    mutationFn: (r: DreamCloneRule) => studioApi.updateCloneRule(r.id, { ...toInput(r), active: !r.active }),
    onSuccess: refresh,
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const removeRule = useMutation({
    mutationFn: (id: number) => studioApi.deleteCloneRule(id),
    onSuccess: (_r, id) => { if (ruleId === id) setRuleId(undefined); refresh(); toast.success(t('picks.rule.deleted')) },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  const act = useMutation({
    mutationFn: (a: { ids: string[]; action: 'dismiss' | 'restore' }) => studioApi.clonePicksAction(a),
    onSuccess: (r, a) => { toast.success(t(a.action === 'dismiss' ? 'picks.dismissedToast' : 'picks.restoredToast', { count: r.changed })); setSelected(new Set()); refresh() },
    onError: (e) => toast.error(errMsg(e, locale)),
  })

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const allOn = list.length > 0 && list.every((p) => selected.has(p.video.id))
  const chosen = list.filter((p) => selected.has(p.video.id))
  const ruleList = rules.data ?? []
  const totalPending = ruleList.reduce((a, r) => a + r.pending, 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <p className="min-w-[240px] flex-1 text-sm text-muted-foreground">{t('picks.intro')}</p>
        <Button variant="outline" onClick={() => run.mutate()} disabled={run.isPending || !ruleList.length}>
          {run.isPending ? <Loader2 className="animate-spin" /> : <Play />} {t('picks.runNow')}
        </Button>
        <Button onClick={() => setEditing({ rule: null, seed: null })}><Plus /> {t('picks.rule.addTitle')}</Button>
      </div>

      {/* Rule: bấm để lọc danh sách theo rule, công tắc bật/tắt, bút sửa */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {rules.isLoading ? <Skeleton className="h-9 w-64" /> : ruleList.length === 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-dashed bg-card px-3 py-2 text-sm">
            <span className="text-muted-foreground">{t('picks.noRules')}</span>
            {PRESETS.slice(0, 4).map((p) => (
              <Button key={p.key} size="sm" variant="outline" className="h-7 rounded-full text-xs" onClick={() => setEditing({ rule: null, seed: { ...p.patch, name: t(p.key) } })}>{t(p.key)}</Button>
            ))}
          </div>
        ) : (
          <>
            <button type="button" onClick={() => setRuleId(undefined)} className={cn('rounded-full border px-3 py-1.5 text-sm', ruleId === undefined ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}>
              {t('picks.allRules')} <span className="text-muted-foreground">{totalPending}</span>
            </button>
            {ruleList.map((r) => (
              <div key={r.id} className={cn('flex items-center gap-1.5 rounded-full border py-1 pl-3 pr-1.5 text-sm', ruleId === r.id ? 'border-primary bg-primary/10' : '', !r.active && 'opacity-60')} title={ruleSummary(r, t, locale, chName)}>
                <button type="button" onClick={() => setRuleId(ruleId === r.id ? undefined : r.id)} className={cn('max-w-[220px] truncate', ruleId === r.id && 'text-primary')}>
                  {r.name} <span className="text-muted-foreground">{r.pending}</span>
                </button>
                <Switch className="scale-75" checked={r.active} onCheckedChange={() => toggleRule.mutate(r)} aria-label={r.active ? t('rules.turnOffAria') : t('rules.turnOnAria')} />
                <Button size="icon" variant="ghost" className="size-6" aria-label={t('picks.rule.editTitle')} onClick={() => setEditing({ rule: r, seed: null })}><Pencil className="size-3.5" /></Button>
                <Button size="icon" variant="ghost" className="size-6" aria-label={t('rules.deleteAria')} onClick={() => setDel(r)}><Trash2 className="size-3.5" /></Button>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Tabs value={status} onValueChange={(v) => { setStatus(v as DreamClonePickStatus); setSelected(new Set()) }}>
          <TabsList>
            <TabsTrigger value="suggested">{t('picks.status.suggested')}{counts ? ` (${counts.suggested})` : ''}</TabsTrigger>
            <TabsTrigger value="cloned">{t('picks.status.cloned')}{counts ? ` (${counts.cloned})` : ''}</TabsTrigger>
            <TabsTrigger value="dismissed">{t('picks.status.dismissed')}{counts ? ` (${counts.dismissed})` : ''}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="w-56"><ChannelPicker channels={chList} selected={channels} onChange={setChannels} /></div>
        {/* chọn nhanh một kênh */}
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {chList.slice(0, 12).map((c) => {
            const on = channels.length === 1 && channels[0] === c.id
            return (
              <button key={c.id} type="button" onClick={() => setChannels(on ? [] : [c.id])} className={cn('flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs', on ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent')}>
                <PlatformIcon platform={c.platform} className="size-3" colored /> {c.name}
              </button>
            )
          })}
        </div>
      </div>

      {list.length > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3 rounded-[12px] border bg-card px-3 py-2 text-sm">
          <label className="flex items-center gap-2">
            <Checkbox checked={allOn} onCheckedChange={() => setSelected(allOn ? new Set() : new Set(list.map((p) => p.video.id)))} aria-label={t('picks.selectAll')} />
            {selected.size ? t('picks.selectedCount', { count: selected.size }) : t('picks.selectAll')}
          </label>
          <div className="ml-auto flex flex-wrap gap-2">
            {status !== 'dismissed' ? (
              <Button size="sm" variant="outline" disabled={!selected.size || act.isPending} onClick={() => act.mutate({ ids: [...selected], action: 'dismiss' })}><X /> {t('picks.dismiss')}</Button>
            ) : (
              <Button size="sm" variant="outline" disabled={!selected.size || act.isPending} onClick={() => act.mutate({ ids: [...selected], action: 'restore' })}><RotateCcw /> {t('picks.restore')}</Button>
            )}
            {status !== 'cloned' ? (
              <Button size="sm" disabled={!selected.size} onClick={() => setCloneOpen(true)}><Clapperboard /> {t('picks.clone.btn', { count: selected.size })}</Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-6">
        {picks.isLoading ? (
          <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : picks.isError ? (
          <p className="text-sm text-destructive">{errMsg(picks.error, locale)}</p>
        ) : list.length === 0 ? (
          <div className="rounded-[14px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
            {status === 'suggested' ? (ruleList.length ? t('picks.emptySuggested') : t('picks.emptyNoRule')) : status === 'cloned' ? t('picks.emptyCloned') : t('picks.emptyDismissed')}
          </div>
        ) : (
          <ul className="grid gap-2 xl:grid-cols-2">
            {list.map((p) => <PickRow key={p.video.id} p={p} selected={selected.has(p.video.id)} onToggle={() => toggle(p.video.id)} onOpen={() => nav.openAnalysis(p.video.id)} />)}
          </ul>
        )}
      </div>

      <RuleDialog
        rule={editing?.rule ?? null}
        seed={editing?.seed ?? null}
        open={editing !== null}
        onOpenChange={(o) => { if (!o) setEditing(null) }}
        channels={chList}
        onSaved={(added) => { refresh(); toast.success(t('picks.rule.saved', { count: added })) }}
      />
      <BulkCloneDialog picks={chosen} open={cloneOpen} onOpenChange={setCloneOpen} onDone={() => { setSelected(new Set()); refresh() }} />
      <AlertDialog open={!!del} onOpenChange={(o) => { if (!o) setDel(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('rules.deleteTitle', { name: del?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('picks.rule.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.keep')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => del && removeRule.mutate(del.id)}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
