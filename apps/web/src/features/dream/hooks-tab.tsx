import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DreamHook } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { errMsg } from './analysis-common'
import { fmtViews, studioApi, thumbSrc } from './dream-api'
import { useDreamNav } from './dream-nav'

const ALL = 'all'

function AddHookDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const [category, setCategory] = useState('')
  const [formula, setFormula] = useState('')
  const [example, setExample] = useState('')
  const add = useMutation({
    mutationFn: () => studioApi.saveHook({ category: category.trim(), formula: formula.trim(), example: example.trim() }),
    onSuccess: () => { setCategory(''); setFormula(''); setExample(''); onOpenChange(false); onDone(); toast.success(t('hooks.addedToast')) },
    onError: (e) => toast.error(errMsg(e, locale)),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('hooks.addTitle')}</DialogTitle>
          <DialogDescription>{t('hooks.addDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="hook-cat">{t('hooks.typeLabel')}</Label><Input id="hook-cat" placeholder={t('hooks.typePlaceholder')} value={category} onChange={(e) => setCategory(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="hook-formula">{t('hooks.formulaLabel')}</Label><Input id="hook-formula" placeholder={t('hooks.formulaPlaceholder')} value={formula} onChange={(e) => setFormula(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="hook-example">{t('hooks.exampleLabel')}</Label><Textarea id="hook-example" rows={3} value={example} onChange={(e) => setExample(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button onClick={() => add.mutate()} disabled={!category.trim() || !formula.trim() || add.isPending}>{t('common.add')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function HookCard({ h, onOpen, onDelete }: { h: DreamHook; onOpen: () => void; onDelete: () => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  return (
    <Card className={`gap-2 py-3 ${h.videoId ? 'cursor-pointer hover:bg-muted/40' : ''}`} onClick={h.videoId ? onOpen : undefined}>
      <CardContent className="space-y-2 px-3">
        <div className="flex gap-2">
          {h.thumbnail ? <img src={thumbSrc(h.thumbnail)} alt="" referrerPolicy="no-referrer" className="h-12 w-9 shrink-0 rounded object-cover" /> : <div className="h-12 w-9 shrink-0 rounded bg-muted" />}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-xs text-muted-foreground">{h.sourceHandle ? t('hooks.sourceMeta', { handle: h.sourceHandle, views: fmtViews(h.sourceViews, locale) }) : t('hooks.addedManually')}</p>
            <Badge variant="secondary">{h.category}</Badge>
          </div>
          <div className="flex shrink-0 gap-0.5" onClick={(e) => e.stopPropagation()}>
            <Button size="icon" variant="ghost" className="size-7" aria-label={t('hooks.copyAria')} onClick={() => navigator.clipboard.writeText(h.formula).then(() => toast.success(t('hooks.formulaCopied')), () => toast.error(t('common.copyError')))}><Copy /></Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label={t('hooks.deleteAria')} onClick={onDelete}><Trash2 /></Button>
          </div>
        </div>
        <p className="text-sm font-semibold leading-snug">{h.formula}</p>
        {h.example && <p className="text-sm italic text-muted-foreground">"{h.example}"</p>}
      </CardContent>
    </Card>
  )
}

export function HooksTab() {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const nav = useDreamNav()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [cat, setCat] = useState(ALL)
  const [addOpen, setAddOpen] = useState(false)
  const [del, setDel] = useState<DreamHook | null>(null)

  const q = useQuery({ queryKey: ['dream', 'hooks', search.trim()], queryFn: () => studioApi.hooks(search) })
  const all = q.data ?? []
  const cats = [...new Set(all.map((h) => h.category))].sort()
  const shown = all.filter((h) => cat === ALL || h.category === cat)
  const groups = new Map<string, DreamHook[]>()
  for (const h of shown) groups.set(h.category, [...(groups.get(h.category) ?? []), h])

  const refresh = () => void qc.invalidateQueries({ queryKey: ['dream', 'hooks'] })
  const remove = useMutation({
    mutationFn: (id: number) => studioApi.deleteHook(id),
    onSuccess: () => { refresh(); toast.success(t('hooks.deletedToast')) },
    onError: (e) => toast.error(errMsg(e, locale)),
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Input aria-label={t('hooks.searchAria')} placeholder={t('hooks.searchPlaceholder')} className="w-64" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger aria-label={t('hooks.filterTypeAria')} className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('hooks.allTypes')}</SelectItem>
            {cats.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button className="ml-auto" onClick={() => setAddOpen(true)}><Plus /> {t('hooks.addTitle')}</Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {q.isLoading ? (
          <div className="grid gap-3 md:grid-cols-3"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
        ) : shown.length === 0 ? (
          <div className="rounded-[14px] border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
            {all.length === 0 ? t('hooks.emptyLibrary') : t('hooks.emptyFiltered')}
          </div>
        ) : (
          [...groups.entries()].map(([name, list]) => (
            <section key={name} className="space-y-2">
              <h3 className="text-sm font-medium">{name} <span className="text-muted-foreground">({list.length})</span></h3>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((h) => <HookCard key={h.id} h={h} onOpen={() => h.videoId && nav.openAnalysis(h.videoId)} onDelete={() => setDel(h)} />)}
              </div>
            </section>
          ))
        )}
      </div>

      <AddHookDialog open={addOpen} onOpenChange={setAddOpen} onDone={refresh} />
      <AlertDialog open={!!del} onOpenChange={(o) => { if (!o) setDel(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('hooks.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{del?.formula}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.keep')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => del && remove.mutate(del.id)}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
