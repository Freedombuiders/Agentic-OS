import { useEffect, useState } from 'react'
import { Check, KeyRound, Loader2, LogIn, Pencil, RefreshCw, Search, Star, Trash2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import {
  TOOL_CLASSES, type Connection, type ConnectionPerm, type ConnectionTool, type ConnectorTemplate,
} from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { connectionsI18n } from '@/i18n/connections'
import {
  useConnectionCalls, useConnectionTools, useConnections, useRemoveConnection, useSignin, useTestConnection, useUpdateConnection,
} from './api'
import { PermBadge, PermPicker, SecretInput, StatusDot, Waiting } from './bits'
import { ServiceLogo } from './service-logo'
import { useSignInPopup } from './use-sign-in-popup'

const fmtTime = (iso: string | null, locale: Locale) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(intlLocale(locale), {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  })
}

export function ConnectionSheet({
  id, templates, onClose,
}: { id: string | null; templates: ConnectorTemplate[]; onClose: () => void }) {
  const t = connectionsI18n.useT()
  const list = useConnections()
  const conn = list.data?.connections.find((c) => c.id === id)
  const tpl = templates.find((item) => item.id === conn?.connectorId)
  return (
    <Sheet open={!!id} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-xl!">
        {conn ? (
          <Body key={conn.id} c={conn} tpl={tpl} siblings={(list.data?.connections ?? []).filter((x) => x.connectorId && x.connectorId === conn.connectorId).length} onGone={onClose} />
        ) : (
          <SheetHeader><SheetTitle>{t('sheet.connection')}</SheetTitle><SheetDescription>{t('sheet.loading')}</SheetDescription></SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Body({ c, tpl, siblings, onGone }: { c: Connection; tpl?: ConnectorTemplate; siblings: number; onGone: () => void }) {
  const t = connectionsI18n.useT()
  return (
    <>
      <SheetHeader className="border-b">
        <div className="flex items-center gap-3 pr-8">
          <ServiceLogo domain={tpl?.domain} color={tpl?.color} name={c.name} size={44} />
          <div className="min-w-0 text-left">
            <SheetTitle className="truncate">{c.name}</SheetTitle>
            <SheetDescription className="truncate">{c.accountLabel ?? c.url ?? c.command ?? ''}</SheetDescription>
          </div>
        </div>
      </SheetHeader>
      <Tabs defaultValue="overview" className="min-h-0 flex-1 p-4">
        <TabsList>
          <TabsTrigger value="overview">{t('sheet.tabOverview')}</TabsTrigger>
          <TabsTrigger value="tools">{t('sheet.tabTools')}</TabsTrigger>
          <TabsTrigger value="calls">{t('sheet.tabLog')}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4"><Overview c={c} tpl={tpl} siblings={siblings} onGone={onGone} /></TabsContent>
        <TabsContent value="tools" className="mt-4"><ToolsTab c={c} /></TabsContent>
        <TabsContent value="calls" className="mt-4"><CallsTab c={c} /></TabsContent>
      </Tabs>
    </>
  )
}

function Overview({ c, tpl, siblings, onGone }: { c: Connection; tpl?: ConnectorTemplate; siblings: number; onGone: () => void }) {
  const locale = useLocale()
  const t = connectionsI18n.useT()
  const update = useUpdateConnection()
  const test = useTestConnection()
  const remove = useRemoveConnection()
  const signin = useSignin()
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(c.name)
  const [perm, setPerm] = useState<ConnectionPerm>(c.perm)
  const [confirmed, setConfirmed] = useState(false)
  const [rekey, setRekey] = useState(false)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [confirmDel, setConfirmDel] = useState(false)
  const popup = useSignInPopup(() => toast.success(t('toast.connected')))
  useEffect(() => () => popup.reset(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (input: Parameters<typeof update.mutate>[0]['input'], ok?: string) =>
    update.mutate({ id: c.id, input }, { onSuccess: () => ok && toast.success(ok), onError: (e) => toast.error(e.message) })
  const permDirty = perm !== c.perm
  const permBlocked = perm === 'full' && !confirmed
  const fieldDefs = tpl?.auth.fields ?? []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusDot status={c.status} />
        <PermBadge perm={c.perm} />
        <span className="text-xs text-muted-foreground">{t('sheet.checkedAt', { time: fmtTime(c.checkedAt, locale) })}</span>
      </div>

      {c.lastError ? <Alert variant="destructive"><TriangleAlert aria-hidden /><AlertDescription>{c.lastError}</AlertDescription></Alert> : null}

      <div className="space-y-1.5">
        <Label htmlFor="rn">{t('sheet.name')}</Label>
        {renaming ? (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { patch({ name: name.trim() }); setRenaming(false) } }}>
            <Input id="rn" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <Button type="submit" size="icon" aria-label={t('sheet.saveNameAria')}><Check aria-hidden /></Button>
          </form>
        ) : (
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium">{c.name}</span>
            <Button variant="ghost" size="icon-sm" aria-label={t('sheet.renameAria')} onClick={() => setRenaming(true)}><Pencil aria-hidden /></Button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <div><Label htmlFor="en">{t('sheet.botsCanUse')}</Label><p className="text-xs text-muted-foreground">{t('sheet.botsCanUseHint')}</p></div>
        <Switch id="en" checked={c.enabled} onCheckedChange={(v) => patch({ enabled: v })} />
      </div>

      <div className="space-y-2">
        <Label>{t('connect.botPerm')}</Label>
        <PermPicker value={perm} onChange={setPerm} risk={tpl?.risk} confirmed={confirmed} onConfirmedChange={setConfirmed} />
        {permDirty ? (
          <Button size="sm" disabled={permBlocked || update.isPending} onClick={() => patch({ perm }, t('sheet.permChanged'))}>{t('sheet.savePerm')}</Button>
        ) : null}
      </div>

      {siblings > 1 ? (
        <Button variant="outline" size="sm" disabled={c.isDefault} onClick={() => patch({ isDefault: true }, t('sheet.setDefaultToast'))}>
          <Star aria-hidden />{c.isDefault ? t('sheet.defaultAccount') : t('sheet.makeDefault')}
        </Button>
      ) : null}

      {rekey ? (
        <div className="space-y-3 rounded-lg border p-3">
          {fieldDefs.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`k-${f.key}`}>{f.label}</Label>
              <SecretInput
                id={`k-${f.key}`} value={fields[f.key] ?? ''} secret={f.secret ?? true}
                placeholder={c.savedFields.includes(f.key) ? t('sheet.savedKeepPlaceholder') : f.placeholder}
                onChange={(v) => setFields((p) => ({ ...p, [f.key]: v }))}
              />
            </div>
          ))}
          <div className="flex gap-2">
            <Button size="sm" disabled={update.isPending} onClick={() => {
              const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.trim()))
              update.mutate({ id: c.id, input: { fields: clean } }, {
                onSuccess: () => { toast.success(t('sheet.newKeySaved')); setRekey(false); setFields({}); test.mutate(c.id) },
                onError: (e) => toast.error(e.message),
              })
            }}>{t('sheet.saveKey')}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setRekey(false); setFields({}) }}>{t('sheet.cancel')}</Button>
          </div>
        </div>
      ) : null}

      {popup.state === 'waiting' || popup.state === 'failed' ? (
        <Waiting blockedUrl={popup.blockedUrl} failed={popup.state === 'failed'} onRetry={popup.reset} />
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={test.isPending} onClick={() => test.mutate(c.id, { onSuccess: (r) => toast.success(r.message), onError: (e) => toast.error(e.message) })}>
          {test.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}{t('sheet.testConn')}
        </Button>
        {c.authType === 'oauth' ? (
          <Button variant="outline" size="sm" disabled={signin.isPending || popup.state === 'waiting'} onClick={() => signin.mutate(c.id, { onSuccess: (r) => popup.start(c.id, r.url), onError: (e) => toast.error(e.message) })}>
            <LogIn aria-hidden />{t('card.signInAgain')}
          </Button>
        ) : null}
        {c.authType === 'apikey' && fieldDefs.length && !rekey ? (
          <Button variant="outline" size="sm" onClick={() => setRekey(true)}><KeyRound aria-hidden />{t('sheet.changeKey')}</Button>
        ) : null}
        <Button variant="outline" size="sm" className="text-destructive" onClick={() => setConfirmDel(true)}><Trash2 aria-hidden />{t('sheet.deleteConn')}</Button>
      </div>

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('sheet.deleteTitle', { name: c.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('sheet.deleteDesc', { name: c.name })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('sheet.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate(c.id, { onSuccess: () => { toast.success(t('sheet.deletedToast')); onGone() }, onError: (e) => toast.error(e.message) })}>{t('sheet.deleteBtn')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ToolsTab({ c }: { c: Connection }) {
  const tr = connectionsI18n.useT()
  const q = useConnectionTools(c.id)
  const update = useUpdateConnection()
  const [search, setSearch] = useState('')
  if (q.isLoading) return <Skeleton className="h-40 w-full" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{(q.error as Error).message}</AlertDescription></Alert>
  const tools = q.data?.tools ?? []
  if (!tools.length) return <p className="text-sm text-muted-foreground">{tr('tools.empty')}</p>
  const needle = search.trim().toLowerCase()
  const shown = needle ? tools.filter((t) => `${t.name} ${t.description ?? ''}`.toLowerCase().includes(needle)) : tools

  function toggle(t: ConnectionTool, allow: boolean) {
    const set = new Set(c.blockedTools)
    if (allow) set.delete(t.name); else set.add(t.name)
    update.mutate({ id: c.id, input: { blockedTools: [...set] } }, { onError: (e) => toast.error(e.message) })
  }

  return (
    <div className="space-y-4">
      {tools.length > 15 ? (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('tools.searchPlaceholder')} className="pl-8" />
        </div>
      ) : null}
      {TOOL_CLASSES.map((cls) => {
        const rows = shown.filter((t) => t.cls === cls)
        if (!rows.length) return null
        return (
          <section key={cls} className="space-y-1.5">
            <h3 className="text-sm font-medium">{tr(`toolClass.${cls}`)} <span className="font-normal text-muted-foreground">({rows.length})</span></h3>
            <ul className="divide-y rounded-lg border">
              {rows.map((t) => {
                const isAllowed = !t.blocked && t.allowed
                const stateLabel = t.blocked ? tr('tools.blockedByYou') : !t.allowed ? tr('tools.blockedByPerm') : tr('tools.allowed')
                const permBlock = !t.allowed && !t.blocked
                return (
                  <li key={t.name} className="flex items-start gap-3 p-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="break-all font-mono text-xs font-medium">{t.name}</p>
                      {t.description ? <p className="line-clamp-2 text-xs text-muted-foreground">{t.description}</p> : null}
                      <Badge variant={isAllowed ? 'secondary' : 'outline'}>{stateLabel}</Badge>
                    </div>
                    <Switch
                      checked={!t.blocked} disabled={update.isPending} aria-label={tr('tools.toggleAria', { name: t.name })}
                      title={permBlock ? tr('tools.blockedByPermTitle') : undefined}
                      onCheckedChange={(v) => toggle(t, v)}
                    />
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function CallsTab({ c }: { c: Connection }) {
  const locale = useLocale()
  const t = connectionsI18n.useT()
  const q = useConnectionCalls(c.id)
  if (q.isLoading) return <Skeleton className="h-40 w-full" />
  const calls = q.data?.calls ?? []
  if (!calls.length) return <p className="text-sm text-muted-foreground">{t('calls.empty')}</p>
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('calls.colWhen')}</TableHead>
            <TableHead>{t('calls.colTools')}</TableHead>
            <TableHead>{t('calls.colClass')}</TableHead>
            <TableHead>{t('calls.colResult')}</TableHead>
            <TableHead className="text-right">{t('calls.colMs')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {calls.map((x) => (
            <TableRow key={x.id}>
              <TableCell className="whitespace-nowrap text-xs">{fmtTime(x.at, locale)}</TableCell>
              <TableCell className="max-w-40 break-all font-mono text-xs">{x.tool}</TableCell>
              <TableCell className="text-xs">{t(`toolClass.${x.cls}`)}</TableCell>
              <TableCell>
                <Badge variant={!x.allowed || !x.ok ? 'destructive' : 'secondary'}>
                  {!x.allowed ? t('calls.blocked') : x.ok ? t('calls.success') : t('calls.error')}
                </Badge>
                {x.error ? <p className="mt-1 max-w-48 text-xs text-muted-foreground">{x.error}</p> : null}
              </TableCell>
              <TableCell className="text-right text-xs">{x.ms}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
