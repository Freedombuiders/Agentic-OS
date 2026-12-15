import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { careAgentsI18n } from '@/i18n/care-agents'
import { PlatformTag } from './pancake-pages'
import { NickAvatar } from './nick'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ExternalLink } from 'lucide-react'
import type { CareAssignment, ZaloAccount } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useGenbotBots } from '@/features/genbot/bots-api'
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { BotSelect, ModeSelect } from './bot-select'
import { GroupAssign } from './group-assign'
import { AgentFields, CareAgentsCard, EngineToggle, FieldRow, PosField, useRouteDraft } from './agents-panel'
import { modeLabel, useCareRoutes, usePosShops, useCareAgents, useAccounts, useAssignment, useCareAgentMutations, useCareMutations, useOverrideThreads } from './care-api'

/** Nút dẫn tới bot trong GenBot (khung nhúng đọc ?bot=). Chỉ hiện khi biết id GenBot của bot đang dùng. */
function OpenInGenbot({ rowId }: { rowId: string | null }) {
  const t = careI18n.useT()
  const bots = useGenbotBots()
  const g = rowId ? bots.data?.find((b) => b.linkedId === rowId) : null
  if (!g) return null
  return (
    <Button variant="link" size="sm" className="h-auto p-0" asChild>
      <Link to={`/genbot?bot=${encodeURIComponent(g.id)}`}><ExternalLink /> {t('bots.openInGenbot')}</Link>
    </Button>
  )
}

const personal = (a: ZaloAccount) => a.channel === 'zalo' && !a.id.startsWith('oa:')

