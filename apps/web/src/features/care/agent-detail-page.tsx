// Hồ sơ agent ngoài: lời dặn (system prompt phần của shop), mục kiến thức, nhóm hàng không tự chăm.
// Agent đọc lại mỗi phút qua cổng AIOS; chưa nạp thì agent dùng bộ mặc định đóng gói sẵn.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Bot, BookOpen, History, Mail, MessageSquareText, ShieldBan, SquarePen, FlaskConical, Settings2, Download, FileText, Upload, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { CareAgent, CareAgentDoc, CareRestrictedGroup } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AddAgentForm, AgentPosSettings } from './agents-panel'
import { Tabs } from 'radix-ui'
import { Textarea } from '@/components/ui/textarea'
import { careAgentsI18n } from '@/i18n/care-agents'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useConnections } from '@/features/connections/api'
import { useCareAgents, useAgentProfile, useAgentProfileMutations, useCareAgentMutations } from './care-api'
import { AgentRunsTab } from './agent-runs-tab'
import { AgentQuickRepliesTab } from './agent-quick-replies-tab'

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const err = (e: Error) => toast.error(e.message)

export function AgentDetailPage() {
  const { agentId } = useParams()
  const t = careAgentsI18n.useT()
  const agents = useCareAgents()
  const agent = agents.data?.find(a => a.id === agentId)
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
      <div className="mx-auto max-w-[1240px] space-y-4 pb-8">
        <Link to="/care?tab=bots" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />{t('detail.back')}</Link>
        {agentId === 'new' ? <AddAgentForm /> : agent ? <AgentDetail key={agent.id} agent={agent} />
          : agents.isLoading ? <div className="h-32 animate-pulse rounded-xl bg-muted" />
          : <p role="alert">{agents.error?.message ?? t('detail.missing')}</p>}
      </div>
    </div>
  )
}

