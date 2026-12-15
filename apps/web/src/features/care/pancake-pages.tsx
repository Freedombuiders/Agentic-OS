import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Copy, KeyRound, Plus, RefreshCw, Tags, Trash2, UserRound } from 'lucide-react'
import type { PancakePage, PancakeUserPage } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ApiError } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { Checkbox } from '@/components/ui/checkbox'
import { usePancakeMutations, usePancakePages, usePancakeUserStatus } from './care-api'

/** Tên kênh gốc của page Pancake (theo tiền tố page_id). */
export const PLATFORM_NAME: Record<string, string> = {
  facebook: 'Facebook', instagram: 'Instagram', zalo_oa: 'Zalo OA', zalo: 'Zalo', tiktok: 'TikTok', tiktok_shop: 'TikTok Shop',
  whatsapp: 'WhatsApp', telegram: 'Telegram', line: 'LINE', shopee: 'Shopee', lazada: 'Lazada', webchat: 'Web chat', threads: 'Threads',
}
const PLATFORM_COLOR: Record<string, string> = {
  facebook: 'bg-blue-500/10 text-blue-700 dark:text-blue-400',
  instagram: 'bg-pink-500/10 text-pink-700 dark:text-pink-400',
  zalo_oa: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  zalo: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  tiktok: 'bg-zinc-500/10 text-zinc-700 dark:text-zinc-300',
}

/** Nhãn nhỏ tên kênh (Facebook, Zalo OA…). */
export function PlatformTag({ platform, className }: { platform: string | null | undefined; className?: string }) {
  if (!platform) return null
  return (
    <span className={cn('inline-flex shrink-0 items-center rounded-[5px] px-1.5 py-px text-[10.5px] font-medium', PLATFORM_COLOR[platform] ?? 'bg-muted text-muted-foreground', className)}>
      {PLATFORM_NAME[platform] ?? platform}
    </span>
  )
}