function AccountCard({ account, onSaved }: { account: ZaloAccount; onSaved: () => void }) {
  const t = careI18n.useT()
  const q = useAssignment(account.id)
  const g = careAgentsI18n.useT()
  const { saveRoute } = useCareAgentMutations()
  const route = useRouteDraft(account.id)
  const [v, setV] = useState<CareAssignment | null>(null)
  const [cap, setCap] = useState('20')
  useEffect(() => {
    if (q.data) { setV(q.data); setCap(String(q.data.group.dailyCap)) }
  }, [q.data])

  // Một nút lưu cho cả thẻ: phân công bot (chế độ, nhóm) và định tuyến chat 1-1.
  const save = async () => {
    if (!v) return
    const n = Math.round(Number(cap))
    if (!Number.isFinite(n) || n < 1 || n > 500) { toast.error(t('bots.capRangeError')); return }
    try {
      const r = route.build()
      if (!r) return
      await saveRoute.mutateAsync({ accountId: account.id, route: r, assignment: { ...v, group: { ...v.group, dailyCap: n } } })
      toast.success(t('bots.saved'))
      onSaved()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  const saving = saveRoute.isPending
  const sdk = route.v?.engine === 'sdk'

  return (
    <div>
      <SheetHeader>
        <SheetTitle>{g('grid.assign')} · {account.label}</SheetTitle>
        {!account.sendEnabled && <p className="text-sm text-muted-foreground">{g('grid.readOnly')}</p>}
      </SheetHeader>
      <div className="space-y-6 p-5">
        {!v ? (
          <p className="py-4 text-sm text-muted-foreground">{q.isError ? t('bots.loadError') : t('common.loading')}</p>
        ) : (
          <>
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">{t('bots.directChats')}</h3>
              <EngineToggle d={route} />
              {sdk ? <AgentFields d={route} accountId={account.id} /> : (
                <FieldRow label={t('bots.genbotBot')} htmlFor={`dm-bot-${account.id}`}>
                  <BotSelect id={`dm-bot-${account.id}`} value={v.dm.botId} onChange={(botId) => setV({ ...v, dm: { ...v.dm, botId } })} noneLabel={t('bots.defaultSupportBot')} />
                  <OpenInGenbot rowId={v.dm.botId} />
                </FieldRow>
              )}
              <FieldRow label={t('bots.autoReply')}>
                <ModeSelect value={v.dm.mode} onChange={(m) => m && setV({ ...v, dm: { ...v.dm, mode: m } })} />
              </FieldRow>
              {!sdk ? <PosField d={route} /> : route.v?.agentId && (
                <FieldRow label={g('pos.settings')}>
                  <Button asChild variant="link" className="h-auto px-0">
                    <Link to={'/care/agents/' + route.v.agentId + '?tab=settings'}>{g('detail.settings')} · {g('pos.settings')} <ExternalLink /></Link>
                  </Button>
                </FieldRow>
              )}
            </section>
            {personal(account) && <section className="space-y-3 border-t pt-5">
              <h3 className="text-sm font-semibold">{t('bots.groupChats')}</h3>
              <FieldRow label={t('bots.unassignedGroupsBot')} htmlFor={`gr-bot-${account.id}`}>
                <BotSelect id={`gr-bot-${account.id}`} value={v.group.botId} onChange={(botId) => setV({ ...v, group: { ...v.group, botId } })} noneLabel={t('bots.noBotAssignedOnly')} />
                <OpenInGenbot rowId={v.group.botId} />
              </FieldRow>
              <FieldRow label={t('bots.autoReply')}>
                <ModeSelect value={v.group.mode} onChange={(m) => m && setV({ ...v, group: { ...v.group, mode: m } })} />
              </FieldRow>
              <FieldRow label={t('bots.maxGroupReplies')} htmlFor={`gr-cap-${account.id}`} hint={t('bots.groupHint')}>
                <Input id={`gr-cap-${account.id}`} type="number" min={1} max={500} value={cap} onChange={(e) => setCap(e.target.value)} className="w-28" />
              </FieldRow>
            </section>}
          </>
        )}
      </div>
      <div className="border-t p-5">
        <Button disabled={!v || !route.v || saving || route.noAgent} onClick={() => void save()}>{saving ? t('common.saving') : t('common.save')}</Button>
      </div>
    </div>
  )
}

function OverrideTable() {
  const locale = useLocale()
  const tr = careI18n.useT()
  const q = useOverrideThreads()
  const { patchThread } = useCareMutations()
  const list = (q.data?.threads ?? []).filter((t) => t.kind === 'dm')
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('bots.overrideTitle')}</CardTitle>
        <CardDescription>{tr('bots.overrideDesc')}</CardDescription>
      </CardHeader>
      <CardContent>
        {q.isLoading ? <p className="text-sm text-muted-foreground">{tr('common.loading')}</p> : list.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tr('bots.overrideEmpty')}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>{tr('bots.colName')}</TableHead><TableHead>{tr('bots.colType')}</TableHead><TableHead>{tr('bots.colBot')}</TableHead><TableHead>{tr('bots.colMode')}</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {list.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">{t.name}</TableCell>
                  <TableCell><Badge variant="outline">{t.kind === 'group' ? tr('common.group') : tr('common.direct')}</Badge></TableCell>
                  <TableCell><span className="mr-2">{t.effective.botName ?? tr('bots.defaultSupportBot')}</span><OpenInGenbot rowId={t.effective.botId} /></TableCell>
                  <TableCell>{modeLabel(t.aiMode, locale)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm" variant="outline" disabled={patchThread.isPending}
                      onClick={() => patchThread.mutate({ id: t.id, patch: { botId: null, aiMode: null } }, { onSuccess: () => toast.success(tr('bots.resetToast')), onError: (e) => toast.error(e.message) })}
                    >
                      {tr('bots.followAccount')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

export function BotsTab() {
  const t = careI18n.useT()
  const g = careAgentsI18n.useT()
  const locale = useLocale()
  const accounts = useAccounts()
  const routes = useCareRoutes()
  const agents = useCareAgents()
  const shops = usePosShops()
  const list = accounts.data?.accounts ?? []
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [selectedId, select] = useState<string | null>(null)
  const selected = list.find(a => a.id === selectedId)
  const engines = { all: g('grid.all'), genbot: 'GenBot', sdk: 'Vercel AI SDK' }
  const rows = list.map(a => {
    const r = routes.data?.routes[a.id]
    const dm = routes.data?.direct[a.id]
    const engine = r?.engine ?? 'genbot'
    const agent = agents.data?.find(item => item.id === r?.agentId)
    const name = engine === 'sdk' ? agent?.name ?? '—' : dm?.botName ?? t('bots.defaultSupportBot')
    const shop = shops.data?.find(s => s.shopId === r?.posShopId)
    const pos = shop && `POS · ${shop.name} · ${r?.posAccess === 'extended' ? g('pos.extended') : g('pos.products')}`
    return { a, engine, name, pos, disabled: engine === 'sdk' && agent?.enabled === false, mode: dm?.mode }
  }).filter(({ a, name, engine }) => (filter === 'all' || filter === engine)
    && [a.label, name, engines[engine]].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const columns = 'grid grid-cols-2 items-center gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1.4fr)_8rem_minmax(0,1fr)_8rem_7rem]'
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 pb-6">
      <CareAgentsCard />
      <section className="divide-y rounded-xl border bg-card shadow-xs">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <h2 className="mr-auto text-base font-semibold">{g('grid.pages')} <Badge variant="secondary">{rows.length}</Badge></h2>
          <div className="flex rounded-lg bg-muted p-1">
            {Object.entries(engines).map(([id, title]) => (
              <Button key={id} size="sm" variant={filter === id ? 'outline' : 'ghost'} aria-pressed={filter === id} onClick={() => setFilter(id)}>{title}</Button>
            ))}
          </div>
          <Input type="search" className="sm:w-56" aria-label={g('grid.pageSearch')} placeholder={g('grid.pageSearch')} value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <div className={columns + ' hidden bg-muted/40 text-xs text-muted-foreground lg:grid'}>
          <span>{g('grid.page')}</span><span>{g('grid.engine')}</span><span>{g('grid.handler')}</span><span>{g('grid.mode')}</span>
        </div>
        {accounts.isError || routes.isError || agents.isError ? <p role="alert" className="p-4 text-sm">{t('bots.loadError')}</p>
          : accounts.isLoading || routes.isLoading || agents.isLoading ? <p className="p-4 text-sm">{t('common.loading')}</p>
          : !rows.length ? <p className="p-4 text-sm text-muted-foreground">{list.length ? g('grid.empty') : t('bots.noAccounts')}</p>
          : rows.map(({ a, engine, name, disabled, mode, pos }) => (
            <div key={a.id} className={columns + ' text-sm hover:bg-muted/30'}>
              <div className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-1">
                <NickAvatar a={a} size={34} />
                <div className="min-w-0">
                  <div className="truncate font-medium" title={a.label}>{a.label}</div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {a.channel === 'pancake' ? <PlatformTag platform={a.platform ?? 'facebook'} /> : a.id.startsWith('oa:') ? 'Zalo OA' : 'Zalo'}
                    {!a.sendEnabled && t('pancake.readOnly')}
                  </div>
                  {pos && <div className="mt-1 text-xs text-muted-foreground">{pos}</div>}
                </div>
              </div>
              <Badge variant={engine === 'sdk' ? 'default' : 'secondary'}>{engines[engine]}</Badge>
              <span className="truncate" title={name}>{name}{disabled && ' · ' + g('grid.off')}</span>
              <span className="text-muted-foreground">{mode ? modeLabel(mode, locale) : '—'}</span>
              <Button className="justify-self-end" size="sm" variant="outline" onClick={() => select(a.id)}>{g('grid.assign')}</Button>
            </div>
          ))}
      </section>
      <Sheet open={!!selected} onOpenChange={open => { if (!open) select(null) }}>
        <SheetContent aria-describedby={undefined} className="w-full overflow-y-auto sm:max-w-2xl">
          {selected && <AccountCard key={selected.id} account={selected} onSaved={() => select(null)} />}
        </SheetContent>
      </Sheet>
      {list.filter(personal).map(a => <GroupAssign key={a.id} account={a} />)}
      <details className="space-y-3">
        <summary className="cursor-pointer text-sm font-medium">{g('grid.overrides')}</summary>
        <OverrideTable />
      </details>
    </div>
  )
}