function AgentDetail({ agent }: { agent: CareAgent }) {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab') ?? ''
  const t = careAgentsI18n.useT()
  const locale = useLocale()
  const q = useAgentProfile(agent.id)
  const m = useAgentProfileMutations(agent.id)
  const p = q.data?.profile
  const at = p?.updatedAt ? new Date(p.updatedAt).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' }) : ''
  const [action, setAction] = useState<'import' | 'reset' | null>(null)
  const importDefaults = () => {
    setAction(null)
    m.importDefaults.mutate(undefined, { onSuccess: (r) => toast.success(t('profile.imported', { n: r.docs })), onError: err })
  }
  const sections = [
    { id: 'instructions', label: t('profile.tabInstructions'), icon: SquarePen },
    { id: 'docs', label: t('profile.tabDocs'), icon: BookOpen, count: q.data?.docs.length },
    { id: 'blocked', label: t('profile.tabBlocked'), icon: ShieldBan, count: p?.restricted.length },
    { id: 'qr', label: t('qr.tab'), icon: MessageSquareText },
    { id: 'email', label: 'Email', icon: Mail },
    { id: 'runs', label: t('runs.tab'), icon: History },
    { id: 'settings', label: t('detail.settings'), icon: Settings2 },
  ]
  const section = sections.find(item => item.id === raw) ?? sections[0]!
  const tab = section.id
  return (
    <div className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-center gap-3">
        <span className="hidden size-13 shrink-0 place-items-center rounded-2xl border border-primary/15 bg-primary/10 text-primary sm:grid"><Bot /></span>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-lg font-semibold tracking-tight sm:text-2xl">{agent.name}</h1>
          <p className="text-sm text-muted-foreground">Vercel AI SDK · {agent.accountIds.length ? t('agents.pages', { n: agent.accountIds.length }) : t('grid.unassigned')}</p>
        </div>
        {agent.enabled ? <Button asChild className="h-11 px-4 shadow-sm"><Link to={'/care?tab=simulate&agent=' + agent.id}><FlaskConical />{t('grid.test')}</Link></Button> : <Badge variant="secondary">{t('grid.off')}</Badge>}
      </header>
      <Tabs.Root orientation="vertical" activationMode="manual" value={tab} onValueChange={next => setParams({ tab: next })} className="grid min-w-0 items-start gap-4 lg:grid-cols-[13.5rem_minmax(0,1fr)] xl:gap-6">
        <Tabs.List aria-label={agent.name} className="hidden space-y-1 rounded-2xl border bg-card p-2 shadow-xs lg:sticky lg:top-4 lg:block">
          {sections.map(({ id, label, icon: Icon, count }) => (
            <Tabs.Trigger key={id} value={id} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-foreground/80 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary">
              <Icon className="size-[18px] shrink-0" />{label}
              {count !== undefined && <span className="ml-auto rounded-md bg-muted px-2 py-0.5 text-xs tabular-nums text-foreground/75">{count}</span>}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <div className="min-w-0 space-y-4">
          <div className="lg:hidden">
            <Select value={tab} onValueChange={next => setParams({ tab: next })}>
              <SelectTrigger aria-label={agent.name} className="min-h-11 w-full bg-card text-base font-semibold"><SelectValue /></SelectTrigger>
              <SelectContent>{sections.map(({ id, label, icon: Icon }) => (
                <SelectItem key={id} value={id} className="min-h-11"><Icon />{label}</SelectItem>
              ))}</SelectContent>
            </Select>
          </div>
          <Tabs.Content value="settings"><AgentSettings agent={agent} /></Tabs.Content>
          {tab !== 'settings' && <div className="@container min-w-0 space-y-3 rounded-2xl border bg-card p-4 shadow-xs sm:p-6">
            <h2 className="text-lg font-semibold tracking-tight">{section.label}</h2>
            {q.data ? <>
              <Tabs.Content value="instructions" className="min-w-0"><InstructionsTab key={p?.updatedAt ?? 'none'} agentId={agent.id} value={p?.instructions ?? ''} configured={!!p?.configured} /></Tabs.Content>
              <Tabs.Content value="docs" className="min-w-0"><DocsTab agentId={agent.id} docs={q.data?.docs ?? []} /></Tabs.Content>
              <Tabs.Content value="qr" className="min-w-0"><AgentQuickRepliesTab agent={agent} /></Tabs.Content>
              <Tabs.Content value="email" className="min-w-0"><AgentEmailTab key={agent.emailConnectionId} agent={agent} /></Tabs.Content>
              <Tabs.Content value="runs" className="min-w-0"><AgentRunsTab agentId={agent.id} /></Tabs.Content>
              <Tabs.Content value="blocked" className="min-w-0"><BlockedTab key={p?.updatedAt ?? 'none'} agentId={agent.id} groups={p?.restricted ?? []} configured={!!p?.configured} /></Tabs.Content>
            </> : <p className="text-sm text-muted-foreground">{q.error?.message ?? '…'}</p>}
          </div>}
          {tab === 'instructions' && p && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
              <Badge variant="outline" className="whitespace-normal border-0 px-0 text-sm font-normal text-muted-foreground">{p.configured ? t('profile.usingAios', { at }) : t('profile.usingDefault')}</Badge>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={m.importDefaults.isPending} onClick={() => p.configured ? setAction('import') : importDefaults()}><Download />{t('profile.import')}</Button>
                {p?.configured ? (
                  <Button size="sm" variant="ghost" disabled={m.reset.isPending} onClick={() => setAction('reset')}><RotateCcw />{t('profile.reset')}</Button>
                ) : null}
              </div>
              {action && <div className="flex w-full flex-wrap items-center gap-2 border-t pt-3">
                <p className="mr-auto text-sm">{t(action === 'reset' ? 'profile.resetConfirm' : 'profile.importConfirm')}</p>
                <Button size="sm" variant="outline" onClick={() => setAction(null)}>{t('agents.cancel')}</Button>
                <Button size="sm" variant="destructive" onClick={() => {
                  if (action === 'import') return importDefaults()
                  setAction(null)
                  m.reset.mutate(undefined, { onError: err })
                }}>{t(action === 'reset' ? 'profile.reset' : 'profile.import')}</Button>
              </div>}
            </div>
          )}
        </div>
      </Tabs.Root>
    </div>
  )
}

function AgentSettings({ agent }: { agent: CareAgent }) {
  const t = careAgentsI18n.useT()
  const navigate = useNavigate()
  const { update, remove } = useCareAgentMutations()
  const [name, setName] = useState(agent.name)
  const [deleting, setDeleting] = useState(false)
  return (
    <div className="space-y-5">
      <AgentPosSettings agent={agent} />
      <form className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs sm:p-6" onSubmit={e => {
        e.preventDefault()
        if (!name.trim() || update.isPending) return
        update.mutate({ id: agent.id, patch: { name: name.trim() } }, { onSuccess: () => toast.success(t('agents.saved')), onError: err })
      }}>
        <Label className="text-base font-semibold" htmlFor="agent-name">{t('grid.rename')}</Label>
        <div className="flex gap-2">
          <Input className="h-11 text-base" id="agent-name" value={name} maxLength={60} onChange={e => setName(e.target.value)} />
          <Button className="h-11 px-5" variant="outline" disabled={!name.trim() || name.trim() === agent.name || update.isPending}>{t('profile.save')}</Button>
        </div>
      </form>
      <section className="border-t pt-3">
        {deleting ? <div className="space-y-3">
          <p className="text-sm">{t('agents.removeConfirm', { name: agent.name })}</p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={remove.isPending} onClick={() => setDeleting(false)}>{t('agents.cancel')}</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(agent.id, { onSuccess: () => navigate('/care?tab=bots', { replace: true }), onError: err })}>{t('detail.delete')}</Button>
          </div>
        </div> : <Button variant="ghost" className="h-10 text-destructive" onClick={() => setDeleting(true)}><Trash2 />{t('detail.delete')}</Button>}
      </section>
    </div>
  )
}