/** Mục "Page Pancake" ở tab Tài khoản: danh sách page, URL webhook, đồng bộ, đổi token, gỡ, thêm page. */
export function PancakeSection() {
  const t = careI18n.useT()
  const locale = useLocale()
  const pages = usePancakePages()
  const m = usePancakeMutations()
  const [addOpen, setAddOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const [tokenFor, setTokenFor] = useState<PancakePage | null>(null)
  const [removeFor, setRemoveFor] = useState<PancakePage | null>(null)
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' }) : '')

  if (pages.error instanceof ApiError && pages.error.status === 403) {
    return <p className="text-sm text-muted-foreground">{t('pancake.adminOnly')}</p>
  }
  const list = pages.data?.pages ?? []

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-base font-semibold">{t('pancake.title')}</h3>
        <p className="text-sm text-muted-foreground">{t('pancake.intro')}</p>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => setUserOpen(true)}><UserRound />{t('pancake.userConnect')}</Button>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => (
          <div key={p.accountId} className="flex flex-col gap-3 rounded-[14px] border bg-card p-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold">{p.label}</div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">{p.pageId}</div>
              </div>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <PlatformTag platform={p.platform} />
                <span className={cn('rounded-[5px] px-1.5 py-px text-[10.5px] font-medium', p.authMode === 'user' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400')}>
                  {p.authMode === 'user' ? t('pancake.authUser') : t('pancake.authPage')}
                </span>
                {p.readOnly ? <span className="rounded-[5px] bg-sky-500/10 px-1.5 py-px text-[10.5px] font-medium text-sky-700 dark:text-sky-400" title={t('pancake.readOnlyHint')}>{t('pancake.readOnly')}</span> : null}
              </span>
            </div>
            <div className="space-y-0.5 text-xs">
              <div className={cn('font-medium', p.backfillState === 'error' ? 'text-destructive' : p.backfillState === 'done' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400')}>
                {t(`pancake.state.${p.backfillState}` as const)}
              </div>
              <div className="text-muted-foreground">{p.lastWebhookAt ? t('pancake.lastWebhook', { time: fmt(p.lastWebhookAt) }) : t('pancake.noWebhook')}</div>
              {p.lastSweepAt ? <div className="text-muted-foreground">{t('pancake.lastSweep', { time: fmt(p.lastSweepAt) })}</div> : null}
              {p.lastError ? <div className="text-destructive">{t('accounts.lastError', { error: p.lastError })}</div> : null}
              <div className="text-muted-foreground">{t('pancake.metaCounts', { tags: p.tagCount, qr: p.quickReplyCount })}</div>
              {p.metaError ? <div className="text-destructive">{p.metaError}</div> : null}
            </div>
            <WebhookBox page={p} />
            <div className="mt-auto flex flex-wrap gap-1.5 border-t pt-3">
              <Button
                size="sm"
                variant="outline"
                disabled={m.sync.isPending}
                onClick={() => m.sync.mutate(p.accountId, { onSuccess: () => toast.success(t('pancake.syncStarted')), onError: (e) => toast.error(e.message) })}
              >
                <RefreshCw className={cn(m.sync.isPending && 'animate-spin')} />
                {t('pancake.syncNow')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={m.syncMeta.isPending}
                onClick={() => m.syncMeta.mutate(p.accountId, { onSuccess: () => toast.success(t('pancake.metaSynced')), onError: (e) => toast.error(e.message) })}
              >
                <Tags />
                {t('pancake.syncMeta')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setTokenFor(p)}><KeyRound />{t('pancake.changeToken')}</Button>
              <Button size="icon-sm" variant="ghost" className="ml-auto text-muted-foreground" title={t('pancake.remove')} aria-label={t('pancake.remove')} onClick={() => setRemoveFor(p)}><Trash2 /></Button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-[14px] border-2 border-dashed text-muted-foreground transition-colors hover:border-violet-500 hover:bg-tint hover:text-tint-foreground"
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-tint text-tint-foreground"><Plus className="size-6" /></span>
          <span className="font-medium">{t('pancake.add')}</span>
          <span className="text-xs">{t('pancake.addDesc')}</span>
        </button>
      </div>

      <AddPageDialog open={addOpen} onOpenChange={setAddOpen} />
      <UserConnectDialog open={userOpen} onOpenChange={setUserOpen} />
      <TokenDialog page={tokenFor} onClose={() => setTokenFor(null)} />
      <AlertDialog open={removeFor != null} onOpenChange={(o) => !o && setRemoveFor(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('pancake.removeTitle', { name: removeFor?.label ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('pancake.removeDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removeFor) m.remove.mutate(removeFor.accountId, { onError: (e) => toast.error(e.message) }); setRemoveFor(null) }}>{t('pancake.remove')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

function WebhookBox({ page }: { page: PancakePage }) {
  const t = careI18n.useT()
  const value = page.webhookUrl ?? page.webhookPath
  const copy = () => void navigator.clipboard.writeText(value).then(() => toast.success(t('pancake.copied')))
  return (
    <div className="space-y-1 rounded-lg bg-muted/60 p-2.5">
      <div className="text-[11px] font-medium">{t('pancake.webhook')}</div>
      {page.webhookUrl ? null : <p className="text-[11px] text-amber-700 dark:text-amber-400">{t('pancake.noPublicUrl')}</p>}
      <div className="flex items-center gap-1">
        <code className="min-w-0 flex-1 truncate rounded bg-background px-1.5 py-1 text-[11px]" title={value}>{value}</code>
        <Button size="icon-sm" variant="ghost" title={t('pancake.copy')} aria-label={t('pancake.copy')} onClick={copy}><Copy /></Button>
      </div>
      <p className="text-[11px] text-muted-foreground">{t('pancake.webhookHint')}</p>
    </div>
  )
}

function AddPageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = careI18n.useT()
  const { add } = usePancakeMutations()
  const [pageId, setPageId] = useState('')
  const [token, setToken] = useState('')
  const [label, setLabel] = useState('')
  const close = (o: boolean) => { if (!o) { setPageId(''); setToken(''); setLabel('') } onOpenChange(o) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    add.mutate(
      { pageId: pageId.trim(), token: token.trim(), label: label.trim() || undefined },
      { onSuccess: () => { toast.success(t('pancake.added')); close(false) }, onError: (err) => toast.error(err.message) },
    )
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t('pancake.add')}</DialogTitle>
            <DialogDescription>{t('pancake.intro')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="pk-page">{t('pancake.pageId')}</Label>
            <Input id="pk-page" value={pageId} onChange={(e) => setPageId(e.target.value)} placeholder="1234567890 / zl_… / igo_…" autoComplete="off" required />
            <p className="text-xs text-muted-foreground">{t('pancake.pageIdHint')}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pk-token">{t('pancake.token')}</Label>
            <Input id="pk-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" required />
            <p className="text-xs text-muted-foreground">{t('pancake.tokenHint')}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pk-label">{t('pancake.label')}</Label>
            <Input id="pk-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={add.isPending || !pageId.trim() || token.trim().length < 10}>{add.isPending ? t('pancake.connecting') : t('pancake.connect')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TokenDialog({ page, onClose }: { page: PancakePage | null; onClose: () => void }) {
  const t = careI18n.useT()
  const { updateToken } = usePancakeMutations()
  const [token, setToken] = useState('')
  const close = () => { setToken(''); onClose() }
  return (
    <Dialog open={page != null} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!page) return
            updateToken.mutate({ id: page.accountId, token: token.trim() }, { onSuccess: () => { toast.success(t('pancake.tokenSaved')); close() }, onError: (err) => toast.error(err.message) })
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('pancake.changeToken')}: {page?.label}</DialogTitle>
            <DialogDescription>{t('pancake.tokenHint')}</DialogDescription>
          </DialogHeader>
          <Input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" aria-label={t('pancake.token')} required />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={updateToken.isPending || token.trim().length < 10}>{t('common.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Nối page bằng token tài khoản Pancake: tải danh sách page tài khoản có quyền, chọn rồi nối một lần. */
function UserConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = careI18n.useT()
  const status = usePancakeUserStatus()
  const { userPages, userConnect } = usePancakeMutations()
  const [token, setToken] = useState('')
  const [pages, setPages] = useState<PancakeUserPage[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [readOnly, setReadOnly] = useState(true)
  const close = (o: boolean) => { if (!o) { setToken(''); setPages(null); setPicked(new Set()) } onOpenChange(o) }
  const load = () => userPages.mutate(token.trim() || undefined, {
    onSuccess: (r) => { setPages(r.pages); setPicked(new Set(r.pages.filter((p) => p.activated && !p.added).map((p) => p.id))) },
    onError: (e) => toast.error(e.message),
  })
  const connect = () => userConnect.mutate({ token: token.trim() || undefined, pageIds: [...picked], readOnly }, {
    onSuccess: (r) => {
      for (const e of r.errors) toast.error(`${e.pageId}: ${e.error}`)
      if (r.added.length) toast.success(t('pancake.connectedN', { count: r.added.length }))
      close(false)
    },
    onError: (e) => toast.error(e.message),
  })
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('pancake.userConnect')}</DialogTitle>
          <DialogDescription>{t('pancake.userConnectDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="pk-user-token">{t('pancake.userToken')}</Label>
          <div className="flex gap-2">
            <Input id="pk-user-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
            <Button type="button" variant="outline" disabled={userPages.isPending || (!token.trim() && !status.data?.envToken)} onClick={load}>
              <RefreshCw className={cn(userPages.isPending && 'animate-spin')} />{t('pancake.loadPages')}
            </Button>
          </div>
          <p className={cn('text-xs', status.data?.envToken ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>
            {status.data?.envToken ? t('pancake.envReady') : t('pancake.envMissing')}
          </p>
        </div>
        {pages ? (
          <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
            {pages.map((p) => (
              <li key={p.id}>
                <label className={cn('flex items-center gap-3 px-3 py-2 text-sm', p.added ? 'opacity-60' : 'cursor-pointer hover:bg-muted/60')}>
                  <Checkbox checked={p.added || picked.has(p.id)} disabled={p.added} onCheckedChange={() => toggle(p.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block truncate font-mono text-[11px] text-muted-foreground">{p.id}{p.role ? ` · ${p.role}` : ''}</span>
                  </span>
                  <PlatformTag platform={p.platform === 'instagram_official' ? 'instagram' : p.platform} />
                  {p.added ? <span className="text-[11px] text-emerald-700 dark:text-emerald-400">{t('pancake.alreadyAdded')}</span> : !p.activated ? <span className="text-[11px] text-amber-700 dark:text-amber-400">{t('pancake.inactive')}</span> : null}
                </label>
              </li>
            ))}
          </ul>
        ) : null}
        {pages ? (
          <label className="flex items-start gap-2 text-sm">
            <Checkbox className="mt-0.5" checked={readOnly} onCheckedChange={(v) => setReadOnly(v === true)} />
            <span><span className="font-medium">{t('pancake.readOnly')}</span><span className="block text-xs text-muted-foreground">{t('pancake.readOnlyHint')}</span></span>
          </label>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>{t('common.cancel')}</Button>
          <Button type="button" disabled={!picked.size || userConnect.isPending} onClick={connect}>
            {userConnect.isPending ? t('pancake.connecting') : t('pancake.connectSelected', { count: picked.size })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
