// [BW] Tồn kho dạng ma trận: mỗi dòng một mẫu + màu, mỗi ô một size. Màu ô theo số ngày còn bán được.
import { useState } from 'react'
import { Minus, PackagePlus, Plus } from 'lucide-react'
import { COM_SIZES, type ComSku } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { commerceApi, useComMutation, useInventory } from './commerce-api'
import { ColorDot, vnd } from './ui'

type Level = 'out' | 'low' | 'watch' | 'ok' | 'idle'

function level(s: ComSku): Level {
  if (s.stock === 0) return 'out'
  if (s.stock <= s.reorderPoint || (s.daysCover !== null && s.daysCover < 7)) return 'low'
  if (s.daysCover !== null && s.daysCover < 14) return 'watch'
  if (s.daysCover === null) return 'idle'
  return 'ok'
}

const LEVEL_STYLE: Record<Level, string> = {
  out: 'border-destructive/40 bg-destructive/8 text-destructive',
  low: 'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-200',
  watch: 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200',
  ok: 'border-emerald-200 bg-ok text-ok-foreground dark:border-emerald-900',
  idle: 'border-border bg-inner text-foreground',
}

export function InventoryTab() {
  const tx = useTx()
  const { data, isLoading } = useInventory()
  const [edit, setEdit] = useState<ComSku | null>(null)
  const rows = data?.rows ?? []
  const total = rows.reduce((a, r) => a + r.totalStock, 0)
  const value = rows.reduce((a, r) => a + r.totalStock * r.priceVnd, 0)
  const allCells = rows.flatMap((r) => r.cells)
  const alerts = allCells.filter((c) => level(c) === 'low' || level(c) === 'out').length

  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={tx('Pairs in stock', 'Đôi trong kho')} value={total.toLocaleString('vi-VN')} />
        <Stat label={tx('Stock value (retail)', 'Giá trị kho (giá bán)')} value={vnd(value)} />
        <Stat label={tx('Sizes to restock', 'Size cần nhập thêm')} value={String(alerts)} warn={alerts > 0} />
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted-foreground">
        <span className="font-medium text-foreground">{tx('Legend', 'Chú thích')}:</span>
        <Legend cls={LEVEL_STYLE.low} text={tx('under 7 days or at reorder point', 'dưới 7 ngày hoặc chạm ngưỡng')} />
        <Legend cls={LEVEL_STYLE.watch} text={tx('7–14 days', '7–14 ngày')} />
        <Legend cls={LEVEL_STYLE.ok} text={tx('healthy', 'ổn')} />
        <Legend cls={LEVEL_STYLE.idle} text={tx('no sales in 14 days', 'chưa bán 14 ngày')} />
      </div>

      {isLoading && <Skeleton className="h-48 rounded-[16px]" />}
      {rows.map((r) => (
        <section key={`${r.productSlug}-${r.color}`} className="overflow-hidden rounded-[16px] border bg-card shadow-xs">
          <header className="flex flex-wrap items-center gap-3 border-b bg-inner/60 px-4 py-3">
            <span className="flex size-10 items-center justify-center rounded-[11px] border bg-card"><ColorDot color={r.color} className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-[17px] leading-tight font-semibold">{r.productName}</h3>
              <p className="text-[12.5px] text-muted-foreground">{tx('Colour', 'Màu')} {r.color} · {vnd(r.priceVnd)}</p>
            </div>
            <div className="flex gap-5 text-right text-[12px] text-muted-foreground">
              <div><div className="font-display text-[19px] font-semibold text-foreground tabular-nums">{r.totalStock}</div>{tx('in stock', 'tồn')}</div>
              <div><div className="font-display text-[19px] font-semibold text-foreground tabular-nums">{r.sold14d}</div>{tx('sold 14d', 'bán 14 ngày')}</div>
            </div>
          </header>
          <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-6">
            {COM_SIZES.map((size) => {
              const c = r.cells.find((x) => x.size === size)
              if (!c) return <div key={size} className="rounded-[12px] border border-dashed p-3 text-center text-[12px] text-muted-foreground">{size}</div>
              const lv = level(c)
              return (
                <button key={size} type="button" onClick={() => setEdit(c)} className={cn('group flex flex-col items-start rounded-[12px] border p-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-md', LEVEL_STYLE[lv])}>
                  <span className="text-[11.5px] font-semibold tracking-[0.06em] uppercase opacity-80">Size {size}</span>
                  <span className="mt-1 font-display text-[28px] leading-none font-semibold tabular-nums">{c.stock}</span>
                  <span className="mt-1.5 text-[11.5px] opacity-80">
                    {c.daysCover === null ? tx('no recent sales', 'chưa bán gần đây') : tx('≈ {d} days left', 'đủ ≈ {d} ngày', { d: c.daysCover })}
                  </span>
                  <span className="text-[11px] opacity-70">{tx('sold {n} / 14d', 'bán {n} / 14 ngày', { n: c.sold14d })}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <AdjustDialog sku={edit} onClose={() => setEdit(null)} />
    </div>
  )
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={cn('rounded-[14px] border bg-card px-4 py-3 shadow-xs', warn && 'border-warn-border bg-warn')}>
      <div className={cn('text-[12px]', warn ? 'text-warn-foreground' : 'text-muted-foreground')}>{label}</div>
      <div className={cn('mt-1 font-display text-[24px] font-semibold tabular-nums', warn && 'text-warn-foreground')}>{value}</div>
    </div>
  )
}

function Legend({ cls, text }: { cls: string; text: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={cn('size-3 rounded-[4px] border', cls)} />{text}</span>
}

function AdjustDialog({ sku, onClose }: { sku: ComSku | null; onClose: () => void }) {
  const tx = useTx()
  const [count, setCount] = useState('')
  const [delta, setDelta] = useState(0)
  const [reorder, setReorder] = useState('')
  const [reason, setReason] = useState('')
  const adjust = useComMutation(commerceApi.adjust, onClose)
  const patch = useComMutation((p: { sku: string; reorderPoint: number }) => commerceApi.patchSku(p.sku, { reorderPoint: p.reorderPoint }))
  const open = !!sku
  const reset = () => { setCount(''); setDelta(0); setReorder(''); setReason('') }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { reset(); onClose() } }}>
      <DialogContent className="sm:max-w-[420px]">
        {sku && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><ColorDot color={sku.color} />{sku.productName} · {sku.color} · size {sku.size}</DialogTitle>
              <DialogDescription>{tx('Now {n} pairs. SKU {s}.', 'Đang có {n} đôi. SKU {s}.', { n: sku.stock, s: sku.sku })}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <div className="rounded-[12px] border p-3">
                <Label className="text-[12.5px]">{tx('Receive / remove pairs', 'Nhập thêm / bớt')}</Label>
                <div className="mt-2 flex items-center gap-2">
                  <Button size="icon" variant="outline" onClick={() => setDelta((d) => d - 1)}><Minus /></Button>
                  <Input type="number" value={delta} onChange={(e) => setDelta(Number(e.target.value) || 0)} className="w-24 text-center tabular-nums" />
                  <Button size="icon" variant="outline" onClick={() => setDelta((d) => d + 1)}><Plus /></Button>
                  {[6, 12, 24].map((n) => <Button key={n} size="sm" variant="ghost" onClick={() => setDelta(n)}>+{n}</Button>)}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[12.5px]">{tx('Or set counted stock', 'Hoặc đặt số kiểm kho')}</Label>
                  <Input type="number" min={0} value={count} onChange={(e) => setCount(e.target.value)} placeholder={String(sku.stock)} className="mt-1.5" />
                </div>
                <div>
                  <Label className="text-[12.5px]">{tx('Reorder point', 'Ngưỡng báo nhập')}</Label>
                  <Input type="number" min={0} value={reorder} onChange={(e) => setReorder(e.target.value)} placeholder={String(sku.reorderPoint)} className="mt-1.5" />
                </div>
              </div>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tx('Reason (e.g. new batch from factory)', 'Lý do (vd nhận lô mới từ xưởng)')} />
            </div>
            <DialogFooter>
              <Button
                disabled={adjust.isPending || (count === '' && delta === 0 && reorder === '')}
                onClick={() => {
                  if (reorder !== '') patch.mutate({ sku: sku.sku, reorderPoint: Number(reorder) })
                  if (count !== '') adjust.mutate({ sku: sku.sku, set: Math.max(0, Number(count)), reason })
                  else if (delta !== 0) adjust.mutate({ sku: sku.sku, delta, reason })
                  else { reset(); onClose() }
                }}
              >
                <PackagePlus />{tx('Save', 'Lưu')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
