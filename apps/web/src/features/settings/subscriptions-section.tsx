import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { shellI18n } from '@/i18n/shell'
import { api } from '@/lib/api'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export interface Subscription { id: string; service: string; plan: string; monthlyUsd: number; renewsOn: string; usedBy: string[] }
interface Fallback { allow: boolean; monthlyCapUsd: number; askBeforeOver: boolean }
interface Data { subscriptions: Subscription[]; fallback: Fallback }

const CARD = 'rounded-[14px] border bg-card shadow-xs'
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

function useSubs() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['subscriptions'], queryFn: () => api<Data>('/subscriptions') })
  const save = useMutation({
    mutationFn: (body: Partial<Data>) => api<Data>('/subscriptions', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (d) => qc.setQueryData(['subscriptions'], d),
    onError: (e: Error) => toast.error(e.message),
  })
  return { q, save }
}

function daysUntil(iso: string): number | null {
  if (!iso) return null
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  return Math.round((d.getTime() - today.getTime()) / 86_400_000)
}
const fmtDate = (iso: string, locale: Locale) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(intlLocale(locale), { month: 'short', day: 'numeric' }) : '—')

export function SubscriptionsSection() {
  const t = shellI18n.useT()
  const locale = useLocale()
  const { q, save } = useSubs()
  const subs = q.data?.subscriptions ?? []
  const fb = q.data?.fallback ?? { allow: false, monthlyCapUsd: 20, askBeforeOver: true }
  const [editing, setEditing] = useState<Subscription | 'new' | null>(null)
  const total = subs.reduce((n, s) => n + s.monthlyUsd, 0)
  const upcoming = useMemo(
    () => subs.filter((s) => s.renewsOn).sort((a, b) => a.renewsOn.localeCompare(b.renewsOn)).slice(0, 4),
    [subs],
  )

  const dayChip = (n: number | null) =>
    n === null ? '' : n < 0 ? t('subs.pastDue') : n === 0 ? t('subs.today') : n === 1 ? t('subs.tomorrow') : t('subs.inDays', { n })

  const commit = (next: Subscription[]) => save.mutate({ subscriptions: next })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t('subs.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('subs.desc')}</p>
        </div>
        <Button onClick={() => setEditing('new')}><Plus aria-hidden />{t('subs.add')}</Button>
      </div>

      {q.isError ? <p className="text-sm text-destructive">{t('subs.loadError', { msg: (q.error as Error).message })}</p> : null}

      {!q.isLoading && !subs.length ? (
        <div className={cn(CARD, 'flex flex-col items-center gap-2 border-dashed px-4 py-10 text-center')}>
          <Wallet className="size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">{t('subs.emptyTitle')}</p>
          <p className="max-w-md text-sm text-muted-foreground">{t('subs.emptyDesc')}</p>
          <Button className="mt-2" onClick={() => setEditing('new')}><Plus aria-hidden />{t('subs.addFirst')}</Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-4">
            <div className={cn(CARD, 'min-w-[200px] flex-[1_1_200px] p-4')}>
              <p className="text-xs text-muted-foreground">{t('subs.perMonth')}</p>
              <p className="mt-1 text-[28px] leading-none font-semibold tracking-tight">{usd(total)}</p>
              <p className="mt-2 text-xs text-muted-foreground">{t(subs.length === 1 ? 'subs.countOne' : 'subs.countMany', { n: subs.length })}</p>
            </div>
            <div className={cn(CARD, 'min-w-[260px] flex-[2_1_300px] p-4')}>
              <p className="text-sm font-semibold">{t('subs.nextRenewals')}</p>
              <p className="mb-2 text-xs text-muted-foreground">{t('subs.soonestFirst')}</p>
              {upcoming.length ? (
                <ul className="space-y-1.5">
                  {upcoming.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">{s.service}{s.plan ? ` · ${s.plan}` : ''}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(s.renewsOn, locale)} <span className="ml-1 rounded-full bg-tint px-2 py-0.5 text-tint-foreground">{dayChip(daysUntil(s.renewsOn))}</span></span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">{t('subs.addRenewalHint')}</p>}
            </div>
          </div>

          <div className={cn(CARD, 'overflow-x-auto')}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">{t('subs.colService')}</th><th className="px-2 py-2.5 font-medium">{t('subs.colPlan')}</th><th className="px-2 py-2.5 font-medium">{t('subs.colUsedBy')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('subs.colRenews')}</th><th className="px-2 py-2.5 text-right font-medium">{t('subs.colMonthly')}</th><th className="w-20" />
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="px-4 py-3 font-medium">{s.service}</td>
                    <td className="px-2 py-3 text-muted-foreground">{s.plan || '—'}</td>
                    <td className="px-2 py-3">
                      <div className="flex flex-wrap gap-1">{s.usedBy.length ? s.usedBy.map((b) => <span key={b} className="rounded-full border bg-muted px-2 py-0.5 text-xs">{b}</span>) : <span className="text-muted-foreground">—</span>}</div>
                    </td>
                    <td className="px-2 py-3 text-muted-foreground">{fmtDate(s.renewsOn, locale)}</td>
                    <td className="px-2 py-3 text-right font-medium">{usd(s.monthlyUsd)}</td>
                    <td className="px-2 py-3">
                      <div className="flex justify-end gap-0.5">
                        <Button variant="ghost" size="icon-sm" aria-label={t('subs.editAria', { name: s.service })} onClick={() => setEditing(s)}><Pencil aria-hidden /></Button>
                        <Button variant="ghost" size="icon-sm" aria-label={t('subs.deleteAria', { name: s.service })} className="text-destructive" onClick={() => commit(subs.filter((x) => x.id !== s.id))}><Trash2 aria-hidden /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className={cn(CARD, 'space-y-4 p-5')}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold">{t('subs.fallbackTitle')}</p>
            <p className="text-sm text-muted-foreground">{t('subs.fallbackDesc')}</p>
          </div>
          <Switch checked={fb.allow} onCheckedChange={(allow) => save.mutate({ fallback: { ...fb, allow } })} aria-label={t('subs.fallbackAria')} />
        </div>
        <div className={cn('flex flex-wrap items-end gap-x-6 gap-y-3', !fb.allow && 'opacity-50')}>
          <CapInput value={fb.monthlyCapUsd} disabled={!fb.allow} onCommit={(monthlyCapUsd) => save.mutate({ fallback: { ...fb, monthlyCapUsd } })} />
          <div className="flex items-center gap-2 pb-1.5">
            <Switch id="ask-over" checked={fb.askBeforeOver} disabled={!fb.allow} onCheckedChange={(askBeforeOver) => save.mutate({ fallback: { ...fb, askBeforeOver } })} />
            <Label htmlFor="ask-over" className="font-normal">{t('subs.askBeforeOver')}</Label>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t('subs.spendNote')}</p>
      </div>

      <SubDialog
        open={editing !== null} initial={editing === 'new' ? null : editing} saving={save.isPending}
        onClose={() => setEditing(null)}
        onSave={(s) => { commit(editing === 'new' ? [...subs, s] : subs.map((x) => (x.id === s.id ? s : x))); setEditing(null) }}
      />
    </div>
  )
}

function CapInput({ value, disabled, onCommit }: { value: number; disabled: boolean; onCommit: (n: number) => void }) {
  const t = shellI18n.useT()
  const [v, setV] = useState(String(value))
  return (
    <div className="space-y-1.5">
      <Label htmlFor="cap">{t('subs.monthlyCap')}</Label>
      <Input
        id="cap" inputMode="decimal" className="w-36" value={v} disabled={disabled}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => { const n = Number(v); if (Number.isFinite(n) && n >= 0) { if (n !== value) onCommit(n) } else setV(String(value)) }}
      />
    </div>
  )
}

function SubDialog({ open, initial, saving, onClose, onSave }: { open: boolean; initial: Subscription | null; saving: boolean; onClose: () => void; onSave: (s: Subscription) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        {open ? <SubForm key={initial?.id ?? 'new'} initial={initial} saving={saving} onClose={onClose} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function SubForm({ initial, saving, onClose, onSave }: { initial: Subscription | null; saving: boolean; onClose: () => void; onSave: (s: Subscription) => void }) {
  const t = shellI18n.useT()
  const [service, setService] = useState(initial?.service ?? '')
  const [plan, setPlan] = useState(initial?.plan ?? '')
  const [price, setPrice] = useState(initial ? String(initial.monthlyUsd) : '')
  const [renewsOn, setRenewsOn] = useState(initial?.renewsOn ?? '')
  const [usedBy, setUsedBy] = useState((initial?.usedBy ?? []).join(', '))
  const n = Number(price)
  const valid = service.trim().length > 0 && price.trim() !== '' && Number.isFinite(n) && n >= 0
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        onSave({
          id: initial?.id ?? crypto.randomUUID(), service: service.trim(), plan: plan.trim(), monthlyUsd: n, renewsOn,
          usedBy: usedBy.split(',').map((x) => x.trim()).filter(Boolean),
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>{initial ? t('subs.editTitle') : t('subs.add')}</DialogTitle>
        <DialogDescription>{t('subs.dialogDesc')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="s-service">{t('subs.colService')}</Label><Input id="s-service" value={service} onChange={(e) => setService(e.target.value)} placeholder="Claude" autoFocus /></div>
        <div className="space-y-1.5"><Label htmlFor="s-plan">{t('subs.colPlan')}</Label><Input id="s-plan" value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="Max 5x" /></div>
        <div className="space-y-1.5"><Label htmlFor="s-price">{t('subs.monthlyPrice')}</Label><Input id="s-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="100" /></div>
        <div className="space-y-1.5"><Label htmlFor="s-date">{t('subs.nextRenewal')}</Label><Input id="s-date" type="date" value={renewsOn} onChange={(e) => setRenewsOn(e.target.value)} /></div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-used">{t('subs.usedByLabel')}</Label>
        <Input id="s-used" value={usedBy} onChange={(e) => setUsedBy(e.target.value)} placeholder={t('subs.usedByPlaceholder')} />
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>{t('composio.cancel')}</Button>
        <Button type="submit" disabled={!valid || saving}>{t('subs.save')}</Button>
      </DialogFooter>
    </form>
  )
}
