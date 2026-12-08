// [BW] Kênh bán: thẻ từng sàn (nối khoá API, kiểm, đồng bộ ngay, tự đồng bộ), nhập CSV cho kênh không có API, nhật ký đồng bộ.
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { BookOpen, CheckCircle2, CircleAlert, FileUp, KeyRound, Link2Off, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { COM_CHANNEL_FIELDS, COM_CHANNEL_IDS, type ComChannel, type ComChannelId, type ComCsvResult } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useRole } from '@/lib/auth'
import { useTx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { commerceApi, errText, useChannels, useComMutation } from './commerce-api'
import { ChannelMark, timeAgo, vndShort } from './ui'
import { ZaloOaCard } from './zalo-oa-card'

export function ChannelsTab() {
  const tx = useTx()
  const role = useRole()
  const { data, isLoading } = useChannels()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<ComChannel | null>(null)
  const importOpen = params.get('import') === '1'
  const setImport = (v: boolean) => {
    const n = new URLSearchParams(params)
    if (v) n.set('import', '1')
    else n.delete('import')
    setParams(n, { replace: true })
  }
  const items = data?.items ?? []
  const api = items.filter((c) => c.api)
  const manual = items.filter((c) => !c.api)

  return (
    <div className="flex flex-col gap-5">
      <section>
        <div className="mb-2.5 flex flex-wrap items-end gap-2">
          <div className="flex-1">
            <h2 className="font-display text-[19px] font-semibold">{tx('Marketplaces', 'Sàn thương mại điện tử')}</h2>
            <p className="text-[12.5px] text-muted-foreground">{tx('Orders sync every 10 minutes once keys are saved. Keys are encrypted on this machine.', 'Lưu khoá xong, đơn tự đồng bộ 10 phút một lần. Khoá được mã hoá trên máy này.')}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setImport(true)}><FileUp />{tx('Import CSV', 'Nhập CSV')}</Button>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {isLoading && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-52 rounded-[16px]" />)}
          {api.map((c) => <ApiChannelCard key={c.id} c={c} admin={role === 'admin'} onEdit={() => setEditing(c)} />)}
        </div>
      </section>

      <section>
        <h2 className="mb-2.5 font-display text-[19px] font-semibold">{tx('Own channels', 'Kênh riêng')}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {manual.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-[16px] border bg-card p-4 shadow-xs">
              <ChannelMark id={c.id} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold">{c.name}</div>
                <div className="text-[12px] text-muted-foreground">{tx('{n} orders · {r} in 30 days', '{n} đơn · {r} trong 30 ngày', { n: c.orders30d, r: vndShort(c.revenue30d) })}</div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setImport(true)}><FileUp />CSV</Button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2.5 font-display text-[19px] font-semibold">{tx('Customer care', 'Chăm sóc khách')}</h2>
        <ZaloOaCard />
      </section>

      {!!data?.log.length && (
        <section className="rounded-[16px] border bg-card shadow-xs">
          <h3 className="px-4 pt-3.5 pb-2 text-[14px] font-semibold">{tx('Sync log', 'Nhật ký đồng bộ')}</h3>
          <ul className="divide-y">
            {data.log.slice(0, 10).map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-2 text-[12.5px]">
                {l.ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <CircleAlert className="size-4 text-destructive" />}
                <ChannelMark id={l.channelId} />
                <span className="flex-1 truncate">{l.ok ? tx('{f} fetched · {c} new · {u} updated', 'lấy {f} · mới {c} · cập nhật {u}', { f: l.fetched, c: l.created, u: l.updated }) : l.error}</span>
                <span className="text-muted-foreground">{timeAgo(l.startedAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CredentialsDialog channel={editing} onClose={() => setEditing(null)} />
      <CsvDialog open={importOpen} onClose={() => setImport(false)} channels={items} />
    </div>
  )
}

function ApiChannelCard({ c, admin, onEdit }: { c: ComChannel; admin: boolean; onEdit: () => void }) {
  const tx = useTx()
  const test = useComMutation(() => commerceApi.test(c.id), (r) => (r.ok ? toast.success(tx('Connected{s}', 'Đã nối{s}', { s: r.shopName ? `: ${r.shopName}` : '' })) : toast.error(r.error ?? '')))
  const sync = useComMutation(() => commerceApi.sync(c.id), (l) => (l.ok ? toast.success(tx('{c} new orders, {u} updated', '{c} đơn mới, {u} đơn cập nhật', { c: l.created, u: l.updated })) : toast.error(l.error ?? '')))
  const auto = useComMutation((v: boolean) => commerceApi.saveChannel(c.id, { autoSync: v, fields: {} }))
  const disconnect = useComMutation(() => commerceApi.disconnect(c.id))
  const badge =
    c.status === 'da-noi'
      ? { cls: 'bg-ok text-ok-foreground', text: tx('Connected', 'Đã nối') }
      : c.status === 'loi'
        ? { cls: 'bg-destructive/10 text-destructive', text: tx('Needs attention', 'Cần xử lý') }
        : { cls: 'bg-muted text-muted-foreground', text: tx('Not connected', 'Chưa nối') }
  return (
    <div className="flex flex-col rounded-[16px] border bg-card p-4 shadow-xs">
      <div className="flex items-start gap-3">
        <ChannelMark id={c.id} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">{c.name}</div>
          <div className="truncate text-[12px] text-muted-foreground">{c.shopName || tx('No shop linked yet', 'Chưa gắn shop')}</div>
        </div>
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', badge.cls)}>{badge.text}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
        <div className="rounded-[10px] bg-inner px-2.5 py-2"><div className="font-display text-[18px] font-semibold tabular-nums">{c.orders30d}</div><span className="text-muted-foreground">{tx('orders · 30d', 'đơn · 30 ngày')}</span></div>
        <div className="rounded-[10px] bg-inner px-2.5 py-2"><div className="font-display text-[18px] font-semibold tabular-nums">{vndShort(c.revenue30d)}</div><span className="text-muted-foreground">{tx('revenue · 30d', 'doanh thu · 30 ngày')}</span></div>
      </div>
      {c.lastError && <p className="mt-2 line-clamp-2 text-[12px] text-destructive">{c.lastError}</p>}
      <p className="mt-2 text-[11.5px] text-muted-foreground">{c.lastSyncAt ? tx('Last sync {t}', 'Đồng bộ lần cuối {t}', { t: timeAgo(c.lastSyncAt) }) : tx('Never synced', 'Chưa đồng bộ lần nào')}</p>
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
        {admin && <Button size="sm" variant={c.hasCredentials ? 'outline' : 'default'} onClick={onEdit}><KeyRound />{c.hasCredentials ? tx('Keys', 'Khoá') : tx('Connect', 'Kết nối')}</Button>}
        {c.hasCredentials && (
          <>
            <Button size="sm" variant="ghost" disabled={test.isPending} onClick={() => test.mutate(undefined)}>{test.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{tx('Test', 'Kiểm')}</Button>
            <Button size="sm" variant="ghost" disabled={sync.isPending} onClick={() => sync.mutate(undefined)}>{sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}{tx('Sync now', 'Đồng bộ')}</Button>
          </>
        )}
        {c.docs && <Button size="icon" variant="ghost" className="ml-auto size-8" asChild title={tx('Developer docs', 'Tài liệu cho nhà phát triển')}><a href={c.docs} target="_blank" rel="noreferrer"><BookOpen /></a></Button>}
      </div>
      {c.hasCredentials && admin && (
        <div className="mt-2.5 flex items-center gap-2 border-t pt-2.5 text-[12px]">
          <Switch checked={c.autoSync} onCheckedChange={(v) => auto.mutate(v)} />
          <span className="flex-1">{tx('Auto-sync every 10 min', 'Tự đồng bộ 10 phút/lần')}</span>
          <Button size="sm" variant="ghost" className="h-7 text-muted-foreground" onClick={() => disconnect.mutate(undefined)}><Link2Off />{tx('Remove keys', 'Gỡ khoá')}</Button>
        </div>
      )}
    </div>
  )
}

function CredentialsDialog({ channel, onClose }: { channel: ComChannel | null; onClose: () => void }) {
  const tx = useTx()
  const [vals, setVals] = useState<Record<string, string>>({})
  const [shopName, setShopName] = useState('')
  useEffect(() => { setVals({}); setShopName(channel?.shopName ?? '') }, [channel])
  const save = useComMutation(
    async () => {
      const ch = await commerceApi.saveChannel(channel!.id, { shopName, fields: vals })
      const t = await commerceApi.test(channel!.id)
      return { ch, t }
    },
    ({ t }) => {
      if (t.ok) toast.success(tx('Keys work{s}. First sync pulls the last 30 days.', 'Khoá dùng được{s}. Lần đồng bộ đầu lấy 30 ngày gần nhất.', { s: t.shopName ? ` (${t.shopName})` : '' }))
      else toast.error(tx('Saved, but the test failed: {e}', 'Đã lưu nhưng kiểm khoá lỗi: {e}', { e: t.error ?? '' }))
      onClose()
    },
  )
  const fields = channel && channel.id in COM_CHANNEL_FIELDS ? COM_CHANNEL_FIELDS[channel.id as keyof typeof COM_CHANNEL_FIELDS] : []
  return (
    <Dialog open={!!channel} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        {channel && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><ChannelMark id={channel.id} />{tx('Connect {n}', 'Kết nối {n}', { n: channel.name })}</DialogTitle>
              <DialogDescription>
                {tx('Create an app on the marketplace developer portal, authorise the Bluewind shop, then paste the keys. Leave a field empty to keep the saved value.', 'Tạo ứng dụng trên cổng nhà phát triển của sàn, uỷ quyền shop Bluewind, rồi dán khoá. Ô để trống = giữ giá trị đã lưu.')}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <div>
                <Label className="text-[12.5px]">{tx('Shop name (optional)', 'Tên shop (tuỳ chọn)')}</Label>
                <Input className="mt-1.5" value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Bluewind Official" />
              </div>
              {fields.map((f) => (
                <div key={f.key}>
                  <Label className="flex items-center gap-2 text-[12.5px]">{f.label}{channel.savedFields.includes(f.key) && <span className="rounded-full bg-ok px-1.5 text-[10.5px] text-ok-foreground">{tx('saved', 'đã lưu')}</span>}</Label>
                  <Input className="mt-1.5 font-mono text-[12.5px]" type={f.secret ? 'password' : 'text'} autoComplete="off" value={vals[f.key] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} placeholder={channel.savedFields.includes(f.key) ? '••••••••' : ''} />
                  {f.hint && <p className="mt-1 text-[11.5px] text-muted-foreground">{f.hint}</p>}
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>{tx('Cancel', 'Huỷ')}</Button>
              <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>{save.isPending && <Loader2 className="animate-spin" />}{tx('Save & test', 'Lưu và kiểm')}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function CsvDialog({ open, onClose, channels }: { open: boolean; onClose: () => void; channels: ComChannel[] }) {
  const tx = useTx()
  const [channel, setChannel] = useState<ComChannelId>('shopee')
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ComCsvResult | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const run = useComMutation(async () => commerceApi.importCsv(channel, await file!.text()), setResult)
  useEffect(() => { if (!open) { setFile(null); setResult(null) } }, [open])
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{tx('Import orders from CSV', 'Nhập đơn từ file CSV')}</DialogTitle>
          <DialogDescription>{tx('Export orders from Shopee, TikTok Shop, Lazada, Pancake, Sapo… as CSV. Columns are detected automatically; re-importing the same file never duplicates orders.', 'Xuất đơn ở Shopee, TikTok Shop, Lazada, Pancake, Sapo… ra CSV. App tự dò cột; nhập lại cùng file không bị trùng đơn.')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div>
            <Label className="text-[12.5px]">{tx('Channel', 'Kênh')}</Label>
            <Select value={channel} onValueChange={(v) => setChannel(v as ComChannelId)}>
              <SelectTrigger className="mt-1.5 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{COM_CHANNEL_IDS.map((id) => <SelectItem key={id} value={id}>{channels.find((c) => c.id === id)?.name ?? id}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <button type="button" onClick={() => inputRef.current?.click()} className="flex flex-col items-center gap-1.5 rounded-[14px] border-2 border-dashed border-tint-border bg-tint/30 px-4 py-6 text-[13px] hover:bg-tint/50">
            <FileUp className="size-6 text-violet-600 dark:text-violet-300" />
            {file ? <b>{file.name}</b> : tx('Choose a .csv file', 'Chọn file .csv')}
            <span className="text-[11.5px] text-muted-foreground">{tx('Excel files: “Save as CSV UTF-8” first.', 'File Excel: lưu thành “CSV UTF-8” trước.')}</span>
          </button>
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null) }} />
          {result && (
            <div className="rounded-[12px] bg-inner p-3 text-[12.5px]">
              <p><b>{result.orders}</b> {tx('orders read', 'đơn đọc được')} · <b className="text-ok-foreground">{result.created}</b> {tx('new', 'mới')} · <b>{result.updated}</b> {tx('updated', 'cập nhật')}</p>
              {result.skipped.length > 0 && <ul className="mt-1.5 list-disc pl-4 text-warn-foreground">{result.skipped.slice(0, 5).map((s, i) => <li key={i}>{s.row ? tx('Row {r}: ', 'Dòng {r}: ', { r: s.row }) : ''}{s.reason}</li>)}</ul>}
              <details className="mt-1.5 text-muted-foreground"><summary className="cursor-pointer">{tx('Detected columns', 'Cột đã nhận')}</summary>
                <ul className="mt-1 grid grid-cols-2 gap-x-3">{Object.entries(result.columns).map(([k, v]) => <li key={k}>{k}: <span className={v ? 'text-foreground' : ''}>{v ?? '—'}</span></li>)}</ul>
              </details>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{result ? tx('Close', 'Đóng') : tx('Cancel', 'Huỷ')}</Button>
          <Button disabled={!file || run.isPending} onClick={() => run.mutate(undefined, { onError: (e) => toast.error(errText(e)) })}>{run.isPending && <Loader2 className="animate-spin" />}{tx('Import', 'Nhập')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
