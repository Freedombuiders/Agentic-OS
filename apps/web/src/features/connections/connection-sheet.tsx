import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Check, KeyRound, Loader2, LogIn, Pencil, RefreshCw, Search, Settings2, Star, TriangleAlert, Unlink, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  splitCommand, TOOL_CLASSES, type Connection, type ConnectionPerm, type ConnectionTool, type ConnectionUpdateInput, type ConnectorTemplate,
} from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
  connApi, useConnectionCalls, useConnectionTools, useConnections, useRemoveConnection, useSignin, useTestConnection, useUpdateConnection,
} from './api'
import { fromKeyValueRows, KeyValueRows, PermBadge, PermPicker, SecretInput, StatusDot, Waiting, type KeyValueRow } from './bits'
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
  const [draftPerm, setDraftPerm] = useState<ConnectionPerm | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [rekey, setRekey] = useState(false)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [editConfig, setEditConfig] = useState(false)
  const [url, setUrl] = useState(c.url ?? '')
  const [apiKey, setApiKey] = useState('')
  const [clearKey, setClearKey] = useState(false)
  const [command, setCommand] = useState(c.command ?? '')
  const [argsText, setArgsText] = useState(c.args.join(' '))
  const [headers, setHeaders] = useState<KeyValueRow[]>([])
  const [env, setEnv] = useState<KeyValueRow[]>([])
  const [confirmDel, setConfirmDel] = useState(false)
  const popup = useSignInPopup(() => toast.success(t('toast.connected')))
  useEffect(() => () => popup.reset(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (input: ConnectionUpdateInput, ok?: string, onOk?: () => void) =>
    update.mutate({ id: c.id, input }, { onSuccess: () => { if (ok) toast.success(ok); onOk?.() }, onError: (e) => toast.error(e.message) })
  const perm = draftPerm ?? c.perm
  const permDirty = perm !== c.perm
  const permBlocked = perm === 'full' && !confirmed
  const fieldDefs = tpl?.auth.fields ?? []
  const savedHeaderKeys = new Set(c.savedFields.filter((f) => f.startsWith('header:')).map((f) => f.slice(7)))
  const savedEnvKeys = new Set(c.savedFields.filter((f) => f.startsWith('env:')).map((f) => f.slice(4)))
  const hasSavedApiKey = c.savedFields.includes('apiKey')

  function openEditConfig() {
    setUrl(c.url ?? '')
    setApiKey('')
    setClearKey(false)
    setCommand(c.command ?? '')
    setArgsText(c.args.join(' '))
    setHeaders([...savedHeaderKeys].map((k) => ({ k, v: '' })))
    setEnv([...savedEnvKeys].map((k) => ({ k, v: '' })))
    setEditConfig(true)
  }

  function saveCustomConfig(e: React.FormEvent) {
    e.preventDefault()
    const input: ConnectionUpdateInput = c.transport === 'stdio'
      ? { command: command.trim(), args: splitCommand(argsText), env: fromKeyValueRows(env) }
      : {
          url: url.trim(),
          headers: fromKeyValueRows(headers),
          ...(clearKey ? { apiKey: '' } : apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        }
    update.mutate(
      { id: c.id, input },
      {
        onSuccess: () => {
          toast.success(t('sheet.configSaved'))
          setEditConfig(false)
          setApiKey('')
          setClearKey(false)
        },
        onError: (er) => toast.error(er.message),
      },
    )
  }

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
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) { patch({ name: name.trim() }); setRenaming(false) }
            }}
          >
            <Input
              id="rn" value={name} onChange={(e) => setName(e.target.value)} autoFocus
              onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) { setRenaming(false); setName(c.name) } }}
            />
            <Button type="submit" size="icon" aria-label={t('sheet.saveNameAria')}><Check aria-hidden /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label={t('sheet.cancel')} onClick={() => { setRenaming(false); setName(c.name) }}><X aria-hidden /></Button>
          </form>
        ) : (
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium">{c.name}</span>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t('sheet.renameAria')} onClick={() => { setName(c.name); setRenaming(true) }}><Pencil aria-hidden /></Button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <div><Label htmlFor="en">{t('sheet.botsCanUse')}</Label><p className="text-xs text-muted-foreground">{t('sheet.botsCanUseHint')}</p></div>
        <Switch id="en" checked={c.enabled} onCheckedChange={(v) => patch({ enabled: v })} />
      </div>

      <div className="space-y-2">
        <Label>{t('connect.botPerm')}</Label>
        <PermPicker value={perm} onChange={(p) => setDraftPerm(p === c.perm ? null : p)} risk={tpl?.risk} confirmed={confirmed} onConfirmedChange={setConfirmed} />
        {permDirty ? (
          <Button size="sm" disabled={permBlocked || update.isPending} onClick={() => patch({ perm }, t('sheet.permChanged'), () => { setDraftPerm(null); setConfirmed(false) })}>{t('sheet.savePerm')}</Button>
        ) : null}
      </div>

      {c.transport === 'email' && <TestEmail c={c} />}

      {siblings > 1 ? (
        <Button variant="outline" size="sm" disabled={c.isDefault} onClick={() => patch({ isDefault: true }, t('sheet.setDefaultToast'))}>
          <Star aria-hidden />{c.isDefault ? t('sheet.defaultAccount') : t('sheet.makeDefault')}
        </Button>
      ) : null}

      {rekey ? (
        <form
          className="space-y-3 rounded-lg border p-3"
          onSubmit={(e) => {
            e.preventDefault()
            const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.trim()))
            update.mutate({ id: c.id, input: { fields: clean } }, {
              onSuccess: () => { toast.success(t(c.transport === 'email' ? 'sheet.configSaved' : 'sheet.newKeySaved')); setRekey(false); setFields({}) },
              onError: (er) => toast.error(er.message),
            })
          }}
        >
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
            <Button type="submit" size="sm" disabled={update.isPending}>
              {update.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}{t(c.transport === 'email' ? 'sheet.saveConfig' : 'sheet.saveKey')}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setRekey(false); setFields({}) }}>{t('sheet.cancel')}</Button>
          </div>
        </form>
      ) : null}

      {editConfig && !tpl ? (
        <form className="space-y-3 rounded-lg border p-3" onSubmit={saveCustomConfig}>
          {c.transport === 'stdio' ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="ed-cmd">{t('link.command')}</Label>
                <Input id="ed-cmd" value={command} onChange={(e) => setCommand(e.target.value)} spellCheck={false} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ed-args">{t('link.args')}</Label>
                <Input id="ed-args" value={argsText} onChange={(e) => setArgsText(e.target.value)} spellCheck={false} />
              </div>
              <KeyValueRows label={t('link.envVars')} rows={env} onChange={setEnv} nameLabel={t('link.varName')} savedKeys={savedEnvKeys} />
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="ed-url">{t('link.url')}</Label>
                <Input id="ed-url" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} required />
              </div>
              {c.authType !== 'oauth' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="ed-key">{t('link.apiKey')}</Label>
                  <SecretInput
                    id="ed-key" value={apiKey} onChange={(v) => { setApiKey(v); if (v) setClearKey(false) }}
                    placeholder={hasSavedApiKey ? t('sheet.savedKeepPlaceholder') : t('link.bearerHint')}
                  />
                  {hasSavedApiKey ? (
                    <div className="flex items-center gap-2 pt-0.5">
                      <Checkbox id="ed-clear-key" checked={clearKey} onCheckedChange={(v) => { setClearKey(v === true); if (v === true) setApiKey('') }} />
                      <Label htmlFor="ed-clear-key" className="text-xs font-normal text-muted-foreground">{t('sheet.clearKey')}</Label>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <KeyValueRows label={t('link.header')} rows={headers} onChange={setHeaders} nameLabel={t('link.headerName')} suggest savedKeys={savedHeaderKeys} />
            </>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={update.isPending}>
              {update.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}{t('sheet.saveConfig')}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditConfig(false)}>{t('sheet.cancel')}</Button>
          </div>
        </form>
      ) : null}

      {popup.state === 'waiting' || popup.state === 'failed' ? (
        <Waiting blockedUrl={popup.blockedUrl} failed={popup.state === 'failed'} onRetry={popup.reset} />
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={test.isPending} onClick={() => test.mutate(c.id, { onSuccess: (r) => toast.success(r.message), onError: (e) => toast.error(e.message) })}>
          {test.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}{t('sheet.testConn')}
        </Button>
        {c.authType === 'oauth' ? (
          <Button type="button" variant="outline" size="sm" disabled={signin.isPending || popup.state === 'waiting'} onClick={() => signin.mutate(c.id, { onSuccess: (r) => popup.start(c.id, r.url), onError: (e) => toast.error(e.message) })}>
            <LogIn aria-hidden />{t('card.signInAgain')}
          </Button>
        ) : null}
        {fieldDefs.length && !rekey ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setRekey(true)}><KeyRound aria-hidden />{c.transport === 'email' ? t('sheet.editConfig') : t('sheet.changeKey')}</Button>
        ) : null}
        {!tpl && !editConfig ? (
          <Button type="button" variant="outline" size="sm" onClick={openEditConfig}><Settings2 aria-hidden />{t('sheet.editConfig')}</Button>
        ) : null}
        <Button type="button" variant="outline" size="sm" className="text-destructive" onClick={() => setConfirmDel(true)}><Unlink aria-hidden />{t('sheet.deleteConn')}</Button>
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

function TestEmail({ c }: { c: Connection }) {
  const t = connectionsI18n.useT()
  const qc = useQueryClient()
  const [to, setTo] = useState('')
  const test = useMutation({
    mutationFn: () => connApi.testEmail(c.id, to.trim()),
    onSuccess: () => { toast.success(t('email.accepted')); setTo('') },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ['connections', 'calls', c.id] }),
    retry: false,
  })
  const ready = c.enabled && c.status === 'ok' && c.allowedCount > 0
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <Label htmlFor="test-email">{t('email.testTitle')}</Label>
      <p className="text-xs text-muted-foreground">{ready ? t('email.testHint') : t('email.needFull')}</p>
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (ready && !test.isPending) test.mutate() }}>
        <Input id="test-email" className="min-w-40 flex-1" type="email" placeholder="you@example.com" required value={to}
          disabled={!ready || test.isPending} onChange={e => setTo(e.target.value)} />
        <Button type="submit" disabled={!ready || !to.trim() || test.isPending}>
          {test.isPending && <Loader2 className="animate-spin" />}{t('email.sendTest')}
        </Button>
      </form>
      <Link className="text-sm text-primary underline" to="/care?tab=bots">{t('email.assign')}</Link>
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
              <TableCell className="max-w-40 break-all font-mono text-xs">{x.tool}
                {c.transport === 'email' && <p className="text-muted-foreground">{x.by === 'bot' ? 'GenBot' : x.by}</p>}
              </TableCell>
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
