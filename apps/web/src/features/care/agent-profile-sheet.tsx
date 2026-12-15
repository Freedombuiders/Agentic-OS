// Hồ sơ agent ngoài: lời dặn (system prompt phần của shop), mục kiến thức, nhóm hàng không tự chăm.
// Agent đọc lại mỗi phút qua cổng AIOS; chưa nạp thì agent dùng bộ mặc định đóng gói sẵn.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Download, FileText, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { CareAgent, CareAgentDoc, CareRestrictedGroup } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { careAgentsI18n } from '@/i18n/care-agents'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useAgentProfile, useAgentProfileMutations } from './care-api'
import { AgentRunsTab } from './agent-runs-tab'
import { AgentQuickRepliesTab } from './agent-quick-replies-tab'

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const err = (e: Error) => toast.error(e.message)

export function AgentProfileSheet({ agent, onClose }: { agent: CareAgent | null; onClose: () => void }) {
  const t = careAgentsI18n.useT()
  const locale = useLocale()
  const q = useAgentProfile(agent?.id ?? null)
  const m = useAgentProfileMutations(agent?.id ?? '')
  const p = q.data?.profile
  const at = p?.updatedAt ? new Date(p.updatedAt).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' }) : ''
  const importDefaults = () => {
    if (p?.configured && !confirm(t('profile.importConfirm'))) return
    m.importDefaults.mutate(undefined, { onSuccess: (r) => toast.success(t('profile.imported', { n: r.docs })), onError: err })
  }
  return (
    <Sheet open={!!agent} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-4xl">
        <SheetHeader className="border-b">
          <SheetTitle>{t('profile.title', { name: agent?.name ?? '' })}</SheetTitle>
          <SheetDescription>{t('profile.desc')}</SheetDescription>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {p ? <Badge variant={p.configured ? 'default' : 'outline'}>{p.configured ? t('profile.usingAios', { at }) : t('profile.usingDefault')}</Badge> : null}
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" disabled={m.importDefaults.isPending} onClick={importDefaults}><Download />{t('profile.import')}</Button>
              {p?.configured ? (
                <Button size="sm" variant="ghost" disabled={m.reset.isPending} onClick={() => { if (confirm(t('profile.resetConfirm'))) m.reset.mutate(undefined, { onError: err }) }}><RotateCcw />{t('profile.reset')}</Button>
              ) : null}
            </div>
          </div>
        </SheetHeader>
        {!q.data || !agent ? <p className="p-4 text-sm text-muted-foreground">…</p> : (
          <Tabs defaultValue="instructions" className="min-h-0 flex-1 p-4">
            <TabsList>
              <TabsTrigger value="instructions">{t('profile.tabInstructions')}</TabsTrigger>
              <TabsTrigger value="docs">{t('profile.tabDocs')} <span className="text-muted-foreground">{q.data.docs.length}</span></TabsTrigger>
              <TabsTrigger value="blocked">{t('profile.tabBlocked')} <span className="text-muted-foreground">{p?.restricted.length ?? 0}</span></TabsTrigger>
              <TabsTrigger value="qr">{t('qr.tab')}</TabsTrigger>
              <TabsTrigger value="runs">{t('runs.tab')}</TabsTrigger>
            </TabsList>
            <TabsContent value="instructions" className="min-h-0 overflow-y-auto"><InstructionsTab key={p?.updatedAt ?? 'none'} agentId={agent.id} value={p?.instructions ?? ''} configured={!!p?.configured} /></TabsContent>
            <TabsContent value="docs" className="min-h-0 overflow-y-auto"><DocsTab agentId={agent.id} docs={q.data.docs} /></TabsContent>
            <TabsContent value="qr" className="min-h-0 overflow-y-auto"><AgentQuickRepliesTab agent={agent} /></TabsContent>
            <TabsContent value="runs" className="min-h-0 overflow-y-auto"><AgentRunsTab agentId={agent.id} /></TabsContent>
            <TabsContent value="blocked" className="min-h-0 overflow-y-auto"><BlockedTab key={p?.updatedAt ?? 'none'} agentId={agent.id} groups={p?.restricted ?? []} configured={!!p?.configured} /></TabsContent>
          </Tabs>
        )}
      </SheetContent>
    </Sheet>
  )
}

