// [BW] Dải "Hôm nay" ở Hub: sản phẩm chủ lực, doanh thu, đơn chờ xử lý, size sắp hết, tin Zalo chờ trả lời.
import { Link } from 'react-router'
import { ArrowRight, MessageCircle, PackageCheck, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react'
import { BW_BRAND } from '@aios/shared'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemSummary } from '@/lib/system-summary'
import { useTx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useComSummary } from '@/features/commerce/commerce-api'
import { ColorDot, vndShort } from '@/features/commerce/ui'

export function BluewindToday() {
  const tx = useTx()
  const { data: s, isLoading } = useComSummary()
  const sys = useSystemSummary()
  const delta = s && s.d7.prevRevenue > 0 ? Math.round(((s.d7.revenue - s.d7.prevRevenue) / s.d7.prevRevenue) * 100) : null

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(360px,1.5fr)_repeat(4,minmax(0,1fr))]">
      <Link
        to="/products"
        className="group relative flex min-h-[112px] items-center gap-3.5 sm:col-span-2 xl:col-span-1 overflow-hidden rounded-[16px] border bg-gradient-to-br from-violet-50 via-card to-fuchsia-50 p-3 pr-4 shadow-xs transition-shadow hover:shadow-md dark:from-violet-950/40 dark:to-fuchsia-950/30"
      >
        <img src="/media/product/anh-1.jpg" alt="" className="size-[84px] shrink-0 rounded-[12px] object-cover ring-1 ring-black/5 transition-transform group-hover:scale-[1.03]" />
        <div className="min-w-0">
          <div className="text-[10.5px] font-semibold tracking-[0.14em] text-violet-700 uppercase dark:text-violet-300">{tx('Hero product', 'Sản phẩm chủ lực')}</div>
          <div className="font-display text-[17px] leading-tight font-semibold whitespace-nowrap">German Trainer nữ retro</div>
          <div className="mt-0.5 flex items-center gap-1 text-[12px] whitespace-nowrap text-muted-foreground">699.000đ · size 35–40 · <ColorDot color="Be" /> Be <ColorDot color="Hồng" /> Hồng</div>
          <div className="mt-1 truncate font-display text-[12.5px] text-violet-800 italic dark:text-violet-200">“{BW_BRAND.promise.join(" — ")}”</div>
        </div>
      </Link>

      {isLoading || !s ? (
        Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[112px] rounded-[16px]" />)
      ) : (
        <>
          <Stat
            to="/sales"
            label={tx('Revenue today', 'Doanh thu hôm nay')}
            value={vndShort(s.today.revenue)}
            sub={
              delta === null ? tx('{n} orders', '{n} đơn', { n: s.today.orders }) : (
                <span className={cn('inline-flex items-center gap-1', delta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}>
                  {delta >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                  {tx('{d}% vs last 7 days', '{d}% so với 7 ngày trước', { d: `${delta >= 0 ? '+' : ''}${delta}` })}
                </span>
              )
            }
            demo={s.hasDemo}
          />
          <Stat
            to="/sales?tab=orders"
            label={tx('Orders to handle', 'Đơn cần xử lý')}
            value={String(s.pending)}
            sub={tx('waiting to confirm or pack', 'chờ xác nhận, chờ đóng gói')}
            icon={PackageCheck}
            tone={s.pending > 0 ? 'warn' : undefined}
          />
          <Link to="/sales?tab=inventory" className="flex min-h-[112px] flex-col rounded-[16px] border bg-card p-3.5 shadow-xs transition-colors hover:border-tint-border">
            <span className="text-[12px] text-muted-foreground">{tx('Sizes running low', 'Size sắp hết')}</span>
            {s.lowStock.length ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {s.lowStock.slice(0, 4).map((k) => (
                  <span key={k.sku} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium', k.stock <= 0 ? 'bg-destructive/10 text-destructive' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300')}>
                    <ColorDot color={k.color} />{k.size} · {k.stock}
                  </span>
                ))}
              </div>
            ) : (
              <span className="mt-1 font-display text-[22px] font-semibold">{tx('All good', 'Đủ hàng')}</span>
            )}
            <span className="mt-auto inline-flex items-center gap-1 pt-1 text-[11.5px] font-medium text-violet-700 dark:text-violet-300">{tx('Restock', 'Nhập thêm')}<ArrowRight className="size-3" /></span>
          </Link>
          <Stat
            to="/care"
            label={tx('Zalo waiting for reply', 'Zalo chờ trả lời')}
            value={String(sys.zalo.needReply)}
            sub={tx('personal Zalo + Zalo OA', 'Zalo cá nhân + Zalo OA')}
            icon={MessageCircle}
            tone={sys.zalo.needReply > 0 ? 'warn' : undefined}
          />
        </>
      )}
    </div>
  )
}

function Stat({ to, label, value, sub, icon: Icon, tone, demo }: { to: string; label: string; value: string; sub: React.ReactNode; icon?: typeof ShieldCheck; tone?: 'warn'; demo?: boolean }) {
  const tx = useTx()
  return (
    <Link
      to={to}
      className={cn(
        'relative flex min-h-[112px] flex-col rounded-[16px] border p-3.5 shadow-xs transition-colors hover:border-tint-border',
        tone === 'warn' ? 'border-warn-border bg-warn text-warn-foreground' : 'bg-card',
      )}
    >
      <span className={cn('flex items-center gap-1.5 text-[12px]', tone === 'warn' ? '' : 'text-muted-foreground')}>
        {Icon && <Icon className="size-3.5" />}
        {label}
      </span>
      <span className="mt-0.5 font-display text-[28px] leading-tight font-semibold tabular-nums">{value}</span>
      <span className={cn('mt-auto text-[11.5px]', tone === 'warn' ? '' : 'text-muted-foreground')}>{sub}</span>
      {demo && <span className="absolute top-3 right-3 rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">{tx('sample', 'mẫu')}</span>}
    </Link>
  )
}
