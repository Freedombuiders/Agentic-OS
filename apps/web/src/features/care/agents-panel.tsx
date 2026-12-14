import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Bot, Copy, KeyRound, Plus, RefreshCw, Store, Trash2, Workflow } from 'lucide-react'
import type { CareRoute, ZaloAccount } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { careAgentsI18n } from '@/i18n/care-agents'
import { useLocale, intlLocale } from '@/lib/i18n'
import { BotSelect } from './bot-select'
import {
  useCareAgentInfo, useCareAgentMutations, useCareAgents, useCareRoutes, usePancakeUserStatus, usePancakeUserToken, usePosAvailable, usePosShops,
} from './care-api'

const NONE = '__none__'
const ENV = 'env'

function CopyLine({ label, value }: { label: string; value: string }) {
  const t = careAgentsI18n.useT()
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-36 shrink-0 text-muted-foreground">{label}</span>
      <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1">{value}</code>
      <Button size="sm" variant="ghost" className="h-7" onClick={() => { void navigator.clipboard.writeText(value); toast.success(t('agents.copied')) }}><Copy /></Button>
    </div>
  )
}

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

function KeyDialog({ shown, onClose }: { shown: { name: string; key: string } | null; onClose: () => void }) {
  const t = careAgentsI18n.useT()
  return (
    <Dialog open={!!shown} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('agents.keyTitle')}: {shown?.name}</DialogTitle>
          <DialogDescription>{t('agents.keyDesc')}</DialogDescription>
        </DialogHeader>
        {shown ? <CopyLine label="AIOS_AGENT_KEY" value={shown.key} /> : null}
        <DialogFooter><Button onClick={onClose}>OK</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AddAgentDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (v: { name: string; key: string }) => void }) {
  const t = careAgentsI18n.useT()
  const { create } = useCareAgentMutations()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate({ name: name.trim(), webhookUrl: url.trim() || null }, {
              onSuccess: (r) => { onOpenChange(false); setName(''); setUrl(''); onCreated({ name: r.agent.name, key: r.key }) },
              onError: (err) => toast.error(err.message),
            })
          }}
        >
          <DialogHeader><DialogTitle>{t('agents.add')}</DialogTitle><DialogDescription>{t('agents.desc')}</DialogDescription></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="ag-name">{t('agents.name')}</Label><Input id="ag-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="CSKH nhanh" required /></div>
          <div className="space-y-1.5"><Label htmlFor="ag-url">{t('agents.webhook')}</Label><Input id="ag-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:3000/api/aios-webhook" /></div>
          <DialogFooter><Button type="submit" disabled={create.isPending || !name.trim()}>{t('agents.add')}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Danh sách agent ngoài + địa chỉ REST/MCP cho agent. */
export function CareAgentsCard() {
  const t = careAgentsI18n.useT()
  const locale = useLocale()
  const info = useCareAgentInfo()
  const agents = useCareAgents()
  const { update, rotate, remove } = useCareAgentMutations()
  const [adding, setAdding] = useState(false)
  const [shown, setShown] = useState<{ name: string; key: string } | null>(null)
  const [editUrl, setEditUrl] = useState<Record<string, string>>({})
  const fmt = (iso: string) => new Date(iso).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' })
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2"><Workflow className="size-4" />{t('agents.title')}</CardTitle>
          <CardDescription>{t('agents.desc')}</CardDescription>
        </div>
        <Button size="sm" onClick={() => setAdding(true)}><Plus />{t('agents.add')}</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {info.data ? (
          <div className="space-y-1.5">
            <CopyLine label={t('agents.rest')} value={info.data.restBase} />
            <CopyLine label={t('agents.mcp')} value={info.data.mcpUrl} />
            {!info.data.publicUrl ? <p className="text-xs text-muted-foreground">{t('agents.localOnly')}</p> : null}
          </div>
        ) : null}
        {agents.data?.length === 0 ? <p className="text-sm text-muted-foreground">{t('agents.empty')}</p> : null}
        <div className="divide-y rounded-md border">
          {(agents.data ?? []).map((a) => (
            <div key={a.id} className="space-y-2 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Bot className="size-4 text-muted-foreground" />
                <span className="font-medium">{a.name}</span>
                <Badge variant="outline">…{a.keyLast4}</Badge>
                <Badge variant="secondary">{t('agents.pages', { n: a.accountIds.length })}</Badge>
                {a.lastCalledAt ? <span className="text-xs text-muted-foreground">{t('agents.lastCall', { at: fmt(a.lastCalledAt) })}</span> : null}
                <div className="ml-auto flex items-center gap-2">
                  <Label className="text-xs" htmlFor={`ag-on-${a.id}`}>{t('agents.enabled')}</Label>
                  <Switch id={`ag-on-${a.id}`} checked={a.enabled} onCheckedChange={(v) => update.mutate({ id: a.id, patch: { enabled: v } })} />
                  <Button size="sm" variant="outline" onClick={() => { if (confirm(t('agents.rotateConfirm'))) rotate.mutate(a.id, { onSuccess: (r) => setShown({ name: r.agent.name, key: r.key }), onError: (e) => toast.error(e.message) }) }}><RefreshCw />{t('agents.rotate')}</Button>
                  <Button size="sm" variant="ghost" onClick={() => { if (confirm(t('agents.removeConfirm', { name: a.name }))) remove.mutate(a.id) }}><Trash2 /></Button>
                </div>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const v = (editUrl[a.id] ?? a.webhookUrl ?? '').trim()
                  update.mutate({ id: a.id, patch: { webhookUrl: v || null } }, { onSuccess: () => toast.success('OK'), onError: (err) => toast.error(err.message) })
                }}
              >
                <Input className="h-8 text-xs" value={editUrl[a.id] ?? a.webhookUrl ?? ''} placeholder={t('agents.webhookNone')} onChange={(e) => setEditUrl({ ...editUrl, [a.id]: e.target.value })} aria-label={t('agents.webhook')} />
                <Button size="sm" variant="outline" type="submit" disabled={editUrl[a.id] === undefined || update.isPending}>{t('agents.saveUrl')}</Button>
              </form>
              {a.lastError ? <p className="text-xs text-destructive">{a.lastError}</p> : null}
            </div>
          ))}
        </div>
      </CardContent>
      <AddAgentDialog open={adding} onOpenChange={setAdding} onCreated={setShown} />
      <KeyDialog shown={shown} onClose={() => setShown(null)} />
    </Card>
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

