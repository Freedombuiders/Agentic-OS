import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Download, FolderOpen, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { BRAIN_PATHS, type MarketingPersona, type MarketingWorkspace } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { marketingI18n } from '@/i18n/marketing'
import { ErrorCard } from '../mkt-common'
import { useChannels } from '../marketing-api'
import { BrandWizard } from './brand-wizard'
import { PersonaCard } from './persona-card'
import { PersonaEditor } from './persona-editor'
import { SelectField, selectClass } from './fields'
import { noteUrl, useMarketingWorkspace, workspaceApi, workspaceKey } from './workspace-api'

const TABS = [
  { id: 'brands', labelKey: 'setup.tab.brands' },
  { id: 'personas', labelKey: 'setup.tab.personas' },
  { id: 'brain', labelKey: 'setup.tab.brain' },
] as const
const STATUS_KEY = { draft: 'wizard.status.draft', active: 'wizard.status.active', paused: 'wizard.status.paused' } as const

export function MarketingSetupPage() {
  const t = marketingI18n.useT()
  const q = useMarketingWorkspace()
  const channels = useChannels()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab = rawTab === 'channels' ? 'brands' : TABS.some((item) => item.id === rawTab) ? rawTab! : 'brands'
  const stepParam = Number(params.get('step')) || (rawTab === 'channels' ? 5 : 1)
  const step = Math.min(6, Math.max(1, stepParam))
  const [creating, setCreating] = useState(false)
  const [personaEdit, setPersonaEdit] = useState<{ value: MarketingPersona | null } | null>(null)
  function update(w: MarketingWorkspace) {
    qc.setQueryData(workspaceKey, (old: { canImportTony?: boolean } | undefined) => ({ ...old, workspace: w }))
    void qc.invalidateQueries({ queryKey: ['brain'] })
  }
  const imported = useMutation({ mutationFn: (w: MarketingWorkspace) => workspaceApi.importTony(w), onSuccess: (r) => { update(r.workspace); toast.success(r.added.length ? t('setup.importedToast', { items: r.added.join(', ') }) : t('setup.importedExistingToast')) }, onError: (e: Error) => toast.error(e.message) })
  const storage = useMutation({ mutationFn: workspaceApi.storage, onSuccess: (r) => { update(r.workspace); setParams({ tab: 'brain' }); toast.success(t('setup.storageUpdatedToast')) }, onError: (e: Error) => toast.error(e.message) })
  if (q.isPending) return <Page><Skeleton className="h-72" /></Page>
  if (q.isError) return <Page><ErrorCard error={q.error} onRetry={() => void q.refetch()} /></Page>
  const w = q.data.workspace
  const selected = w.catalog.brands.find((b) => b.id === params.get('brand')) ?? w.catalog.brands[0]
  const setTab = (value: string) => setParams((old) => { const p = new URLSearchParams(old); p.set('tab', value); return p })
  const setStep = (n: number) => setParams((old) => { const p = new URLSearchParams(old); p.set('tab', 'brands'); p.set('step', String(n)); return p })
  const openBrand = (id: string) => { setCreating(false); setParams({ tab: 'brands', brand: id }) }
  const importBtn = <Button type="button" size="sm" variant="outline" className="w-full justify-start" disabled={!q.data.canImportTony || imported.isPending} title={q.data.canImportTony ? undefined : t('setup.tonyNotFound')} onClick={() => imported.mutate(w)}>{imported.isPending ? t('setup.importing') : t('setup.importBrainNotes')}</Button>
  return <Page>
    <PageTitle title={t('setup.title')} description={t('setup.description')} actions={<>
      {w.catalog.brands.length > 0 && <select aria-label={t('setup.chooseBrandAria')} className={`${selectClass} w-auto`} value={creating ? '' : selected?.id ?? ''} onChange={(e) => openBrand(e.target.value)}>{creating && <option value="">{t('setup.newBrand')}</option>}{w.catalog.brands.map((b) => <option key={b.id} value={b.id}>{b.name} · {t(STATUS_KEY[b.status])}</option>)}</select>}
      <Button variant="outline" onClick={() => void q.refetch()} aria-label={t('setup.reloadAria')}><RefreshCw aria-hidden />{t('setup.reload')}</Button>
      {q.data.canImportTony && <Button variant="outline" disabled={imported.isPending} onClick={() => imported.mutate(w)}><Download aria-hidden />{imported.isPending ? t('setup.importing') : t('setup.importTony')}</Button>}
      <Button onClick={() => { if (tab === 'personas') setPersonaEdit({ value: null }); else { setCreating(true); setParams({ tab: 'brands', step: '1' }) } }}><Plus aria-hidden />{tab === 'personas' ? t('setup.addPersona') : t('setup.addBrand')}</Button></>} />
      <nav aria-label={t('setup.title')} className="inline-flex w-fit flex-wrap gap-0.5 rounded-[10px] border bg-muted p-[3px]">{TABS.map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id} onClick={() => setTab(item.id)} className={`rounded-[8px] px-3 py-1.5 text-sm transition-colors ${tab === item.id ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}>{t(item.labelKey)}</button>)}</nav>
      {tab === 'brands' && (creating || selected ? <BrandWizard key={creating ? '__new' : selected!.id} initial={creating ? null : selected!} w={w} channels={channels.data ?? []} step={step} onStep={setStep} onSaved={(next, id) => { update(next); if (creating || id !== selected?.id) openBrand(id) }} onUpdated={() => void q.refetch()} quickBrain={importBtn} />
        : <Card className="rounded-[14px] shadow-xs"><CardContent className="space-y-4 p-8"><h2 className="text-xl font-semibold">{t('setup.emptyBrandTitle')}</h2><p className="text-sm leading-relaxed text-muted-foreground">{t('setup.emptyBrandDesc')}</p><Button onClick={() => setCreating(true)}><Plus aria-hidden />{t('setup.createFirstBrand')}</Button></CardContent></Card>)}
      {tab === 'personas' && <div className="space-y-4">{w.catalog.personas.map((p) => <PersonaCard key={p.id} persona={p} w={w} onEdit={() => setPersonaEdit({ value: p })} onSaved={update} />)}{!w.catalog.personas.length && <Empty text={t('setup.emptyPersonas')} />}</div>}
      {tab === 'brain' && <div className="grid gap-4 lg:grid-cols-2"><Card className="rounded-[14px] shadow-xs"><CardHeader><CardTitle>{t('setup.brain.whereTitle')}</CardTitle></CardHeader><CardContent className="space-y-4"><SelectField label={t('setup.brain.folderLabel')} value={w.folderId} disabled={storage.isPending} onChange={(folderId) => storage.mutate(folderId)}>{w.folders.map((f) => <option key={f.id} value={f.id} disabled={!f.exists}>{f.name}{!f.exists ? t('setup.brain.folderMissing') : ''}</option>)}</SelectField><p className="text-xs leading-relaxed text-muted-foreground">{t('setup.brain.switchNote')}</p><div className="space-y-2 rounded-[10px] bg-muted p-3 text-xs"><p className="break-all">{w.folders.find((f) => f.id === w.folderId)?.path}</p><p><code>{BRAIN_PATHS.brandProfile}</code>{t('setup.brain.profileDesc')}</p><p><code>{BRAIN_PATHS.videoBriefs}/*.md</code>{t('setup.brain.videoDesc')}</p><p><code>{BRAIN_PATHS.brandAssets}/</code>{t('setup.brain.assetsDesc')}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/brain?tab=folders"><FolderOpen aria-hidden />{t('setup.brain.manageFolders')}</Link></Button><Button variant="ghost" asChild><Link to={noteUrl(w.folderId, w.path)}><BookOpen aria-hidden />{t('setup.brain.openProfile')}</Link></Button></div></CardContent></Card><Card className="rounded-[14px] shadow-xs"><CardHeader><CardTitle>{t('setup.brain.videoSourcesTitle')}</CardTitle></CardHeader><CardContent className="space-y-4 text-sm"><p>{t('setup.brain.videoSourcesP1')}</p><p className="text-muted-foreground">{t('setup.brain.videoSourcesP2')}</p><Button asChild><Link to="/marketing/video">{t('setup.brain.prepareVideo')}<ArrowRight aria-hidden /></Link></Button></CardContent></Card></div>}
    {personaEdit && <PersonaEditor initial={personaEdit.value} w={w} onClose={() => setPersonaEdit(null)} onSaved={(next) => { update(next); setPersonaEdit(null); toast.success(t('setup.personaSavedToast')) }} />}
  </Page>
}

function Empty({ text }: { text: string }) { return <div className="rounded-[14px] border border-dashed p-6 text-sm text-muted-foreground">{text}</div> }
