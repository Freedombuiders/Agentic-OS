import { useState } from 'react'
import { Link } from 'react-router'
import { Copy, ExternalLink, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import {
  CONTENT_STATUSES, type ContentItem, type ContentStatus, type ContentTaxonomy, type ContentUpdateInput,
} from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { marketingI18n } from '@/i18n/marketing'
import { contentStatusLabel, fmtEr, fmtInt, fmtShort, useContentAnalyze, useContentDelete, useContentPatch } from './content-api'

const NONE = '__none'
interface Form {
  title: string; status: ContentStatus; hook: string; hookType: string; formula: string; scriptType: string; pillar: string
  format4a: string; format: string; cta: string; audience: string; hypothesis: string
}
const toForm = (c: ContentItem): Form => ({
  title: c.title, status: c.status, hook: c.intent.hook ?? '', hookType: c.intent.hookType ?? '', formula: c.intent.formula ?? '',
  scriptType: c.intent.scriptType ?? '', pillar: c.intent.pillar ? String(c.intent.pillar) : '', format4a: c.intent.format4a ?? '',
  format: c.intent.format ?? '', cta: c.intent.cta ?? '', audience: c.intent.audience ?? '', hypothesis: c.intent.hypothesis ?? '',
})
const TEXT_KEYS = ['hook', 'cta', 'audience', 'hypothesis'] as const
const CODE_KEYS = ['hookType', 'formula', 'scriptType', 'format4a', 'format'] as const

function Field({ id, name, children }: { id: string; name: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label htmlFor={id} className="text-xs">{name}</Label>{children}</div>
}

function CodeSelect({ id, name, value, map, onChange }: { id: string; name: string; value: string; map: Record<string, string> | undefined; onChange: (v: string) => void }) {
  const t = marketingI18n.useT()
  const known = value === '' || (map && value in map)
  return (
    <Field id={id} name={name}>
      <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
        <SelectTrigger id={id} className="h-9 w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{t('common.notSet')}</SelectItem>
          {!known && <SelectItem value={value}>{t('contentSheet.unknownCodeOption', { value })}</SelectItem>}
          {Object.entries(map ?? {}).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  )
}

function copy(text: string) {
  void navigator.clipboard.writeText(text).then(() => toast.success(marketingI18n.t('common.copied')), () => toast.error(marketingI18n.t('common.copyFailed')))
}

export function ContentSheet({ item, taxonomy, onClose }: { item: ContentItem | null; taxonomy: ContentTaxonomy | undefined; onClose: () => void }) {
  const t = marketingI18n.useT()
  const [f, setF] = useState<Form | null>(null)
  const [confirm, setConfirm] = useState(false)
  const patch = useContentPatch()
  const analyze = useContentAnalyze()
  const del = useContentDelete()
  const [seen, setSeen] = useState<string | null>(null)
  const sig = item ? `${item.id}|${item.updatedAt}` : null
  if (sig !== seen) { setSeen(sig); setF(item ? toForm(item) : null) }
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => (p ? { ...p, [k]: v } : p))

  const body = (): ContentUpdateInput => {
    if (!item || !f) return {}
    const base = toForm(item)
    const out: ContentUpdateInput = {}
    if (f.title !== base.title && f.title.trim()) out.title = f.title.trim()
    if (f.status !== base.status) out.status = f.status
    let changed = false
    for (const k of [...TEXT_KEYS, ...CODE_KEYS]) if (f[k] !== base[k]) changed = true
    if (f.pillar !== base.pillar) changed = true
    // Server thay nguyên intent: gửi đủ các trường đang có để không mất trường chưa sửa.
    if (changed) {
      out.intent = { ...item.intent }
      for (const k of [...TEXT_KEYS, ...CODE_KEYS]) { if (f[k]) out.intent[k] = f[k]; else delete out.intent[k] }
      if (f.pillar) out.intent.pillar = Number(f.pillar); else delete out.intent.pillar
    }
    return out
  }
  const dirty = Object.keys(body()).length > 0

  const save = () => {
    if (!item) return
    patch.mutate({ id: item.id, body: body() }, { onSuccess: () => toast.success(t('common.saved')), onError: (e: Error) => toast.error(e.message) })
  }
  const runAnalyze = () => {
    if (!item) return
    analyze.mutate(item.id, {
      onSuccess: (res) => {
        setSeen(`${res.item.id}|${res.item.updatedAt}`)
        setF(toForm(res.item))
        toast.success(t(res.updated ? 'contentSheet.analyzedToast' : 'contentSheet.analyzedNoChange'))
      },
      onError: (e: Error) => toast.error(e.message),
    })
  }
  const remove = () => {
    if (!item) return
    del.mutate(item.id, { onSuccess: () => { toast.success(t('contentSheet.deletedToast')); setConfirm(false); onClose() }, onError: (e: Error) => toast.error(e.message) })
  }
  const r = item?.result

  return (
    <>
      <Sheet open={!!item} onOpenChange={(o) => { if (!o) onClose() }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {item && f && (
            <>
              <SheetHeader>
                <SheetTitle className="pr-6">{item.title}</SheetTitle>
                <SheetDescription>{t('contentSheet.createdByAt', { by: item.createdBy.replace(/^bot:/, 'bot '), at: fmtShort(item.createdAt) })}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-4">
                {item.unknownCodes.length > 0 && (
                  <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">{t('contentSheet.unknownWarning', { codes: item.unknownCodes.join(', ') })}</p>
                )}
                <Field id="c-title" name={t('contentSheet.field.title')}><Input id="c-title" value={f.title} onChange={(e) => set('title', e.target.value)} /></Field>
                <Field id="c-status" name={t('contentSheet.field.status')}>
                  <Select value={f.status} onValueChange={(v) => set('status', v as ContentStatus)}>
                    <SelectTrigger id="c-status" className="h-9 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{CONTENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{contentStatusLabel(s)}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <Field id="c-hook" name={t('contentSheet.field.hook')}><Textarea id="c-hook" rows={2} value={f.hook} onChange={(e) => set('hook', e.target.value)} /></Field>
                <div className="flex items-center justify-end">
                  <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" disabled={analyze.isPending} onClick={runAnalyze}>
                    {analyze.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                    {t(analyze.isPending ? 'contentSheet.analyzing' : 'contentSheet.analyzeBtn')}
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <CodeSelect id="c-ht" name={t('contentSheet.field.hookType')} value={f.hookType} map={taxonomy?.hookTypes} onChange={(v) => set('hookType', v)} />
                  <CodeSelect id="c-fm" name={t('contentSheet.field.formula')} value={f.formula} map={taxonomy?.formulas} onChange={(v) => set('formula', v)} />
                  <CodeSelect id="c-st" name={t('contentSheet.field.scriptType')} value={f.scriptType} map={taxonomy?.scriptTypes} onChange={(v) => set('scriptType', v)} />
                  <CodeSelect id="c-pl" name={t('contentSheet.field.pillar')} value={f.pillar} map={taxonomy?.pillars} onChange={(v) => set('pillar', v)} />
                  <CodeSelect id="c-4a" name={t('contentSheet.field.4a')} value={f.format4a} map={taxonomy?.formats4a} onChange={(v) => set('format4a', v)} />
                  <CodeSelect id="c-fo" name={t('contentSheet.field.postFormat')} value={f.format} map={taxonomy?.formats} onChange={(v) => set('format', v)} />
                </div>
                <Field id="c-cta" name={t('contentSheet.field.cta')}><Input id="c-cta" value={f.cta} onChange={(e) => set('cta', e.target.value)} /></Field>
                <Field id="c-au" name={t('contentSheet.field.audience')}><Input id="c-au" value={f.audience} onChange={(e) => set('audience', e.target.value)} /></Field>
                <Field id="c-hy" name={t('contentSheet.field.hypothesis')}><Textarea id="c-hy" rows={2} value={f.hypothesis} onChange={(e) => set('hypothesis', e.target.value)} /></Field>

                <dl className="space-y-2 rounded-md border p-3 text-sm">
                  <Row k={t('contentSheet.meta.source')}>
                    {item.source ? (
                      <span className="break-words">{item.source.kind}{item.source.ref ? ` · ${item.source.ref}` : ''}
                        {item.source.url && <a href={item.source.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 underline">{t('common.open')}<ExternalLink className="size-3" /></a>}
                      </span>
                    ) : '—'}
                  </Row>
                  <Row k={t('contentSheet.meta.channels')}>{item.channels.join(', ') || '—'}</Row>
                  <Row k={t('contentSheet.meta.assets')}>{item.assets.length ? item.assets.join(', ') : '—'}</Row>
                  <Row k={t('contentSheet.meta.tags')}>{item.tags.length ? <span className="flex flex-wrap gap-1">{item.tags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}</span> : '—'}</Row>
                  <Row k={t('contentSheet.meta.draft')}>
                    {item.notePath ? (
                      <span className="flex flex-wrap items-center gap-2 break-all">
                        {item.folderId ? <Link className="underline" to={`/brain?folder=${encodeURIComponent(item.folderId)}&note=${encodeURIComponent(item.notePath)}`}>{item.notePath}</Link> : item.notePath}
                        <Button size="icon" variant="ghost" className="size-6" aria-label={t('contentSheet.meta.copyPathAria')} onClick={() => copy(item.notePath ?? '')}><Copy className="size-3.5" /></Button>
                      </span>
                    ) : '—'}
                  </Row>
                  <Row k={t('contentSheet.meta.postLink')}>
                    {item.permalink ? <a href={item.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 break-all underline">{item.permalink}<ExternalLink className="size-3 shrink-0" /></a> : '—'}
                  </Row>
                  <Row k={t('contentSheet.meta.scheduled')}>{fmtShort(item.scheduledAt)}</Row>
                  <Row k={t('contentSheet.meta.published')}>{fmtShort(item.publishedAt)}</Row>
                </dl>

                <div className="rounded-md border p-3 text-sm">
                  <p className="mb-2 font-medium">{t('contentSheet.resultTitle')}{r?.moc ? t('contentSheet.resultMark', { moc: r.moc }) : ''}</p>
                  {r && (r.reach != null || r.er != null) ? (
                    <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                      <Stat k={t('postsTable.col.reach')} v={fmtInt(r.reach)} /><Stat k={t('postsTable.col.er')} v={fmtEr(r.er)} /><Stat k={t('postsTable.col.comments')} v={fmtInt(r.comments)} />
                      <Stat k={t('postsTable.col.shares')} v={fmtInt(r.shares)} /><Stat k={t('postsTable.col.avgWatchS')} v={fmtInt(r.avgWatchS)} />
                    </dl>
                  ) : <p className="text-xs text-muted-foreground">{item.status === 'published' ? t('content.result.notMeasured') : t('content.result.notPublished')}</p>}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">{t('contentSheet.bodyLabel')}</Label>
                  <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">{item.body || t('contentSheet.bodyEmpty')}</div>
                </div>
              </div>
              <SheetFooter className="flex-row justify-between gap-2 sm:justify-between">
                <Button variant="outline" className="h-9 text-destructive" onClick={() => setConfirm(true)}>{t('common.delete')}</Button>
                <Button className="h-9" disabled={!dirty || patch.isPending} onClick={save}>{t('common.save')}</Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('contentSheet.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('contentSheet.deleteDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction disabled={del.isPending} onClick={remove}>{t('common.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0">{children}</dd></div>
}
function Stat({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-muted-foreground">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>
}
