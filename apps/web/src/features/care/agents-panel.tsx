import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Bot, FileText, FlaskConical, KeyRound, Settings2, Plus, Search, ShieldCheck, Store, Trash2 } from 'lucide-react'
import type { CareAgent, CareRoute } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { careAgentsI18n } from '@/i18n/care-agents'
import { BotSelect } from './bot-select'
import { cn } from '@/lib/utils'
import {
  useAccounts, useCareAgentInfo, useCareAgentMutations, useCareAgents, useCareRoutes, usePancakeUserStatus, usePancakeUserToken, usePosAvailable, usePosShops,
} from './care-api'

const NONE = '__none__'
/** Token tài khoản Pancake: lưu mã hoá trong AIOS thay cho .env. */
export function PancakeTokenCard() {
  const t = careAgentsI18n.useT()
  const st = usePancakeUserStatus()
  const { save, clear } = usePancakeUserToken()
  const [token, setToken] = useState('')
  const s = st.data
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="size-4" />{t('token.title')}</CardTitle>
        <CardDescription>{t('token.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          {s?.source === 'saved' ? <Badge>{t('token.saved', { last4: s.last4 ?? '' })}</Badge>
            : s?.source === 'env' ? <Badge variant="secondary">{t('token.env', { last4: s.last4 ?? '' })}</Badge>
              : <Badge variant="outline">{t('token.none')}</Badge>}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate(token.trim(), { onSuccess: () => { setToken(''); toast.success(t('token.savedToast')) }, onError: (err) => toast.error(err.message) })
          }}
        >
          <Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={t('token.placeholder')} aria-label={t('token.title')} />
          <Button type="submit" disabled={save.isPending || token.trim().length < 20}>{t('token.save')}</Button>
          {s?.source === 'saved' ? <Button type="button" variant="outline" disabled={clear.isPending} onClick={() => clear.mutate()}>{t('token.clear')}</Button> : null}
        </form>
        <p className="text-xs text-muted-foreground">{t('token.howto')}</p>
      </CardContent>
    </Card>
  )
}

export function AddAgentForm() {
  const navigate = useNavigate()
  const t = careAgentsI18n.useT()
  const { create } = useCareAgentMutations()
  const [name, setName] = useState('')
  const [instructions, setInstructions] = useState('')
  return (
    <form className="space-y-5 rounded-xl border bg-card p-6" onSubmit={(e) => {
      e.preventDefault()
      if (!name.trim() || create.isPending) return
      create.mutate({ name: name.trim(), instructions: instructions.trim() }, {
        onSuccess: ({ agent }) => {
          setName('')
          setInstructions('')
          toast.success(t('agents.builtinCreated', { name: agent.name }))
          navigate('/care/agents/' + agent.id, { replace: true })
        },
        onError: (err) => toast.error(err.message),
      })
    }}>
      <header>
        <h1 className="text-xl font-semibold">{t('agents.createSdk')}</h1>
        <p className="text-sm text-muted-foreground">{t('agents.setupHint')}</p>
      </header>
      <div className="space-y-2">
        <Label htmlFor="ag-name">{t('agents.name')}</Label>
        <Input id="ag-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('agents.namePlaceholder')} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="ag-prompt">System prompt</Label>
        <Textarea id="ag-prompt" value={instructions} maxLength={30000} rows={7} className="min-h-36" onChange={(e) => setInstructions(e.target.value)} placeholder={t('profile.example')} />
        <p className="text-xs text-muted-foreground">{t('profile.promptDefault')}</p>
      </div>
      <Button type="submit" disabled={create.isPending || !name.trim()}>{t('agents.add')}</Button>
    </form>
  )
}

