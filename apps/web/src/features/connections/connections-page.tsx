import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChannelLogo } from './channel-logo'
import { Link2, Loader2, Pencil, Plug, Plus, Search, TriangleAlert, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { CONNECTOR_CATEGORIES, type Connection, type ConnectorCategory, type ConnectorTemplate } from '@aios/shared'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Page, PageTitle } from '@/components/page-header'
import { useSystemSummary, type ServiceRow } from '@/lib/system-summary'
import { cn } from '@/lib/utils'
import { connectionsI18n } from '@/i18n/connections'
import { connApi, useCatalog, useConnections, useRemoveConnection, useSignin, useTestConnection } from './api'
import { AddByLinkDialog } from './add-by-link-dialog'
import { AuthBadge, PermBadge, StatusDot } from './bits'
import { ConnectDialog } from './connect-dialog'
import { ConnectionSheet } from './connection-sheet'
import { ServiceLogo } from './service-logo'
import { useSignInPopup } from './use-sign-in-popup'
import { useQueryClient } from '@tanstack/react-query'

const CARD = 'rounded-[14px] border bg-card shadow-xs'
const STATE_DOT = { ok: 'bg-emerald-500', warn: 'bg-amber-500', off: 'bg-zinc-400' } as const

export function ConnectionsPage() {
  const t = connectionsI18n.useT()
  const conns = useConnections()
  const catalog = useCatalog()
  const summary = useSystemSummary()
  const qc = useQueryClient()
  const [linkOpen, setLinkOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  const [connecting, setConnecting] = useState<ConnectorTemplate | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState<Connection | null>(null)
  const [checking, setChecking] = useState(false)
  const remove = useRemoveConnection()
  const templates = useMemo(() => catalog.data?.connectors ?? [], [catalog.data])
  const list = conns.data?.connections ?? []
  const requested = templates.find((t) => t.id === params.get('connect') && t.status === 'ready')
  function closeConnect() {
    setConnecting(null)
    if (params.has('connect')) {
      const next = new URLSearchParams(params)
      next.delete('connect')
      setParams(next, { replace: true })
    }
  }
  const channels = summary.services.filter((s) => !s.id.startsWith('conn:'))

  async function checkAll() {
    setChecking(true)
    try {
      for (const c of list.filter((x) => x.enabled)) await connApi.test(c.id).catch(() => null)
      await qc.invalidateQueries({ queryKey: ['connections'] })
      toast.success(t('page.checkedAllToast'))
    } finally { setChecking(false) }
  }

  return (
    <Page>
      <PageTitle
        title={t('page.title')}
        description={t('page.desc')}
        actions={
          <>
            <Button size="sm" variant="outline" className="h-8" onClick={checkAll} disabled={checking || !list.length}>
              {checking ? <Loader2 className="animate-spin" aria-hidden /> : null}{t('page.checkAll')}
            </Button>
            <Button size="sm" className="h-8" onClick={() => setLinkOpen(true)}><Plus aria-hidden />{t('page.addConnection')}</Button>
          </>
        }
      />

      <div className={cn(CARD, 'flex flex-wrap items-center gap-x-4 gap-y-1 px-3.5 py-2')}>
        <p className="text-[13.5px] font-semibold">{t('summary.connectedOf', { connected: summary.connected, total: summary.total })}</p>
        <p className="text-xs text-muted-foreground">
          {summary.needsAttention.length
            ? t(summary.needsAttention.length === 1 ? 'summary.needsYouOne' : 'summary.needsYouMany', { n: summary.needsAttention.length })
            : t('summary.allRunning')}
        </p>
      </div>

      {conns.data?.genbotLinked === false ? (
        <Alert>
          <TriangleAlert aria-hidden />
          <AlertDescription>
            {t('mcp.notLinked')}{' '}
            <Link to="/settings?tab=engine" className="underline">{t('mcp.openSettings')}</Link>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-start gap-[22px]">
        <div className="flex min-w-0 flex-[2_1_540px] flex-col gap-[22px]">
          <Section title={t('engine.title')} sub={t('engine.sub')}>
            <div className={cn(CARD, 'flex items-center gap-3.5 p-4')}>
              <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-ink-tile text-sm font-semibold text-white">G</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">GenBot</p>
                <p className="text-sm text-muted-foreground">
                  {summary.genbot.checking
                    ? t('engine.checking')
                    : summary.genbot.ok
                      ? t(summary.genbot.bots === 1 ? 'engine.okOne' : 'engine.okMany', { n: summary.genbot.bots })
                      : t('engine.unreachable')}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className={cn('size-2 rounded-full', summary.genbot.ok ? 'bg-emerald-500' : 'bg-zinc-400')} aria-hidden />
                {summary.genbot.ok ? t('engine.connected') : t('engine.off')}
              </span>
              <Button size="sm" variant="outline" asChild><Link to="/settings?tab=engine">{t('action.manage')}</Link></Button>
            </div>
          </Section>

          <Section title={t('hub.title')} sub={t('hub.sub')}>
            {conns.isLoading ? (
              <div className="grid gap-3 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-32" />)}</div>
            ) : conns.error ? (
              <Alert variant="destructive"><TriangleAlert aria-hidden /><AlertDescription>{(conns.error as Error).message}</AlertDescription></Alert>
            ) : list.length ? (
              <ConnectedGrid list={list} templates={templates} onOpen={setSheetId} onDisconnect={setDisconnecting} />
            ) : (
              <div className={cn(CARD, 'flex flex-col items-center gap-2 border-dashed px-4 py-8 text-center')}>
                <Plug className="size-8 text-muted-foreground" aria-hidden />
                <p className="font-medium">{t('hub.emptyTitle')}</p>
                <p className="text-sm text-muted-foreground">{t('hub.emptyDesc')}</p>
              </div>
            )}
          </Section>

          <Section title={t('channels.title')} sub={t('channels.sub')}>
            {channels.length ? (
              <div className={cn(CARD, 'divide-y')}>{channels.map((s) => <ChannelRow key={s.id} s={s} />)}</div>
            ) : (
              <div className={cn(CARD, 'border-dashed px-4 py-6 text-center text-sm text-muted-foreground')}>
                {t('channels.emptyPrefix')}<Link to="/settings?tab=integrations" className="underline">{t('channels.emptyLink')}</Link>{t('channels.emptySuffix')}
              </div>
            )}
          </Section>

          <Catalog templates={templates} loading={catalog.isLoading} error={catalog.error as Error | null} list={list} onConnect={setConnecting} onLink={() => setLinkOpen(true)} />
        </div>

        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-[14px]">
          {summary.needsAttention.length ? (
            <div className="rounded-[14px] border border-warn-border bg-warn p-4 text-warn-foreground">
              <p className="mb-2 text-sm font-semibold">{t('sidebar.needsYou')}</p>
              <ul className="space-y-2">
                {summary.needsAttention.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0">{s.name} <span className="opacity-75">· {s.detail}</span></span>
                    {s.id.startsWith('conn:') ? (
                      <Button size="sm" variant="outline" className="shrink-0 bg-card text-foreground" onClick={() => setSheetId(s.id.slice(5))}>
                        {t('action.fix')}
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" className="shrink-0 bg-card text-foreground" asChild>
                        <Link to={s.to}>{t('action.fix')}</Link>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className={cn(CARD, 'p-4')}>
            <p className="mb-1.5 text-sm font-semibold">{t('sidebar.keysTitle')}</p>
            <p className="text-sm text-muted-foreground">{t('sidebar.keysDesc')}</p>
          </div>
          <div className={cn(CARD, 'p-4')}>
            <p className="mb-1.5 text-sm font-semibold">{t('sidebar.freeTitle')}</p>
            <p className="text-sm text-muted-foreground">{t('sidebar.freeDesc')}</p>
          </div>
        </div>
      </div>

      <AddByLinkDialog open={linkOpen} onOpenChange={setLinkOpen} />
      <ConnectDialog template={connecting ?? requested ?? null} onClose={closeConnect} />
      <ConnectionSheet id={sheetId} templates={templates} onClose={() => setSheetId(null)} />
      <AlertDialog open={!!disconnecting} onOpenChange={(o) => { if (!o) setDisconnecting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('sheet.deleteTitle', { name: disconnecting?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('sheet.deleteDesc', { name: disconnecting?.name ?? '' })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('sheet.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={() => {
                if (!disconnecting) return
                const targetId = disconnecting.id
                remove.mutate(targetId, {
                  onSuccess: () => {
                    toast.success(t('sheet.deletedToast'))
                    if (sheetId === targetId) setSheetId(null)
                    setDisconnecting(null)
                  },
                  onError: (e) => toast.error(e.message),
                })
              }}
            >
              {t('sheet.deleteBtn')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  )
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
      </div>
      {children}
    </section>
  )
}

function ChannelRow({ s }: { s: ServiceRow }) {
  const t = connectionsI18n.useT()
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <ChannelLogo id={s.id} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{s.name}</p>
        <p className="truncate text-xs text-muted-foreground">{s.detail}</p>
      </div>
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className={cn('size-2 rounded-full', STATE_DOT[s.state])} aria-hidden />{t(`state.${s.state}`)}
      </span>
      <Button size="sm" variant="outline" asChild><Link to={s.to}>{s.state === 'ok' ? t('action.manage') : t('action.fix')}</Link></Button>
    </div>
  )
}

function ConnectedGrid({
  list, templates, onOpen, onDisconnect,
}: { list: Connection[]; templates: ConnectorTemplate[]; onOpen: (id: string) => void; onDisconnect: (c: Connection) => void }) {
  // Same service sits side by side.
  const sorted = useMemo(() => [...list].sort((a, b) => (a.connectorId ?? '~').localeCompare(b.connectorId ?? '~') || a.name.localeCompare(b.name)), [list])
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {sorted.map((c) => (
        <ConnectionCard
          key={c.id}
          c={c}
          tpl={templates.find((t) => t.id === c.connectorId)}
          onOpen={() => onOpen(c.id)}
          onDisconnect={() => onDisconnect(c)}
        />
      ))}
    </div>
  )
}

function ConnectionCard({
  c, tpl, onOpen, onDisconnect,
}: { c: Connection; tpl?: ConnectorTemplate; onOpen: () => void; onDisconnect: () => void }) {
  const t = connectionsI18n.useT()
  const signin = useSignin()
  const test = useTestConnection()
  const popup = useSignInPopup(() => toast.success(t('toast.connected')))
  return (
    <div
      role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}
      className={cn(CARD, 'flex h-full cursor-pointer flex-col p-0 transition-colors hover:bg-muted/40', !c.enabled && 'opacity-70')}
    >
      <div className="flex-1 space-y-3 p-4">
        <div className="flex items-center gap-3">
          <ServiceLogo domain={tpl?.domain} color={tpl?.color} name={c.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{c.name}</p>
            {c.accountLabel && <p className="truncate text-xs text-muted-foreground">{c.accountLabel}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <StatusDot status={c.enabled ? c.status : 'disabled'} />
          <PermBadge perm={c.perm} />
        </div>
        <p className="text-xs text-muted-foreground">
          {c.status === 'needs_signin' && c.toolCount === 0
            ? t('card.signinToUse')
            : t('card.toolsAvailable', { allowed: c.allowedCount, total: c.toolCount })}
        </p>
        {c.status === 'needs_signin' ? (
          <Button
            size="sm" className="w-full" disabled={signin.isPending || popup.state === 'waiting'}
            onClick={(e) => { e.stopPropagation(); signin.mutate(c.id, { onSuccess: (r) => popup.start(c.id, r.url), onError: (er) => toast.error(er.message) }) }}
          >
            {popup.state === 'waiting' ? <><Loader2 className="animate-spin" aria-hidden />{t('card.waitingSignin')}</> : t('card.signInAgain')}
          </Button>
        ) : null}
        {c.status === 'error' ? (
          <div className="space-y-1.5">
            {c.lastError ? <p className="line-clamp-1 text-xs text-amber-600 dark:text-amber-400">{c.lastError}</p> : null}
            <Button
              size="sm" variant="outline" className="w-full" disabled={test.isPending}
              onClick={(e) => { e.stopPropagation(); test.mutate(c.id, { onSuccess: (r) => toast.success(r.message), onError: (er) => toast.error(er.message) }) }}
            >
              {test.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}{t('card.checkAgain')}
            </Button>
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5">
        <Button
          type="button" size="sm" variant="outline" aria-label={t('card.editAria', { name: c.name })}
          onClick={(e) => { e.stopPropagation(); onOpen() }}
        >
          <Pencil aria-hidden />{t('card.edit')}
        </Button>
        <Button
          type="button" size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={t('card.disconnectAria', { name: c.name })}
          onClick={(e) => { e.stopPropagation(); onDisconnect() }}
        >
          <Unlink aria-hidden />{t('card.disconnect')}
        </Button>
      </div>
    </div>
  )
}

function Catalog({
  templates, loading, error, list, onConnect, onLink,
}: { templates: ConnectorTemplate[]; loading: boolean; error: Error | null; list: Connection[]; onConnect: (t: ConnectorTemplate) => void; onLink: () => void }) {
  const tr = connectionsI18n.useT()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<ConnectorCategory | 'all'>('all')
  const cats = CONNECTOR_CATEGORIES.filter((k) => templates.some((t) => t.category === k))
  const needle = q.trim().toLowerCase()
  const shown = templates.filter((t) => (cat === 'all' || t.category === cat) && (!needle || `${t.name} ${t.tagline}`.toLowerCase().includes(needle)))
  const has = (id: string) => list.some((c) => c.connectorId === id)

  return (
    <Section title={tr('catalog.title')} sub={tr('catalog.sub')}>
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('catalog.searchPlaceholder')} className="pl-8" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(['all', ...cats] as const).map((k) => (
          <Button key={k} size="sm" variant={cat === k ? 'default' : 'outline'} className="rounded-full" onClick={() => setCat(k)}>
            {tr(`cat.${k}`)}
          </Button>
        ))}
      </div>
      {error ? <Alert variant="destructive"><TriangleAlert aria-hidden /><AlertDescription>{error.message}</AlertDescription></Alert> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {loading ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />) : null}
        {shown.map((t) => (
          <div key={t.id} className={cn(CARD, 'flex h-full flex-col gap-3 p-4')}>
            <div className="contents">
              <div className="flex items-center gap-3">
                <ServiceLogo domain={t.domain} color={t.color} name={t.name} />
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <p className="truncate font-medium">{t.name}</p>
                  {t.status === 'beta' ? <Badge variant="outline">{tr('catalog.beta')}</Badge> : null}
                </div>
              </div>
              <p className="line-clamp-2 text-sm text-muted-foreground">{t.tagline}</p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                <AuthBadge t={t} />
                <Button size="sm" variant={has(t.id) ? 'outline' : 'default'} onClick={() => onConnect(t)}>
                  {has(t.id) ? <><Plus aria-hidden />{tr('catalog.addAccount')}</> : tr('catalog.connect')}
                </Button>
              </div>
            </div>
          </div>
        ))}
        {!loading ? (
          <button
            type="button" onClick={onLink}
            className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed p-4 text-center text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            <Link2 className="size-6" aria-hidden />
            <span className="font-medium">{tr('catalog.addByLink')}</span>
            <span className="text-xs">{tr('catalog.addByLinkSub')}</span>
          </button>
        ) : null}
      </div>
    </Section>
  )
}
