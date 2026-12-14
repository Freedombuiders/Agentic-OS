import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Bot, Copy, FileText, KeyRound, Plus, RefreshCw, Store, Trash2, Workflow } from 'lucide-react'
import type { CareRoute } from '@aios/shared'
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
import { cn } from '@/lib/utils'
import { AgentProfileSheet } from './agent-profile-sheet'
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
      <code className="min-w-0 max-w-md truncate rounded bg-muted px-2 py-1">{value}</code>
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

function AddAgentDialog({ open, onOpenChange, onCreated, onBuilt }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (v: { name: string; key: string }) => void; onBuilt?: (id: string) => void }) {
  const t = careAgentsI18n.useT()
  const { create } = useCareAgentMutations()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [builtin, setBuiltin] = useState(true)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate({ name: name.trim(), webhookUrl: builtin ? null : url.trim() || null, builtin }, {
              onSuccess: (r) => {
                onOpenChange(false); setName(''); setUrl('')
                // Agent có sẵn: khoá do AIOS giữ, không cần chép. Agent tự code: hiện khoá một lần.
                if (builtin) { toast.success(t('agents.builtinCreated', { name: r.agent.name })); onBuilt?.(r.agent.id) } else onCreated({ name: r.agent.name, key: r.key })
              },
              onError: (err) => toast.error(err.message),
            })
          }}
        >
          <DialogHeader><DialogTitle>{t('agents.add')}</DialogTitle><DialogDescription>{t('agents.desc')}</DialogDescription></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="ag-name">{t('agents.name')}</Label><Input id="ag-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('agents.namePlaceholder')} required /></div>
          <div className="space-y-2">
            {([true, false] as const).map((b) => (
              <label key={String(b)} className={cn('flex cursor-pointer gap-3 rounded-md border p-3', builtin === b && 'border-primary bg-primary/5')}>
                <input type="radio" name="ag-kind" className="mt-1" checked={builtin === b} onChange={() => setBuiltin(b)} />
                <span className="space-y-0.5">
                  <span className="block text-sm font-medium">{t(b ? 'agents.kindBuiltin' : 'agents.kindCustom')}</span>
                  <span className="block text-xs text-muted-foreground">{t(b ? 'agents.kindBuiltinDesc' : 'agents.kindCustomDesc')}</span>
                </span>
              </label>
            ))}
          </div>
          {!builtin ? <div className="space-y-1.5"><Label htmlFor="ag-url">{t('agents.webhook')}</Label><Input id="ag-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:3000/api/aios-webhook" /></div> : null}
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
  const [edit, setEdit] = useState<Record<string, { name: string; url: string }>>({})
  const [profileOf, setProfileOf] = useState<string | null>(null)
  const fmt = (iso: string) => new Date(iso).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' })
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2"><Workflow className="size-4" />{t('agents.title')}</CardTitle>
            <CardDescription>{t('agents.desc')}</CardDescription>
          </div>
          <Button size="sm" className="shrink-0" onClick={() => setAdding(true)}><Plus />{t('agents.add')}</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {info.data ? (
          <p className={cn('flex items-center gap-2 text-sm', info.data.runner.up ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400')}>
            <span className={cn('size-2 rounded-full', info.data.runner.up ? 'bg-emerald-500' : 'bg-amber-500')} />
            {info.data.runner.up ? t('agents.runnerUp', { models: info.data.runner.models.join(', ') || '-' }) : t('agents.runnerDown', { url: info.data.runner.url })}
          </p>
        ) : null}
        {info.data ? (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">{t('agents.forDevs')}</summary>
            <div className="mt-2 space-y-1.5">
            <CopyLine label={t('agents.rest')} value={info.data.restBase} />
            <CopyLine label={t('agents.mcp')} value={info.data.mcpUrl} />
            {!info.data.publicUrl ? <p className="text-xs text-muted-foreground">{t('agents.localOnly')}</p> : null}
            </div>
          </details>
        ) : null}
        <p className="text-sm font-medium">{t('agents.list', { n: agents.data?.length ?? 0 })}</p>
        {agents.data?.length === 0 ? <p className="text-sm text-muted-foreground">{t('agents.empty')}</p> : null}
        <div className="divide-y rounded-md border">
          {(agents.data ?? []).map((a) => (
            <div key={a.id} className="space-y-2 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Bot className="size-4 text-muted-foreground" />
                <span className="font-medium">{a.name}</span>
                {a.builtin ? <Badge variant="secondary">{t('agents.kindBuiltinBadge')}</Badge> : <Badge variant="outline">…{a.keyLast4}</Badge>}
                <Badge variant="secondary">{t('agents.pages', { n: a.accountIds.length })}</Badge>
                {a.lastCalledAt ? <span className="text-xs text-muted-foreground">{t('agents.lastCall', { at: fmt(a.lastCalledAt) })}</span> : null}
                <div className="ml-auto flex items-center gap-2">
                  <Button size="sm" onClick={() => setProfileOf(a.id)}><FileText />{t('profile.open')}</Button>
                  <Label className="text-xs" htmlFor={`ag-on-${a.id}`}>{t('agents.enabled')}</Label>
                  <Switch id={`ag-on-${a.id}`} checked={a.enabled} onCheckedChange={(v) => update.mutate({ id: a.id, patch: { enabled: v } })} />
                  {a.builtin ? null : <Button size="sm" variant="outline" onClick={() => { if (confirm(t('agents.rotateConfirm'))) rotate.mutate(a.id, { onSuccess: (r) => setShown({ name: r.agent.name, key: r.key }), onError: (e) => toast.error(e.message) }) }}><RefreshCw />{t('agents.rotate')}</Button>}
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { if (confirm(t('agents.removeConfirm', { name: a.name }))) remove.mutate(a.id, { onError: (e) => toast.error(e.message) }) }}><Trash2 />{t('agents.remove')}</Button>
                </div>
              </div>
              {(() => {
                const cur = edit[a.id] ?? { name: a.name, url: a.webhookUrl ?? '' }
                const dirty = cur.name.trim() !== a.name || cur.url.trim() !== (a.webhookUrl ?? '')
                return (
                  <form
                    className="grid max-w-3xl gap-2 sm:grid-cols-[14rem_minmax(0,1fr)_auto] sm:items-end"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!cur.name.trim()) return
                      update.mutate({ id: a.id, patch: a.builtin ? { name: cur.name.trim() } : { name: cur.name.trim(), webhookUrl: cur.url.trim() || null } }, {
                        onSuccess: () => { toast.success(t('agents.saved')); setEdit(({ [a.id]: _, ...rest }) => rest) },
                        onError: (err) => toast.error(err.message),
                      })
                    }}
                  >
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground" htmlFor={`ag-name-${a.id}`}>{t('agents.name')}</Label>
                      <Input id={`ag-name-${a.id}`} className="h-8" maxLength={80} value={cur.name} onChange={(e) => setEdit({ ...edit, [a.id]: { ...cur, name: e.target.value } })} />
                    </div>
                    {a.builtin ? <p className="self-center text-xs text-muted-foreground">{t('agents.builtinHint')}</p> : (
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground" htmlFor={`ag-url-${a.id}`}>{t('agents.webhook')}</Label>
                        <Input id={`ag-url-${a.id}`} className="h-8 text-xs" value={cur.url} placeholder={t('agents.webhookNone')} onChange={(e) => setEdit({ ...edit, [a.id]: { ...cur, url: e.target.value } })} />
                      </div>
                    )}
                    <Button size="sm" variant="outline" type="submit" disabled={!dirty || !cur.name.trim() || update.isPending}>{t('agents.saveUrl')}</Button>
                  </form>
                )
              })()}
              {a.lastError ? <p className="text-xs text-destructive">{a.lastError}</p> : null}
            </div>
          ))}
        </div>
      </CardContent>
      <AddAgentDialog open={adding} onOpenChange={setAdding} onCreated={setShown} onBuilt={setProfileOf} />
      <KeyDialog shown={shown} onClose={() => setShown(null)} />
      <AgentProfileSheet agent={(agents.data ?? []).find((a) => a.id === profileOf) ?? null} onClose={() => setProfileOf(null)} />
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