/** Agent Vercel AI SDK. */
export function CareAgentsCard() {
  const t = careAgentsI18n.useT()
  const info = useCareAgentInfo()
  const agents = useCareAgents()
  const { update } = useCareAgentMutations()
  const [query, setQuery] = useState('')
  const accounts = useAccounts()
  const labels = new Map(accounts.data?.accounts.map(a => [a.id, a.label]))
  const runner = info.data?.runner
  const ready = runner?.up && !!runner.models.length
  const items = (agents.data ?? []).filter(a => [a.name, ...a.accountIds.map(id => labels.get(id))].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold">{t('agents.title')} <Badge variant="secondary">{agents.data?.length ?? 0}</Badge></h2>
          {runner && <div className={cn('flex items-center gap-2 text-xs', ready ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-400')}>
            <span className={cn('size-2 shrink-0 rounded-full', ready ? 'bg-emerald-500' : 'bg-amber-500')} />
            {!runner.up ? t('agents.runnerDown', { url: runner.url }) : ready ? runner.models.join(' · ') : t('agents.noModel')}
          </div>}
        </div>
        <label className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input type="search" className="bg-card pl-9" aria-label={t('grid.search')} placeholder={t('grid.search')} value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      </div>
      {agents.isError && <p role="alert" className="text-sm text-destructive">{agents.error.message}</p>}
      {query && !items.length && <p className="text-sm text-muted-foreground">{t('grid.empty')}</p>}
      <div className="grid max-h-[29rem] overflow-y-auto p-1 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
        {items.map(a => (
          <article key={a.id} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Bot className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-semibold" title={a.name}><Link className="hover:underline" to={'/care/agents/' + a.id}>{a.name}</Link></h3>
                <p className="truncate text-xs text-muted-foreground" title={a.accountIds.map(id => labels.get(id) ?? id).join(', ')}>
                  {a.accountIds.length ? t('agents.pages', { n: a.accountIds.length }) : t('grid.unassigned')}
                </p>
              </div>
              <Switch aria-label={t('grid.toggle', { name: a.name })} checked={a.enabled} disabled={update.isPending} onCheckedChange={enabled => update.mutate({ id: a.id, patch: { enabled } }, { onError: e => toast.error(e.message) })} />
            </div>
            {a.lastError && <p className="line-clamp-2 break-words text-xs text-destructive" title={a.lastError}>{a.lastError}</p>}
            <div className="mt-auto grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" asChild><Link to={'/care/agents/' + a.id}>System prompt</Link></Button>
              <Button size="sm" variant="outline" asChild><Link to={'/care/agents/' + a.id + '?tab=docs'}><FileText />{t('profile.tabDocs')}</Link></Button>
            </div>
            <div className="flex items-center justify-between gap-1 border-t pt-2">
              {a.enabled ? <Button asChild size="sm" variant="ghost" className="text-primary"><Link to={'/care?tab=simulate&agent=' + encodeURIComponent(a.id)}><FlaskConical />{t('grid.test')}</Link></Button> : <span className="text-xs text-muted-foreground">{t('grid.off')}</span>}
              <Button size="sm" variant="ghost" asChild><Link to={'/care/agents/' + a.id + '?tab=settings'}><Settings2 />{t('detail.settings')}</Link></Button>
            </div>
          </article>
        ))}
        <Link to="/care/agents/new" className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-primary/5 p-5 text-sm font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50">
          <span className="grid size-10 place-items-center rounded-full border bg-card shadow-xs"><Plus className="size-5" /></span>{t('agents.add')}
        </Link>
      </div>
    </section>
  )
}

/** Cửa hàng Pancake POS cho agent tra đơn, sản phẩm. */
export function PosShopsCard() {
  const t = careAgentsI18n.useT()
  const shops = usePosShops()
  const [loadAvail, setLoadAvail] = useState(false)
  const avail = usePosAvailable(loadAvail)
  const { addShop, removeShop } = useCareAgentMutations()
  const [shopId, setShopId] = useState('')
  const [apiKey, setApiKey] = useState('')
  const add = (id: string, key?: string) => addShop.mutate({ shopId: id, apiKey: key || undefined }, {
    onSuccess: (r) => { toast.success(t('pos.addedToast', { name: r.shop.name })); setShopId(''); setApiKey('') },
    onError: (e) => toast.error(e.message),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Store className="size-4" />{t('pos.title')}</CardTitle>
        <CardDescription>{t('pos.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {shops.data?.length === 0 ? <p className="text-sm text-muted-foreground">{t('pos.empty')}</p> : null}
        {(shops.data ?? []).map((s) => (
          <div key={s.shopId} className="flex flex-wrap items-center gap-2 rounded-md border p-3">
            <span className="font-medium">{s.name}</span>
            <code className="text-xs text-muted-foreground">{s.shopId}</code>
            <Badge variant="outline">{s.authMode === 'api_key' ? t('pos.authKey', { last4: s.keyLast4 ?? '' }) : t('pos.authUser')}</Badge>
            <Badge variant="secondary">{t('pos.pages', { n: s.accountIds.length })}</Badge>
            {s.lastError ? <span className="text-xs text-destructive">{s.lastError}</span> : null}
            <Button className="ml-auto" size="sm" variant="ghost" onClick={() => removeShop.mutate(s.shopId)}><Trash2 /></Button>
          </div>
        ))}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-sm">{t('pos.fromToken')}</span>
            <Button size="sm" variant="outline" onClick={() => { setLoadAvail(true); void avail.refetch() }} disabled={avail.isFetching}>{t('pos.loadShops')}</Button>
          </div>
          {avail.isError ? <p className="text-xs text-destructive">{avail.error.message}</p> : null}
          <div className="flex flex-wrap gap-2">
            {(avail.data ?? []).map((s) => (
              <Button key={s.id} size="sm" variant={s.added ? 'secondary' : 'outline'} disabled={s.added || addShop.isPending} onClick={() => add(s.id)}>
                {s.added ? t('pos.added') : <Plus />} {s.name} <span className="text-muted-foreground">{s.id}</span>
              </Button>
            ))}
          </div>
        </div>
        <form className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]" onSubmit={(e) => { e.preventDefault(); add(shopId.trim(), apiKey.trim()) }}>
          <Input value={shopId} onChange={(e) => setShopId(e.target.value)} placeholder={t('pos.shopId')} aria-label={t('pos.shopId')} inputMode="numeric" />
          <Input type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={t('pos.apiKey')} aria-label={t('pos.apiKey')} />
          <Button type="submit" disabled={!/^\d{3,20}$/.test(shopId.trim()) || addShop.isPending}><Plus />{t('pos.add')}</Button>
        </form>
      </CardContent>
    </Card>
  )
}

/** Bản nháp định tuyến chat 1-1 của một page (GenBot hay agent ngoài, ca khó, từ khoá, POS). Lưu chung với nút Lưu của thẻ page. */
export function useRouteDraft(accountId: string) {
  const routes = useCareRoutes()
  const [v, setV] = useState<CareRoute | null>(null)
  const [kw, setKw] = useState('')
  useEffect(() => {
    if (!routes.data) return
    const r = routes.data.routes[accountId] ?? { engine: 'genbot', agentId: null, escalateBotId: null, escalateKeywords: [], posShopId: null }
    setV(r); setKw(r.escalateKeywords.join('\n'))
  }, [routes.data, accountId])
  const agentValue = v ? v.agentId ?? NONE : NONE
  const noAgent = !!v && v.engine === 'sdk' && agentValue === NONE
  const build = (): CareRoute | null => v && { ...v, agentId: agentValue === NONE ? null : agentValue, escalateKeywords: kw.split('\n').map((x) => x.trim()).filter(Boolean) }
  return { v, setV, kw, setKw, agentValue, noAgent, build }
}
export type RouteDraft = ReturnType<typeof useRouteDraft>

/** Một dòng cài đặt: nhãn bên trái, ô chọn hẹp bên phải (không kéo hết bề ngang). */
export function FieldRow({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[13rem_minmax(0,20rem)] sm:items-start sm:gap-4">
      <Label htmlFor={htmlFor} className="sm:pt-2.5">{label}</Label>
      <div className="min-w-0 space-y-1">
        {children}
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  )
}

/** Chọn ai trả lời chat 1-1. */
export function EngineToggle({ d }: { d: RouteDraft }) {
  const t = careAgentsI18n.useT()
  if (!d.v) return null
  const v = d.v
  return (
    <FieldRow label={t('route.title')} hint={v.engine === 'sdk' ? t('route.sdkHint') : undefined}>
      <ToggleGroup type="single" variant="outline" value={v.engine} onValueChange={(e) => e && d.setV({ ...v, engine: e as CareRoute['engine'] })} className="justify-start">
        <ToggleGroupItem value="genbot" className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">{t('route.genbot')}</ToggleGroupItem>
        <ToggleGroupItem value="sdk" className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">{t('route.sdk')}</ToggleGroupItem>
      </ToggleGroup>
    </FieldRow>
  )
}

/** Các ô riêng của agent ngoài: agent nào, bot nhận ca khó, từ khoá chuyển thẳng GenBot. */
export function AgentFields({ d, accountId }: { d: RouteDraft; accountId: string }) {
  const t = careAgentsI18n.useT()
  const agents = useCareAgents()
  if (!d.v || d.v.engine !== 'sdk') return null
  const v = d.v
  return (
    <>
      <FieldRow label={t('route.agent')} hint={d.noAgent && !agents.data?.length ? t('route.noAgents') : undefined}>
        <Select value={d.agentValue} onValueChange={(a) => d.setV({ ...v, agentId: a === NONE ? null : a })}>
          <SelectTrigger className="w-full"><SelectValue placeholder={t('route.pickAgent')} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t('route.pickAgent')}</SelectItem>
            {(agents.data ?? []).map((a) => <SelectItem key={a.id} value={a.id} disabled={!a.enabled}>{a.name}{a.enabled ? '' : ' (off)'}</SelectItem>)}
          </SelectContent>
        </Select>
      </FieldRow>
      <FieldRow label={t('route.escalateBot')}>
        <BotSelect value={v.escalateBotId} onChange={(b) => d.setV({ ...v, escalateBotId: b })} noneLabel={t('route.escalateDefault')} />
      </FieldRow>
      <FieldRow label={t('route.keywords')} htmlFor={`kw-${accountId}`}>
        <Textarea id={`kw-${accountId}`} rows={3} value={d.kw} onChange={(e) => d.setKw(e.target.value)} placeholder={t('route.keywordsPh')} />
      </FieldRow>
    </>
  )
}

/** Cửa hàng Pancake POS agent dùng để tra đơn, sản phẩm. */
export function PosField({ d }: { d: RouteDraft }) {
  const v = d.v
  const t = careAgentsI18n.useT()
  return v && <div className="space-y-3 border-t pt-4">
    <PosControls value={v} change={patch => d.setV({ ...v, ...patch })} />
    <Link to="/care?tab=accounts" className="text-sm text-primary hover:underline">{t('pos.manage')}</Link>
    {v.posShopId && <p className="text-sm text-muted-foreground">{t('pos.scope')}</p>}
  </div>
}

type PosGrant = Pick<CareRoute, 'posShopId' | 'posAccess'>

function PosControls({ value: v, change }: { value: PosGrant; change: (next: PosGrant) => void }) {
  const t = careAgentsI18n.useT()
  const shops = usePosShops()
  return (
    <section className="grid min-w-0 items-start gap-4 @min-[40rem]:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <Label>{t('route.pos')}</Label>
        <Select value={v.posShopId ?? NONE} onValueChange={(s) => change({ posShopId: s === NONE ? null : s, posAccess: 'products' })}>
          <SelectTrigger className="min-h-11 w-full bg-card text-sm shadow-xs" aria-label={t('route.pos')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t('route.posNone')}</SelectItem>
            {(shops.data ?? []).map((s) => <SelectItem key={s.shopId} value={s.shopId}>{s.name} ({s.shopId})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {v.posShopId && (
        <div className="min-w-0 space-y-2">
          <Label>{t('pos.access')}</Label>
          <Select value={v.posAccess ?? 'products'} onValueChange={access => change({ posShopId: v.posShopId, posAccess: access === 'extended' ? 'extended' : 'products' })}>
            <SelectTrigger className="min-h-11 w-full bg-card text-sm shadow-xs" aria-label={t('pos.access')}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="products">{t('pos.products')}</SelectItem>
              <SelectItem value="extended">{t('pos.extended')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
    </section>
  )
}

export function AgentPosSettings({ agent }: { agent: CareAgent }) {
  const accounts = useAccounts()
  const labels = new Map(accounts.data?.accounts.map(a => [a.id, a.label]))
  const t = careAgentsI18n.useT()
  const routes = useCareRoutes()
  const shops = usePosShops()
  const { saveAgentPos } = useCareAgentMutations()
  const [edits, setEdits] = useState<Record<string, PosGrant>>({})
  const grants = Object.entries(edits).map(([accountId, grant]) => ({ accountId, ...grant }))
  const error = routes.error ?? shops.error
  const save = () => saveAgentPos.mutate({ agentId: agent.id, grants }, {
    onSuccess: () => { toast.success(t('pos.saved')); setEdits({}) },
    onError: e => toast.error(e.message),
  })
  return (
    <section className="@container min-w-0 rounded-2xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-5 sm:px-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Store className="size-5 text-primary" />{t('pos.settings')}</h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300"><ShieldCheck className="size-4" />{t('pos.readOnly')}</span>
      </div>
      <p className="mt-2 px-4 text-sm leading-6 text-foreground/75 sm:px-6">{t('pos.agentHint')}</p>
      <div className="space-y-4 p-4 sm:px-6 sm:py-5">
        {error ? <p role="alert" className="text-sm text-destructive">{error.message}</p>
          : !agent.accountIds.length ? <p className="text-sm">{t('pos.noPage')}</p>
          : !routes.data || !shops.data ? <div className="h-24 animate-pulse rounded-lg bg-muted" />
          : agent.accountIds.map(id => {
            const route = routes.data.routes[id]
            if (route?.engine !== 'sdk' || route.agentId !== agent.id) return null
            return (
              <fieldset key={id} disabled={saveAgentPos.isPending} className="min-w-0 space-y-4 rounded-xl border bg-muted/40 p-4 sm:p-5">
                <legend className="sr-only">{labels.get(id) ?? id}</legend>
                <div className="flex min-w-0 items-center gap-3 font-semibold">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm text-primary">{(labels.get(id) ?? id).split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
                  <span className="break-words">{labels.get(id) ?? id}</span>
                </div>
                <PosControls value={edits[id] ?? route} change={next => setEdits(prev => ({ ...prev, [id]: next }))} />
              </fieldset>
            )
          })}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t px-4 py-4 sm:px-6">
        <Link to="/care?tab=accounts" className="text-sm font-medium text-primary hover:underline">{t('pos.manage')}</Link>
        <Link to="/care?tab=bots" className="mr-auto text-sm font-medium text-primary hover:underline">{t('grid.assign')}</Link>
        {!!grants.length && <Button variant="outline" onClick={() => setEdits({})} disabled={saveAgentPos.isPending}>{t('agents.cancel')}</Button>}
        <Button className="h-11 w-full px-5 sm:w-auto" onClick={save} disabled={!grants.length || !!error || saveAgentPos.isPending}>{t('detail.savePos')}</Button>
      </div>
    </section>
  )
}
