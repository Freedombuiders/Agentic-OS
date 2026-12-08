// [BW] Đơn hàng: lọc theo trạng thái / kênh, tìm theo mã đơn, tên, số điện thoại; bấm dòng mở chi tiết.
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, ExternalLink, MapPin, Phone, Search, UserRound } from 'lucide-react'
import { COM_CHANNEL_IDS, COM_CHANNEL_META, COM_ORDER_STATUSES, type ComChannelId, type ComOrder, type ComOrderStatus } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { crmHref } from '@/features/crm/routes'
import { useTx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { commerceApi, useComMutation, useOrder, useOrders } from './commerce-api'
import { CHANNEL_SHORT, ChannelMark, ColorDot, StatusPill, statusText, timeAgo, vnd } from './ui'

const PAGE = 30

export function OrdersTab() {
  const tx = useTx()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const channel = params.get('channel') ?? ''
  const [q, setQ] = useState(params.get('q') ?? '')
  const [debounced, setDebounced] = useState(q)
  const [page, setPage] = useState(0)
  const openId = Number(params.get('order') ?? 0) || null
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => setPage(0), [status, channel, debounced])

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }
  const { data, isLoading } = useOrders({ status: status || undefined, channel: channel || undefined, q: debounced || undefined, limit: PAGE, offset: page * PAGE })
  const counts = data?.counts

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1 rounded-[12px] border bg-card p-1 shadow-xs">
        {(['', ...COM_ORDER_STATUSES] as const).map((s) => (
          <button
            key={s || 'all'}
            type="button"
            onClick={() => set('status', s)}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] font-medium transition-colors', status === s ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
          >
            {s ? statusText(s) : tx('All', 'Tất cả')}
            <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', status === s ? 'bg-white/20' : 'bg-muted')}>{counts ? (s ? counts[s] : counts.all) : '·'}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Order ID, name or phone…', 'Mã đơn, tên hoặc số điện thoại…')} className="h-9 pl-8" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => set('channel', '')} className={cn('h-8 rounded-full border px-3 text-[12.5px]', !channel ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}>{tx('All channels', 'Mọi kênh')}</button>
          {COM_CHANNEL_IDS.map((id) => (
            <button key={id} type="button" onClick={() => set('channel', channel === id ? '' : id)} className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[12.5px]', channel === id ? 'border-primary bg-tint text-tint-foreground ring-1 ring-tint-border' : 'bg-card hover:bg-muted')}>
              <ChannelMark id={id} />{CHANNEL_SHORT[id]}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-[16px] border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-[13px]">
            <thead className="bg-inner text-left text-[11.5px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-2.5">{tx('Order', 'Đơn')}</th>
                <th className="px-3 py-2.5">{tx('Customer', 'Khách')}</th>
                <th className="px-3 py-2.5">{tx('Items', 'Sản phẩm')}</th>
                <th className="px-3 py-2.5 text-right">{tx('Total', 'Tổng')}</th>
                <th className="px-3 py-2.5">{tx('Status', 'Trạng thái')}</th>
                <th className="px-4 py-2.5 text-right">{tx('Placed', 'Đặt lúc')}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className="border-t"><td colSpan={6} className="px-4 py-2.5"><Skeleton className="h-8 w-full" /></td></tr>
              ))}
              {data?.items.map((o) => (
                <tr key={o.id} onClick={() => set('order', String(o.id))} className={cn('cursor-pointer border-t transition-colors hover:bg-tint/40', openId === o.id && 'bg-tint/60')}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2"><ChannelMark id={o.channelId} /><span className="font-mono text-[12.5px] font-medium">{o.extId}</span></div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium">{o.customerName || '—'}</div>
                    <div className="text-[12px] text-muted-foreground">{o.phone || o.province}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {o.items.map((it, i) => (
                        <span key={i} className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-px text-[11.5px]', !it.sku && 'border-dashed border-warn-border text-warn-foreground')} title={it.sku || tx('Not matched to a SKU', 'Chưa khớp SKU')}>
                          {it.color && <ColorDot color={it.color} className="size-2.5" />}{it.color || it.name.slice(0, 18)}{it.size && ` · ${it.size}`}{it.qty > 1 && ` ×${it.qty}`}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums">{vnd(o.totalVnd)}</td>
                  <td className="px-3 py-2.5"><StatusPill status={o.status} /></td>
                  <td className="px-4 py-2.5 text-right text-[12px] whitespace-nowrap text-muted-foreground">{timeAgo(o.orderedAt)}</td>
                </tr>
              ))}
              {data && data.items.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">{tx('No orders match.', 'Không có đơn nào khớp.')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {data && data.total > PAGE && (
          <div className="flex items-center justify-end gap-2 border-t px-4 py-2 text-[12.5px] text-muted-foreground">
            <span>{page * PAGE + 1}–{Math.min(data.total, (page + 1) * PAGE)} / {data.total}</span>
            <Button size="icon" variant="ghost" className="size-7" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft /></Button>
            <Button size="icon" variant="ghost" className="size-7" disabled={(page + 1) * PAGE >= data.total} onClick={() => setPage((p) => p + 1)}><ChevronRight /></Button>
          </div>
        )}
      </div>
      <OrderSheet id={openId} onClose={() => set('order', '')} />
    </div>
  )
}

const FLOW: ComOrderStatus[] = ['cho-xac-nhan', 'cho-lay-hang', 'dang-giao', 'da-giao']

function OrderSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const tx = useTx()
  const { data: o } = useOrder(id)
  return (
    <Sheet open={!!id} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-[480px]">
        {o ? <OrderDetail o={o} /> : <SheetHeader><SheetTitle>{tx('Loading…', 'Đang tải…')}</SheetTitle></SheetHeader>}
      </SheetContent>
    </Sheet>
  )
}