/** Định tuyến chat cá nhân của một nick/page: GenBot hay agent ngoài, bot nhận ca khó, từ khoá, cửa hàng POS. */
export function RouteSection({ account }: { account: ZaloAccount }) {
  const t = careAgentsI18n.useT()
  const routes = useCareRoutes()
  const agents = useCareAgents()
  const shops = usePosShops()
  const info = useCareAgentInfo()
  const { saveRoute } = useCareAgentMutations()
  const [v, setV] = useState<CareRoute | null>(null)
  const [kw, setKw] = useState('')
  useEffect(() => {
    if (!routes.data) return
    const r = routes.data[account.id] ?? { engine: 'genbot', agentId: null, escalateBotId: null, escalateKeywords: [], posShopId: null }
    setV(r); setKw(r.escalateKeywords.join('\n'))
  }, [routes.data, account.id])
  if (!v) return null
  const agentValue = v.agentId ?? (info.data?.envAgent ? ENV : NONE)
  const save = () => {
    const route: CareRoute = { ...v, agentId: agentValue === NONE || agentValue === ENV ? null : agentValue, escalateKeywords: kw.split('\n').map((s) => s.trim()).filter(Boolean) }
    saveRoute.mutate({ accountId: account.id, route }, { onSuccess: () => toast.success(t('route.saved')), onError: (e) => toast.error(e.message) })
  }
  const noAgent = v.engine === 'sdk' && agentValue === NONE
  return (
    <section className="space-y-3 rounded-md border p-3">
      <h3 className="text-sm font-medium">{t('route.title')}</h3>
      <ToggleGroup type="single" variant="outline" value={v.engine} onValueChange={(e) => e && setV({ ...v, engine: e as CareRoute['engine'] })}>
        <ToggleGroupItem value="genbot">{t('route.genbot')}</ToggleGroupItem>
        <ToggleGroupItem value="sdk">{t('route.sdk')}</ToggleGroupItem>
      </ToggleGroup>
      <p className="text-xs text-muted-foreground">{v.engine === 'sdk' ? t('route.sdkHint') : t('route.genbotHint')}</p>
      {v.engine === 'sdk' ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t('route.agent')}</Label>
            <Select value={agentValue} onValueChange={(a) => setV({ ...v, agentId: a === NONE || a === ENV ? null : a })}>
              <SelectTrigger className="w-full"><SelectValue placeholder={t('route.pickAgent')} /></SelectTrigger>
              <SelectContent>
                {!info.data?.envAgent ? <SelectItem value={NONE}>{t('route.pickAgent')}</SelectItem> : <SelectItem value={ENV}>{t('agents.envAgent')}</SelectItem>}
                {(agents.data ?? []).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}{a.enabled ? '' : ' (off)'}</SelectItem>)}
              </SelectContent>
            </Select>
            {noAgent && !agents.data?.length ? <p className="text-xs text-muted-foreground">{t('route.noAgents')}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label>{t('route.escalateBot')}</Label>
            <BotSelect value={v.escalateBotId} onChange={(b) => setV({ ...v, escalateBotId: b })} noneLabel={t('route.escalateDefault')} />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor={`kw-${account.id}`}>{t('route.keywords')}</Label>
            <Textarea id={`kw-${account.id}`} rows={3} value={kw} onChange={(e) => setKw(e.target.value)} placeholder={t('route.keywordsPh')} />
          </div>
        </div>
      ) : null}
      <div className="space-y-1.5 md:w-1/2">
        <Label>{t('route.pos')}</Label>
        <Select value={v.posShopId ?? NONE} onValueChange={(s) => setV({ ...v, posShopId: s === NONE ? null : s })}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t('route.posNone')}</SelectItem>
            {(shops.data ?? []).map((s) => <SelectItem key={s.shopId} value={s.shopId}>{s.name} ({s.shopId})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Button size="sm" variant="outline" disabled={saveRoute.isPending || noAgent} onClick={save}>{t('route.save')}</Button>
    </section>
  )
}