/** Bản nháp định tuyến chat 1-1 của một page (GenBot hay agent ngoài, ca khó, từ khoá, POS). Lưu chung với nút Lưu của thẻ page. */
export function useRouteDraft(accountId: string) {
  const routes = useCareRoutes()
  const info = useCareAgentInfo()
  const [v, setV] = useState<CareRoute | null>(null)
  const [kw, setKw] = useState('')
  useEffect(() => {
    if (!routes.data) return
    const r = routes.data[accountId] ?? { engine: 'genbot', agentId: null, escalateBotId: null, escalateKeywords: [], posShopId: null }
    setV(r); setKw(r.escalateKeywords.join('\n'))
  }, [routes.data, accountId])
  const agentValue = v ? v.agentId ?? (info.data?.envAgent ? ENV : NONE) : NONE
  const noAgent = !!v && v.engine === 'sdk' && agentValue === NONE
  const build = (): CareRoute | null => v && { ...v, agentId: agentValue === NONE || agentValue === ENV ? null : agentValue, escalateKeywords: kw.split('\n').map((x) => x.trim()).filter(Boolean) }
  return { v, setV, kw, setKw, agentValue, noAgent, build, envAgent: !!info.data?.envAgent }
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
        <Select value={d.agentValue} onValueChange={(a) => d.setV({ ...v, agentId: a === NONE || a === ENV ? null : a })}>
          <SelectTrigger className="w-full"><SelectValue placeholder={t('route.pickAgent')} /></SelectTrigger>
          <SelectContent>
            {!d.envAgent ? <SelectItem value={NONE}>{t('route.pickAgent')}</SelectItem> : <SelectItem value={ENV}>{t('agents.envAgent')}</SelectItem>}
            {(agents.data ?? []).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}{a.enabled ? '' : ' (off)'}</SelectItem>)}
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
  const t = careAgentsI18n.useT()
  const shops = usePosShops()
  if (!d.v) return null
  const v = d.v
  return (
    <FieldRow label={t('route.pos')}>
      <Select value={v.posShopId ?? NONE} onValueChange={(s) => d.setV({ ...v, posShopId: s === NONE ? null : s })}>
        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{t('route.posNone')}</SelectItem>
          {(shops.data ?? []).map((s) => <SelectItem key={s.shopId} value={s.shopId}>{s.name} ({s.shopId})</SelectItem>)}
        </SelectContent>
      </Select>
    </FieldRow>
  )
}
