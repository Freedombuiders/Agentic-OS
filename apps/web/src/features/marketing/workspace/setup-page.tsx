import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, BookOpen, Download, FolderOpen, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { BRAIN_PATHS, type MarketingBrand, type MarketingPersona, type MarketingWorkspace } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { marketingI18n } from '@/i18n/marketing'
import { ErrorCard } from '../mkt-common'
import { useChannels } from '../marketing-api'
import { BrandWizard, STEP_COUNT } from './brand-wizard'
import { BrandCard } from './brand-card'
import { PublishFlow } from './publish-flow'
import { PersonaCard } from './persona-card'
import { PersonaEditor } from './persona-editor'
import { SelectField } from './fields'
import { noteUrl, useMarketingWorkspace, workspaceApi, workspaceKey } from './workspace-api'

const TABS = [
  { id: 'brands', labelKey: 'setup.tab.brands' },
  { id: 'personas', labelKey: 'setup.tab.personas' },
  { id: 'brain', labelKey: 'setup.tab.brain' },
] as const

export function MarketingSetupPage() {
  const t = marketingI18n.useT()
  const q = useMarketingWorkspace()
  const channels = useChannels()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab = rawTab === 'channels' || rawTab === 'assets' ? 'brands' : TABS.some((item) => item.id === rawTab) ? rawTab! : 'brands'
  const stepParam = Number(params.get('step')) || (rawTab === 'channels' ? 6 : rawTab === 'assets' ? 5 : 1)
  const step = Math.min(STEP_COUNT, Math.max(1, stepParam))
  const [creating, setCreating] = useState(false)
  const [personaEdit, setPersonaEdit] = useState<{ value: MarketingPersona | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ brand: MarketingBrand; folderId: string; hash: string | null } | null>(null)
  function update(w: MarketingWorkspace) {
    qc.setQueryData(workspaceKey, (old: { canImportTony?: boolean } | undefined) => ({ ...old, workspace: w }))
    void qc.invalidateQueries({ queryKey: ['brain'] })
  }
  const imported = useMutation({ mutationFn: (w: MarketingWorkspace) => workspaceApi.importTony(w), onSuccess: (r) => { update(r.workspace); toast.success(r.added.length ? t('setup.importedToast', { items: r.added.join(', ') }) : t('setup.importedExistingToast')) }, onError: (e: Error) => toast.error(e.message) })
  const storage = useMutation({ mutationFn: workspaceApi.storage, onSuccess: (r) => { update(r.workspace); setParams({ tab: 'brain' }); toast.success(t('setup.storageUpdatedToast')) }, onError: (e: Error) => toast.error(e.message) })
  const removed = useMutation({
    mutationFn: (target: NonNullable<typeof deleteTarget>) => workspaceApi.deleteBrand(target, target.brand.id),
    onSuccess: (r, target) => {
      update(r.workspace)
      setDeleteTarget(null)
      void qc.invalidateQueries({ queryKey: ['channels'] })
      void qc.invalidateQueries({ queryKey: ['mkt', 'channels'] })
      toast.success(t('setup.brandDeletedToast', { name: target.brand.name }))
    },
  })
  if (q.isPending) return <Page><Skeleton className="h-72" /></Page>
  if (q.isError) return <Page><ErrorCard error={q.error} onRetry={() => void q.refetch()} /></Page>
  const w = q.data.workspace
  const selected = w.catalog.brands.find((b) => b.id === params.get('brand')) ?? (rawTab === 'channels' || rawTab === 'assets' ? w.catalog.brands[0] : undefined)
  const setTab = (value: string) => setParams((old) => { const p = new URLSearchParams(old); p.set('tab', value); return p })
  const setStep = (n: number) => setParams((old) => { const p = new URLSearchParams(old); p.set('tab', 'brands'); p.set('step', String(n)); return p })
  const createBrand = () => { setCreating(true); setParams({ tab: 'brands', step: '1' }) }
  const importBtn = <Button type="button" size="sm" variant="outline" className="w-full justify-start" disabled={!q.data.canImportTony || imported.isPending} title={q.data.canImportTony ? undefined : t('setup.tonyNotFound')} onClick={() => imported.mutate(w)}>{imported.isPending ? t('setup.importing') : t('setup.importBrainNotes')}</Button>
  return <Page>
    <PageTitle className="max-sm:[&>div:last-child]:basis-full" title={t('setup.title')} description={t('setup.description')} actions={<>
      <Button variant="outline" onClick={() => void q.refetch()} aria-label={t('setup.reloadAria')}><RefreshCw aria-hidden /><span className="hidden sm:inline">{t('setup.reload')}</span></Button>
      {q.data.canImportTony && <Button variant="outline" disabled={imported.isPending} aria-label={t('setup.importTony')} onClick={() => imported.mutate(w)}><Download aria-hidden /><span className="hidden sm:inline">{imported.isPending ? t('setup.importing') : t('setup.importTony')}</span></Button>}
      <Button onClick={() => { if (tab === 'personas') setPersonaEdit({ value: null }); else createBrand() }}><Plus aria-hidden />{tab === 'personas' ? t('setup.addPersona') : t('setup.addBrand')}</Button></>} />
      <nav aria-label={t('setup.title')} className="inline-flex w-fit flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">{TABS.map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id} onClick={() => setTab(item.id)} className={`rounded-[8px] px-3 py-1.5 text-sm transition-colors ${tab === item.id ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}>{t(item.labelKey)}</button>)}</nav>
      {tab === 'brands' && (creating || selected ? <>
        <div><Button variant="ghost" size="sm" onClick={() => { setCreating(false); setParams({ tab: 'brands' }) }}><ArrowLeft aria-hidden />{t('setup.backToBrands')}</Button></div>
        <BrandWizard key={creating ? '__new' : selected!.id} initial={creating ? null : selected!} w={w} channels={channels.data ?? []} step={step} onStep={setStep} onSaved={(next, id, nextStep) => { update(next); setCreating(false); setParams({ tab: 'brands', brand: id, step: String(nextStep ?? step) }) }} onUpdated={() => void q.refetch()} quickBrain={importBtn} />
      </> : w.catalog.brands.length > 0 ? <section aria-label={t('setup.brandListAria')} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {w.catalog.brands.map((brand) => <BrandCard key={brand.id} brand={brand} personas={w.catalog.personas} deleting={removed.isPending} onDelete={() => { removed.reset(); setDeleteTarget({ brand, folderId: w.folderId, hash: w.hash }) }} />)}
        <button type="button" onClick={createBrand} className="flex min-h-56 cursor-pointer flex-col items-center justify-center gap-3 rounded-[14px] border-2 border-dashed p-6 text-center text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="rounded-full bg-muted p-3"><Plus aria-hidden className="size-6" /></span>
          <span className="font-medium">{t('setup.addBrand')}</span>
          <span className="max-w-60 text-sm leading-relaxed">{t('setup.brandCard.addDescription')}</span>
        </button>
      </section> : <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-4 p-8"><h2 className="text-xl font-semibold">{t('setup.emptyBrandTitle')}</h2><p className="text-sm leading-relaxed text-muted-foreground">{t('setup.emptyBrandDesc')}</p><Button onClick={() => setCreating(true)}><Plus aria-hidden />{t('setup.createFirstBrand')}</Button></CardContent></Card>)}
      {tab === 'brands' && !creating && !selected && <PublishFlow />}
      {tab === 'personas' && <div className="space-y-4">{w.catalog.personas.map((p) => <PersonaCard key={p.id} persona={p} w={w} onEdit={() => setPersonaEdit({ value: p })} onSaved={update} />)}{!w.catalog.personas.length && <Empty text={t('setup.emptyPersonas')} />}</div>}
      {tab === 'brain' && <div className="grid gap-4 lg:grid-cols-2"><Card className="rounded-[14px] shadow-xs"><CardHeader><CardTitle>{t('setup.brain.whereTitle')}</CardTitle></CardHeader><CardContent className="space-y-4"><SelectField label={t('setup.brain.folderLabel')} value={w.folderId} disabled={storage.isPending} onChange={(folderId) => storage.mutate(folderId)}>{w.folders.map((f) => <option key={f.id} value={f.id} disabled={!f.exists}>{f.name}{!f.exists ? t('setup.brain.folderMissing') : ''}</option>)}</SelectField><p className="text-xs leading-relaxed text-muted-foreground">{t('setup.brain.switchNote')}</p><div className="space-y-2 rounded-[10px] bg-muted p-3 text-xs"><p className="break-all">{w.folders.find((f) => f.id === w.folderId)?.path}</p><p><code>{BRAIN_PATHS.brandProfile}</code>{t('setup.brain.profileDesc')}</p><p><code>{BRAIN_PATHS.videoBriefs}/*.md</code>{t('setup.brain.videoDesc')}</p><p><code>{BRAIN_PATHS.brandAssets}/</code>{t('setup.brain.assetsDesc')}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/brain?tab=folders"><FolderOpen aria-hidden />{t('setup.brain.manageFolders')}</Link></Button><Button variant="ghost" asChild><Link to={noteUrl(w.folderId, w.path)}><BookOpen aria-hidden />{t('setup.brain.openProfile')}</Link></Button></div></CardContent></Card><Card className="rounded-[14px] shadow-xs"><CardHeader><CardTitle>{t('setup.brain.videoSourcesTitle')}</CardTitle></CardHeader><CardContent className="space-y-4 text-sm"><p>{t('setup.brain.videoSourcesP1')}</p><p className="text-muted-foreground">{t('setup.brain.videoSourcesP2')}</p><Button asChild><Link to="/marketing/video">{t('setup.brain.prepareVideo')}<ArrowRight aria-hidden /></Link></Button></CardContent></Card></div>}
    {personaEdit && <PersonaEditor initial={personaEdit.value} w={w} onClose={() => setPersonaEdit(null)} onSaved={(next) => { update(next); setPersonaEdit(null); toast.success(t('setup.personaSavedToast')) }} />}
    <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !removed.isPending) setDeleteTarget(null) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('setup.deleteBrandTitle', { name: deleteTarget?.brand.name ?? '' })}</AlertDialogTitle>
          <AlertDialogDescription>{t('setup.deleteBrandDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        {removed.isError && <p role="alert" className="text-sm text-destructive">{removed.error.message}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={removed.isPending}>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={removed.isPending} onClick={(e) => { e.preventDefault(); if (deleteTarget) removed.mutate(deleteTarget) }}>{removed.isPending ? t('setup.deletingBrand') : t('common.delete')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Page>
}

function Empty({ text }: { text: string }) { return <div className="rounded-[14px] border border-dashed p-6 text-sm text-muted-foreground">{text}</div> }
