// [BW] Tổng quan bán hàng: số liệu chính, doanh thu 30 ngày theo kênh, việc cần làm ngay, size/màu/tỉnh bán chạy.
import { useMemo } from 'react'
import { Link } from 'react-router'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowRight, Boxes, MessageCircle, PackageCheck, Plug, ReceiptText, RotateCcw, ShoppingBag, Sparkles, TrendingUp, Upload, Users } from 'lucide-react'
import { COM_CHANNEL_IDS, COM_CHANNEL_META, type ComChannelId } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { useSystemSummary } from '@/lib/system-summary'
import { useRole } from '@/lib/auth'
import { useTx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { commerceApi, useComMutation, useComSummary } from './commerce-api'
import { CH_COLOR, CHANNEL_SHORT, ChannelMark, ColorDot, Kpi, Panel, vnd, vndShort } from './ui'

export function salesHref(tab: 'overview' | 'orders' | 'inventory' | 'channels', params: Record<string, string> = {}): string {
  const q = new URLSearchParams(tab === 'overview' ? params : { tab, ...params }).toString()
  return q ? `/sales?${q}` : '/sales'
}

export function EmptySales() {
  const tx = useTx()
  const role = useRole()
  const seed = useComMutation(commerceApi.seedDemo)
  return (
    <div className="relative overflow-hidden rounded-[20px] border bg-card p-6 shadow-sm md:p-8">
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full bg-violet-300/40 blur-3xl dark:bg-violet-700/30" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 left-10 size-64 rounded-full bg-fuchsia-300/40 blur-3xl dark:bg-fuchsia-800/20" />
      <div className="relative max-w-2xl">
        <p className="text-[12px] font-semibold tracking-[0.12em] text-violet-600 uppercase dark:text-violet-300">{tx('Multi-channel sales', 'Bán hàng đa kênh')}</p>
        <h2 className="mt-2 font-display text-[30px] leading-tight font-semibold">{tx('Every order, one place.', 'Mọi đơn hàng, một chỗ.')}</h2>
        <p className="mt-2 text-[14px] text-muted-foreground">
          {tx(
            'Orders from TikTok Shop, Shopee, Lazada, the website and the store land here. Stock is tracked per size, and every buyer becomes a CRM customer your Zalo care bot can recognise.',
            'Đơn từ TikTok Shop, Shopee, Lazada, website và cửa hàng về chung một chỗ. Kho trừ theo từng size, mỗi người mua thành khách trong CRM để bot chăm sóc Zalo nhận ra.',
          )}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild><Link to={salesHref('channels')}><Plug />{tx('Connect a marketplace', 'Nối sàn')}</Link></Button>
          <Button variant="outline" asChild><Link to={salesHref('channels', { import: '1' })}><Upload />{tx('Import a CSV export', 'Nhập file CSV')}</Link></Button>
          {role === 'admin' && (
            <Button variant="ghost" disabled={seed.isPending} onClick={() => seed.mutate(undefined)}>
              <Sparkles />{seed.isPending ? tx('Loading…', 'Đang nạp…') : tx('Preview with sample data', 'Xem thử bằng dữ liệu mẫu')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export function DemoBanner() {
  const tx = useTx()
  const role = useRole()
  const clear = useComMutation(commerceApi.clearDemo)
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-dashed border-violet-300 bg-violet-50/70 px-3.5 py-2 text-[12.5px] text-violet-900 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
      <Sparkles className="size-4" />
      <span className="flex-1">{tx('You are looking at sample data (phone numbers start with 0000). Clear it before connecting real channels.', 'Đang xem dữ liệu mẫu (số điện thoại bắt đầu 0000). Xoá trước khi nối kênh thật.')}</span>
      {role === 'admin' && (
        <Button size="sm" variant="outline" className="h-7" disabled={clear.isPending} onClick={() => clear.mutate(undefined)}>
          {tx('Clear sample data', 'Xoá dữ liệu mẫu')}
        </Button>
      )}
    </div>
  )
}

export function OverviewTab() {
  const tx = useTx()
  const { data: s, isLoading } = useComSummary()
  const sys = useSystemSummary()

  const chartConfig = useMemo(
    () => Object.fromEntries(COM_CHANNEL_IDS.map((id) => [id, { label: CHANNEL_SHORT[id], color: CH_COLOR[id] }])) as ChartConfig,
    [],
  )
  const active = useMemo(() => COM_CHANNEL_IDS.filter((id) => s?.byChannel.some((c) => c.channelId === id)), [s])

  if (isLoading || !s) return <div className="grid gap-3 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32 rounded-[16px]" />)}</div>
  if (!s.hasData) return <EmptySales />

  const delta = s.d7.prevRevenue > 0 ? ((s.d7.revenue - s.d7.prevRevenue) / s.d7.prevRevenue) * 100 : null
  const totalRev = s.byChannel.reduce((a, c) => a + c.revenue, 0) || 1
  const maxSize = Math.max(1, ...s.bySize.map((x) => x.qty))
  const todo = [
    { show: s.byStatus['cho-xac-nhan'] > 0, icon: ReceiptText, n: s.byStatus['cho-xac-nhan'], text: tx('orders to confirm', 'đơn chờ xác nhận'), to: salesHref('orders', { status: 'cho-xac-nhan' }), warn: true },
    { show: s.byStatus['cho-lay-hang'] > 0, icon: PackageCheck, n: s.byStatus['cho-lay-hang'], text: tx('orders to pack & hand over', 'đơn chờ đóng gói, giao vận chuyển'), to: salesHref('orders', { status: 'cho-lay-hang' }) },
    { show: s.lowStock.length > 0, icon: AlertTriangle, n: s.lowStock.length, text: tx('sizes running low', 'size sắp hết hàng'), to: salesHref('inventory'), warn: true },
    { show: sys.zalo.needReply > 0, icon: MessageCircle, n: sys.zalo.needReply, text: tx('Zalo chats waiting for a reply', 'tin Zalo chờ trả lời'), to: '/care' },
    { show: s.byStatus['hoan-tra'] > 0, icon: RotateCcw, n: s.byStatus['hoan-tra'], text: tx('returns / size exchanges (30 days)', 'đơn hoàn / đổi size (30 ngày)'), to: salesHref('orders', { status: 'hoan-tra' }) },
  ].filter((x) => x.show)

  return (
    <div className="flex flex-col gap-3.5">
      {s.hasDemo && <DemoBanner />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi tone="brand" icon={TrendingUp} label={tx('Revenue · last 7 days', 'Doanh thu 7 ngày')} value={vndShort(s.d7.revenue)} delta={delta} hint={tx('vs previous 7 days', 'so với 7 ngày trước')} />
        <Kpi icon={ShoppingBag} label={tx('Today', 'Hôm nay')} value={vndShort(s.today.revenue)} hint={tx('{n} orders', '{n} đơn', { n: s.today.orders })} />
        <Kpi icon={ReceiptText} label={tx('Average order · 30 days', 'Giá trị đơn TB · 30 ngày')} value={vndShort(s.d30.aov)} hint={tx('{n} orders in 30 days', '{n} đơn trong 30 ngày', { n: s.d30.orders.toLocaleString('vi-VN') })} />
        <Kpi icon={Users} tone={s.d30.returnRate > 8 ? 'warn' : 'ok'} label={tx('Customers', 'Khách hàng')} value={s.newCustomers.toLocaleString('vi-VN')} hint={tx('new · {r} repeat · {p}% returns', 'mới · {r} mua lại · hoàn {p}%', { r: s.repeatCustomers, p: s.d30.returnRate })} />
      </div>

      <div className="grid gap-3.5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title={tx('Revenue by channel · 30 days', 'Doanh thu theo kênh · 30 ngày')} description={vnd(s.d30.revenue)}>
          <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
            <AreaChart data={s.daily} margin={{ left: 4, right: 8, top: 8 }}>
              <defs>
                {active.map((id) => (
                  <linearGradient key={id} id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={`var(--color-${id})`} stopOpacity={0.55} />
                    <stop offset="95%" stopColor={`var(--color-${id})`} stopOpacity={0.05} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={(d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`} />
              <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => vndShort(v)} />
              <ChartTooltip content={<ChartTooltipContent indicator="dot" formatter={(v, name) => (
                <div className="flex w-full items-center justify-between gap-3"><span className="text-muted-foreground">{CHANNEL_SHORT[name as ComChannelId] ?? name}</span><b className="tabular-nums">{vnd(Number(v))}</b></div>
              )} />} />
              {active.map((id) => <Area key={id} dataKey={id} type="monotone" stackId="a" stroke={`var(--color-${id})`} fill={`url(#fill-${id})`} strokeWidth={1.6} />)}
            </AreaChart>
          </ChartContainer>
          <div className="mt-3 flex flex-col gap-2">
            {s.byChannel.map((c) => (
              <div key={c.channelId} className="flex items-center gap-2.5 text-[12.5px]">
                <ChannelMark id={c.channelId} />
                <span className="w-24 shrink-0 font-medium">{COM_CHANNEL_META[c.channelId].name.replace(' bluewind.vn', '')}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full" style={{ width: `${(c.revenue / totalRev) * 100}%`, background: CH_COLOR[c.channelId] }} />
                </div>
                <span className="w-20 text-right tabular-nums">{vndShort(c.revenue)}</span>
                <span className="w-12 text-right text-muted-foreground tabular-nums">{Math.round((c.revenue / totalRev) * 100)}%</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={tx('Do now', 'Việc cần làm ngay')}>
          {todo.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">{tx('All caught up.', 'Không có việc gấp.')}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {todo.map((x) => (
                <li key={x.text}>
                  <Link to={x.to} className={cn('group flex items-center gap-3 rounded-[12px] border px-3 py-2.5 transition-colors hover:border-tint-border hover:bg-tint/40', x.warn && 'border-warn-border bg-warn/60')}>
                    <span className={cn('flex size-8 items-center justify-center rounded-[9px]', x.warn ? 'bg-warn text-warn-foreground' : 'bg-tint text-tint-foreground')}><x.icon className="size-4" /></span>
                    <span className="flex-1 text-[13px] leading-snug"><b className="font-display text-[17px] tabular-nums">{x.n}</b> {x.text}</span>
                    <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {s.lowStock.length > 0 && (
            <div className="mt-3 rounded-[12px] bg-inner p-3">
              <p className="mb-2 text-[11.5px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">{tx('Running low', 'Sắp hết')}</p>
              <div className="flex flex-wrap gap-1.5">
                {s.lowStock.map((k) => (
                  <span key={k.sku} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-[12px]">
                    <ColorDot color={k.color} />{k.color} · {k.size}
                    <b className={cn('tabular-nums', k.stock <= 5 ? 'text-destructive' : 'text-warn-foreground')}>{k.stock}</b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-3">
        <Panel title={tx('Sizes sold · 30 days', 'Size bán ra · 30 ngày')} description={tx('Plan restocks and size advice from this curve.', 'Dựa vào đường này để nhập hàng và tư vấn size.')}>
          <ChartContainer config={{ qty: { label: tx('Pairs', 'Đôi'), color: 'var(--chart-2)' } }} className="aspect-auto h-[190px] w-full">
            <BarChart data={s.bySize} margin={{ top: 8, left: -18, right: 4 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="size" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
              <Bar dataKey="qty" radius={[7, 7, 2, 2]} fill="var(--color-qty)" />
            </BarChart>
          </ChartContainer>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {tx('Best seller: size {s}', 'Bán chạy nhất: size {s}', { s: s.bySize.find((x) => x.qty === maxSize)?.size ?? '–' })}
          </p>
        </Panel>
        <Panel title={tx('Colours', 'Màu')}>
          <div className="flex flex-col gap-3 pt-1">
            {s.byColor.map((c) => {
              const tot = s.byColor.reduce((a, x) => a + x.qty, 0) || 1
              return (
                <div key={c.color}>
                  <div className="mb-1 flex items-center gap-2 text-[13px]"><ColorDot color={c.color} className="size-3.5" /><b className="font-medium">{c.color}</b><span className="ml-auto tabular-nums">{c.qty} {tx('pairs', 'đôi')}</span><span className="w-10 text-right text-muted-foreground tabular-nums">{Math.round((c.qty / tot) * 100)}%</span></div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-violet-300 to-violet-600" style={{ width: `${(c.qty / tot) * 100}%` }} /></div>
                </div>
              )
            })}
            <Link to={salesHref('inventory')} className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-medium text-violet-700 hover:underline dark:text-violet-300"><Boxes className="size-3.5" />{tx('Stock by size', 'Xem tồn kho theo size')}</Link>
          </div>
        </Panel>
        <Panel title={tx('Top provinces', 'Tỉnh thành mua nhiều')}>
          <ol className="flex flex-col gap-1.5 pt-1">
            {s.topProvinces.map((p, i) => (
              <li key={p.province} className="flex items-center gap-2.5 text-[13px]">
                <span className={cn('flex size-6 items-center justify-center rounded-full text-[11px] font-semibold', i === 0 ? 'bg-violet-700 text-white' : 'bg-muted text-muted-foreground')}>{i + 1}</span>
                <span className="flex-1">{p.province}</span>
                <span className="text-muted-foreground tabular-nums">{p.orders} {tx('orders', 'đơn')}</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  )
}