function InstructionsTab({ agentId, value, configured }: { agentId: string; value: string; configured: boolean }) {
  const t = careAgentsI18n.useT()
  const { save } = useAgentProfileMutations(agentId)
  const [v, setV] = useState(value)
  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-muted-foreground">{t('profile.instructionsHint')}</p>
      {!configured ? <p className="text-sm text-amber-700 dark:text-amber-400">{t('profile.needDefaults')}</p> : null}
      <Textarea value={v} onChange={(e) => setV(e.target.value)} rows={24} className="font-mono text-[13px] leading-relaxed" />
      <div className="flex items-center gap-3">
        <Button disabled={save.isPending || v === value} onClick={() => save.mutate({ instructions: v }, { onSuccess: () => toast.success(t('profile.saved')), onError: err })}>{t('profile.save')}</Button>
        <span className="text-xs text-muted-foreground">{t('profile.chars', { n: v.length.toLocaleString() })}</span>
      </div>
    </div>
  )
}

function DocsTab({ agentId, docs }: { agentId: string; docs: CareAgentDoc[] }) {
  const t = careAgentsI18n.useT()
  const { addDoc } = useAgentProfileMutations(agentId)
  const [sel, setSel] = useState<number | null>(docs[0]?.id ?? null)
  const cur = docs.find((d) => d.id === sel) ?? null
  useEffect(() => { if (sel === null && docs[0]) setSel(docs[0].id) }, [docs, sel])
  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-muted-foreground">{t('profile.docsHint')}</p>
      <div className="grid gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="space-y-1">
          {docs.length === 0 ? <p className="text-sm text-muted-foreground">{t('profile.docsEmpty')}</p> : null}
          {docs.map((d) => (
            <button
              key={d.id} type="button" onClick={() => setSel(d.id)}
              className={cn('flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted', sel === d.id && 'bg-muted font-medium')}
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
  const dirty = title !== doc.title || body !== doc.body
  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`doc-title-${doc.id}`}>{t('profile.docTitle')}</Label>
        <Input id={`doc-title-${doc.id}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="max-w-xl" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`doc-body-${doc.id}`}>{t('profile.docBody')}</Label>
        <Textarea id={`doc-body-${doc.id}`} value={body} onChange={(e) => setBody(e.target.value)} rows={22} className="font-mono text-[13px] leading-relaxed" />
      </div>
      <div className="flex items-center gap-2">
        <Button disabled={!dirty || !title.trim() || saveDoc.isPending} onClick={() => saveDoc.mutate({ id: doc.id, title: title.trim(), body }, { onSuccess: () => toast.success(t('profile.saved')), onError: err })}>{t('profile.save')}</Button>
        <span className="text-xs text-muted-foreground">{t('profile.chars', { n: body.length.toLocaleString() })}</span>
        <Button
          variant="ghost" size="sm" className="ml-auto text-destructive" disabled={removeDoc.isPending}
          onClick={() => { if (confirm(t('profile.docDeleteConfirm', { title: doc.title }))) removeDoc.mutate(doc.id, { onSuccess: onDeleted, onError: err }) }}
        >
          <Trash2 />{t('profile.docDelete')}
        </Button>
      </div>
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
      <Textarea id={`${key}-${i}`} rows={8} value={v[i]![key]} onChange={(e) => set(i, { [key]: e.target.value })} className="text-[13px]" />
    </div>
  )
  return (
    <div className="space-y-4 pt-2">
      <p className="text-sm text-muted-foreground">{t('profile.blockedHint')}</p>
      {!configured ? <p className="text-sm text-amber-700 dark:text-amber-400">{t('profile.needDefaults')}</p> : null}
      {v.length === 0 ? <p className="text-sm text-muted-foreground">{t('profile.groupsEmpty')}</p> : null}
      {v.map((g, i) => (
        <div key={g.id} className="space-y-3 rounded-md border p-3">
          <div className="flex items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor={`label-${i}`}>{t('profile.groupLabel')}</Label>
              <Input id={`label-${i}`} value={g.label} onChange={(e) => set(i, { label: e.target.value })} className="w-80" />
            </div>
            <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setV(v.filter((_, j) => j !== i))}><Trash2 />{t('profile.groupRemove')}</Button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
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