function AgentEmailTab({ agent }: { agent: CareAgent }) {
  const t = careAgentsI18n.useT()
  const { update } = useCareAgentMutations()
  const connections = useConnections()
  const [selected, setSelected] = useState(agent.emailConnectionId)
  const accounts = (connections.data?.connections ?? []).filter(c => c.transport === 'email')
  const available = accounts.filter(c => c.enabled && c.status === 'ok' && c.allowedCount > 0)
  const missing = selected && !available.some(c => c.id === selected)
  return (
    <div className="max-w-xl space-y-4 pt-3">
      <div className="space-y-2">
        <Label htmlFor="agent-email">{t('email.sender')}</Label>
        <Select value={selected ?? 'off'} onValueChange={v => setSelected(v === 'off' ? null : v)} disabled={connections.isLoading || update.isPending}>
          <SelectTrigger id="agent-email" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="off">{t('email.off')}</SelectItem>
            {missing && <SelectItem value={selected} disabled>{t('email.unavailable')}</SelectItem>}
            {available.map(c => <SelectItem key={c.id} value={c.id}>{c.name} · {c.accountLabel}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">{t('email.hint')}</p>
      </div>
      {connections.isError && <p className="text-sm text-destructive">{connections.error.message}</p>}
      <p className="text-sm">{t('email.setup')} <Link to="/connections?category=email" className="text-primary underline">{t('email.link')}</Link></p>
      <Button disabled={update.isPending || selected === agent.emailConnectionId || !!missing} onClick={() => update.mutate(
        { id: agent.id, patch: { emailConnectionId: selected } }, { onSuccess: () => toast.success(t('agents.saved')), onError: err },
      )}>{t('profile.save')}</Button>
    </div>
  )
}

function InstructionsTab({ agentId, value, configured }: { agentId: string; value: string; configured: boolean }) {
  const t = careAgentsI18n.useT()
  const { save } = useAgentProfileMutations(agentId)
  const [v, setV] = useState(value)
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-foreground/75">{t('profile.instructionsHint')}</p>
      {!configured ? <p className="text-sm text-amber-700 dark:text-amber-400">{t('profile.needDefaults')}</p> : null}
      <Textarea maxLength={30000} aria-label="System prompt" placeholder={t('profile.example')} value={v} onChange={(e) => setV(e.target.value)} rows={24} className="min-h-64 max-h-[50vh] rounded-xl bg-background/40 px-4 py-3 font-sans text-base leading-7 md:text-[15px]" />
      <div className="flex items-center gap-3">
        <Button className="order-last ml-auto h-10 px-6" disabled={save.isPending || v === value} onClick={() => save.mutate({ instructions: v }, { onSuccess: () => toast.success(t('profile.saved')), onError: err })}>{t('profile.save')}</Button>
        <span className="text-xs text-muted-foreground">{t('profile.chars', { n: v.length.toLocaleString() })}</span>
      </div>
    </div>
  )
}

function DocsTab({ agentId, docs }: { agentId: string; docs: CareAgentDoc[] }) {
  const t = careAgentsI18n.useT()
  const { addDoc } = useAgentProfileMutations(agentId)
  const [sel, setSel] = useState<number | null>(docs[0]?.id ?? null)
  const importFile = async (file: File) => {
    if (!/\.(txt|md|markdown)$/i.test(file.name) || file.size > 1_200_000) return toast.error(t('profile.badFile'))
    try {
      const body = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (!body.trim() || body.includes('\0') || body.length > 300_000) return toast.error(t('profile.badFile'))
      const title = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 120) || t('profile.docNew')
      addDoc.mutate({ title, body }, { onSuccess: r => { setSel(r.doc.id); toast.success(t('profile.saved')) }, onError: err })
    } catch { toast.error(t('profile.badFile')) }
  }
  const cur = docs.find((d) => d.id === sel) ?? null
  useEffect(() => { if (sel === null && docs[0]) setSel(docs[0].id) }, [docs, sel])
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('profile.docsHint')}</p>
      <div className="grid gap-4 @min-[40rem]:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="space-y-1">
          {docs.length === 0 ? <p className="text-sm text-muted-foreground">{t('profile.docsEmpty')}</p> : null}
          {docs.map((d) => (
            <button
              key={d.id} type="button" onClick={() => setSel(d.id)}
              className={cn('flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted', sel === d.id && 'bg-primary/10 font-semibold text-primary')}
            >
              <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2">{d.title}</span>
                <span className="text-xs font-normal text-muted-foreground">{t('profile.chars', { n: d.body.length.toLocaleString() })}</span>
              </span>
            </button>
          ))}
          <Button
            size="sm" variant="outline" className="mt-2" disabled={addDoc.isPending}
            onClick={() => addDoc.mutate({ title: t('profile.docNew'), body: '' }, { onSuccess: (r) => setSel(r.doc.id), onError: err })}
          >
            <Plus />{t('profile.docAdd')}
          </Button>
          <div>
            <input id="sdk-doc-upload" type="file" className="sr-only" accept=".txt,.md,.markdown" disabled={addDoc.isPending}
              onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void importFile(file) }} />
            <Label htmlFor="sdk-doc-upload" className="inline-flex cursor-pointer gap-2 py-2 text-sm text-primary"><Upload className="size-4" />{t('profile.upload')}</Label>
          </div>
        </div>
        {cur ? <DocEditor key={`${cur.id}:${cur.updatedAt}`} agentId={agentId} doc={cur} onDeleted={() => setSel(null)} /> : (
          docs.length ? <p className="text-sm text-muted-foreground">{t('profile.docPick')}</p> : null
        )}
      </div>
    </div>
  )
}