function OrderDetail({ o }: { o: ComOrder }) {
  const tx = useTx()
  const [note, setNote] = useState(o.note)
  const [reason, setReason] = useState(o.returnReason)
  useEffect(() => { setNote(o.note); setReason(o.returnReason) }, [o.id, o.note, o.returnReason])
  const patch = useComMutation((p: Parameters<typeof commerceApi.patchOrder>[1]) => commerceApi.patchOrder(o.id, p))
  const manual = !COM_CHANNEL_META[o.channelId].api
  const stepIdx = FLOW.indexOf(o.status)
  const goods = o.items.reduce((s, it) => s + it.qty * it.priceVnd, 0)

  return (
    <>
      <SheetHeader className="border-b bg-inner/60 pb-4">
        <div className="flex items-center gap-2.5">
          <ChannelMark id={o.channelId as ComChannelId} size="lg" />
          <div className="min-w-0">
            <SheetTitle className="font-mono text-[16px]">{o.extId}</SheetTitle>
            <SheetDescription className="text-[12.5px]">
              {COM_CHANNEL_META[o.channelId].name} · {new Date(o.orderedAt).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })}
            </SheetDescription>
          </div>
          <div className="ml-auto"><StatusPill status={o.status} /></div>
        </div>
        {o.isDemo && <p className="mt-2 text-[11.5px] text-violet-700 dark:text-violet-300">{tx('Sample order', 'Đơn mẫu')}</p>}
      </SheetHeader>

      <div className="flex flex-col gap-5 p-4">
        {stepIdx >= 0 ? (
          <ol className="grid grid-cols-4 gap-1">
            {FLOW.map((s, i) => (
              <li key={s} className="flex flex-col gap-1.5">
                <span className={cn('h-1.5 rounded-full', i <= stepIdx ? 'bg-primary' : 'bg-muted')} />
                <span className={cn('text-[11px] leading-tight', i <= stepIdx ? 'font-medium text-foreground' : 'text-muted-foreground')}>{statusText(s)}</span>
              </li>
            ))}
          </ol>
        ) : null}

        <section className="rounded-[12px] border p-3">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold"><UserRound className="size-4 text-muted-foreground" />{o.customerName || tx('Unknown buyer', 'Chưa rõ tên')}</div>
          {o.phone && <div className="mt-1.5 flex items-center gap-2 text-[13px]"><Phone className="size-3.5 text-muted-foreground" />{o.phone}</div>}
          {o.address && <div className="mt-1 flex items-start gap-2 text-[13px] text-muted-foreground"><MapPin className="mt-0.5 size-3.5 shrink-0" />{o.address}</div>}
          <div className="mt-2.5 flex flex-wrap gap-2">
            {o.contactId ? (
              <Button size="sm" variant="outline" className="h-7" asChild><Link to={crmHref('customers', { id: o.contactId })}><ExternalLink />{tx('Open CRM profile', 'Mở hồ sơ CRM')}</Link></Button>
            ) : (
              <span className="text-[12px] text-muted-foreground">{tx('Phone hidden by the marketplace: not linked to CRM.', 'Sàn che số điện thoại: chưa nối được với CRM.')}</span>
            )}
          </div>
        </section>

        <section>
          <h4 className="mb-2 text-[12px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">{tx('Items', 'Sản phẩm')}</h4>
          <ul className="flex flex-col gap-2">
            {o.items.map((it, i) => (
              <li key={i} className="flex items-center gap-3 rounded-[12px] border p-2.5">
                <span className="flex size-11 items-center justify-center rounded-[10px] bg-inner"><ColorDot color={it.color} className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{it.name}</div>
                  <div className="text-[12px] text-muted-foreground">{[it.color, it.size && `size ${it.size}`].filter(Boolean).join(' · ') || '—'} {it.sku ? <span className="font-mono">· {it.sku}</span> : <span className="text-warn-foreground">· {tx('no SKU match', 'chưa khớp SKU')}</span>}</div>
                </div>
                <div className="text-right text-[13px] tabular-nums">{it.qty} × {vnd(it.priceVnd)}</div>
              </li>
            ))}
          </ul>
          <dl className="mt-3 grid grid-cols-2 gap-y-1 text-[13px]">
            <dt className="text-muted-foreground">{tx('Goods', 'Tiền hàng')}</dt><dd className="text-right tabular-nums">{vnd(goods)}</dd>
            <dt className="text-muted-foreground">{tx('Shipping', 'Phí ship')}</dt><dd className="text-right tabular-nums">{vnd(o.shippingVnd)}</dd>
            {o.discountVnd > 0 && <><dt className="text-muted-foreground">{tx('Discounts', 'Giảm giá')}</dt><dd className="text-right tabular-nums">−{vnd(o.discountVnd)}</dd></>}
            <dt className="font-semibold">{tx('Total', 'Tổng')}</dt><dd className="text-right font-display text-[18px] font-semibold tabular-nums">{vnd(o.totalVnd)}</dd>
            <dt className="text-muted-foreground">{tx('Payment', 'Thanh toán')}</dt><dd className="text-right">{o.paymentMethod || '—'}{o.cod ? ' · COD' : ''}</dd>
            {o.extStatus && <><dt className="text-muted-foreground">{tx('Marketplace status', 'Trạng thái trên sàn')}</dt><dd className="text-right font-mono text-[12px]">{o.extStatus}</dd></>}
          </dl>
        </section>

        <section className="flex flex-col gap-2">
          <h4 className="text-[12px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">{tx('Handle', 'Xử lý')}</h4>
          {manual ? (
            <Select value={o.status} onValueChange={(v) => patch.mutate({ status: v as ComOrderStatus })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{COM_ORDER_STATUSES.map((s) => <SelectItem key={s} value={s}>{statusText(s)}</SelectItem>)}</SelectContent>
            </Select>
          ) : (
            <p className="text-[12px] text-muted-foreground">{tx('Status follows the marketplace; it updates on every sync.', 'Trạng thái theo sàn, tự cập nhật mỗi lần đồng bộ.')}</p>
          )}
          {(o.status === 'hoan-tra' || reason) && (
            <Input value={reason} onChange={(e) => setReason(e.target.value)} onBlur={() => reason !== o.returnReason && patch.mutate({ returnReason: reason })} placeholder={tx('Return reason (e.g. size exchange)', 'Lý do hoàn (vd đổi size lần đầu)')} />
          )}
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={tx('Internal note…', 'Ghi chú nội bộ…')} />
          <div className="flex justify-end">
            <Button size="sm" disabled={note === o.note || patch.isPending} onClick={() => patch.mutate({ note })}>{tx('Save note', 'Lưu ghi chú')}</Button>
          </div>
        </section>
      </div>
    </>
  )
}