function DocEditor({ agentId, doc, onDeleted }: { agentId: string; doc: CareAgentDoc; onDeleted: () => void }) {
  const t = careAgentsI18n.useT()
  const { saveDoc, removeDoc } = useAgentProfileMutations(agentId)
  const [title, setTitle] = useState(doc.title)
  const [body, setBody] = useState(doc.body)
  const [deleting, setDeleting] = useState(false)
  const dirty = title !== doc.title || body !== doc.body
  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`doc-title-${doc.id}`}>{t('profile.docTitle')}</Label>
        <Input id={`doc-title-${doc.id}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="max-w-xl" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`doc-body-${doc.id}`}>{t('profile.docBody')}</Label>
        <Textarea id={`doc-body-${doc.id}`} value={body} onChange={(e) => setBody(e.target.value)} rows={22} className="min-h-64 max-h-[50vh] rounded-xl bg-background/40 px-4 py-3 font-sans text-base leading-7 md:text-[15px]" />
      </div>
      <div className="flex items-center gap-2">
        <Button disabled={!dirty || !title.trim() || saveDoc.isPending} onClick={() => saveDoc.mutate({ id: doc.id, title: title.trim(), body }, { onSuccess: () => toast.success(t('profile.saved')), onError: err })}>{t('profile.save')}</Button>
        <span className="text-xs text-muted-foreground">{t('profile.chars', { n: body.length.toLocaleString() })}</span>
        {!deleting && <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setDeleting(true)}>
          <Trash2 />{t('profile.docDelete')}
        </Button>}
      </div>
      {deleting && <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm">{t('profile.docDeleteConfirm', { title: doc.title })}</p>
        <Button variant="outline" size="sm" disabled={removeDoc.isPending} onClick={() => setDeleting(false)}>{t('agents.cancel')}</Button>
        <Button variant="destructive" size="sm" disabled={removeDoc.isPending} onClick={() => removeDoc.mutate(doc.id, { onSuccess: onDeleted, onError: err })}>{t('profile.docDelete')}</Button>
      </div>}
    </div>
  )
}

/** Bản nháp một nhóm: danh sách giữ dạng chữ nhiều dòng để gõ thoải mái, lưu mới tách dòng. */
interface GroupDraft { id: string; label: string; categories: string; productKeywords: string; messageKeywords: string }
const toDraft = (g: CareRestrictedGroup): GroupDraft => ({ id: g.id, label: g.label, categories: g.categories.join('\n'), productKeywords: g.productKeywords.join('\n'), messageKeywords: g.messageKeywords.join('\n') })
const fromDraft = (g: GroupDraft): CareRestrictedGroup => ({ id: g.id, label: g.label.trim() || g.id, categories: lines(g.categories), productKeywords: lines(g.productKeywords), messageKeywords: lines(g.messageKeywords) })

function BlockedTab({ agentId, groups, configured }: { agentId: string; groups: CareRestrictedGroup[]; configured: boolean }) {
  const t = careAgentsI18n.useT()
  const { save } = useAgentProfileMutations(agentId)
  const [v, setV] = useState<GroupDraft[]>(() => groups.map(toDraft))
  const set = (i: number, patch: Partial<GroupDraft>) => setV(v.map((g, j) => (j === i ? { ...g, ...patch } : g)))
  const field = (i: number, key: 'categories' | 'productKeywords' | 'messageKeywords', label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`${key}-${i}`}>{label} <span className="font-normal text-muted-foreground">· {lines(v[i]![key]).length}</span></Label>
      <Textarea id={`${key}-${i}`} rows={8} value={v[i]![key]} onChange={(e) => set(i, { [key]: e.target.value })} className="max-h-80 text-sm leading-6" />
    </div>
  )
  return (
    <div className="space-y-4 pt-2">
      <p className="text-sm text-muted-foreground">{t('profile.blockedHint')}</p>
      {!configured ? <p className="text-sm text-amber-700 dark:text-amber-400">{t('profile.needDefaults')}</p> : null}
      {v.length === 0 ? <p className="text-sm text-muted-foreground">{t('profile.groupsEmpty')}</p> : null}
      {v.map((g, i) => (
        <div key={g.id} className="space-y-3 rounded-md border p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-[1_1_16rem] space-y-1.5">
              <Label htmlFor={`label-${i}`}>{t('profile.groupLabel')}</Label>
              <Input id={`label-${i}`} value={g.label} onChange={(e) => set(i, { label: e.target.value })} className="h-10 w-full" />
            </div>
            <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setV(v.filter((_, j) => j !== i))}><Trash2 />{t('profile.groupRemove')}</Button>
          </div>
          <div className="grid gap-4 @min-[43rem]:grid-cols-3">
            {field(i, 'categories', t('profile.groupCategories'))}
            {field(i, 'productKeywords', t('profile.groupProduct'))}
            {field(i, 'messageKeywords', t('profile.groupMessage'))}
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setV([...v, { id: `nhom-${Date.now().toString(36)}`, label: '', categories: '', productKeywords: '', messageKeywords: '' }])}><Plus />{t('profile.groupAdd')}</Button>
        <Button disabled={save.isPending} onClick={() => save.mutate({ restricted: v.map(fromDraft) }, { onSuccess: () => toast.success(t('profile.saved')), onError: err })}>{t('profile.save')}</Button>
      </div>
    </div>
  )
}
