import { BMC_BLOCK_LABELS, type BmcBlock, type BmcData, type CanvasItem } from '@aios/shared'
import { businessI18n } from '@/i18n/business'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CanvasViewport } from './canvas-viewport'

export const BMC_W = 1600
export const BMC_H = 940
/** Thứ tự đọc khi chuyển khối trước/sau trong hộp chi tiết. */
export const BMC_ORDER: BmcBlock[] = ['keyPartners', 'keyActivities', 'keyResources', 'valuePropositions', 'customerRelationships', 'channels', 'customerSegments', 'costStructure', 'revenueStreams']

const PAD = 16
const GAP = 12
const COL = (BMC_W - PAD * 2 - GAP * 4) / 5
const TOP_H = 640
const BOT_H = BMC_H - PAD * 2 - TOP_H - GAP
const HALF = (TOP_H - GAP) / 2

// Vị trí và số ý tối đa hiển thị của từng ô (phần dư hiện "+N ý nữa").
const LAYOUT: Record<BmcBlock, { col: number; y: number; w: number; h: number; cap: number; wide?: boolean }> = {
  keyPartners: { col: 0, y: 0, w: 1, h: TOP_H, cap: 10 },
  keyActivities: { col: 1, y: 0, w: 1, h: HALF, cap: 4 },
  keyResources: { col: 1, y: HALF + GAP, w: 1, h: HALF, cap: 4 },
  valuePropositions: { col: 2, y: 0, w: 1, h: TOP_H, cap: 10 },
  customerRelationships: { col: 3, y: 0, w: 1, h: HALF, cap: 4 },
  channels: { col: 3, y: HALF + GAP, w: 1, h: HALF, cap: 4 },
  customerSegments: { col: 4, y: 0, w: 1, h: TOP_H, cap: 10 },
  costStructure: { col: 0, y: TOP_H + GAP, w: 2.5, h: BOT_H, cap: 8, wide: true },
  revenueStreams: { col: 2.5, y: TOP_H + GAP, w: 2.5, h: BOT_H, cap: 8, wide: true },
}

function PosterItem({ item }: { item: CanvasItem }) {
  const assumed = item.xacNhan === 'gia-dinh'
  return (
    <li className={cn('rounded-lg border px-2.5 py-1.5 text-[13px] leading-snug', assumed ? 'border-dashed border-primary/40 bg-primary/[0.03] text-foreground/80' : 'border-primary/20 bg-primary/10')}>
      <span className="line-clamp-2">{item.text}</span>
    </li>
  )
}

function PosterCell({ block, items, onOpen }: { block: BmcBlock; items: CanvasItem[]; onOpen: () => void }) {
  const t = businessI18n.useT()
  const locale = useLocale()
  const L = LAYOUT[block]
  const shown = items.slice(0, L.cap)
  const rest = items.length - shown.length
  return (
    <div
      data-cell
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onOpen() } }}
      className="absolute flex cursor-pointer flex-col gap-2 overflow-hidden rounded-[14px] border bg-card p-3.5 shadow-xs transition-colors outline-none hover:border-primary/50 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40"
      style={{ left: PAD + L.col * (COL + GAP), top: PAD + L.y, width: L.w * COL + (L.w - 1) * GAP, height: L.h }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] leading-tight font-semibold">{BMC_BLOCK_LABELS[block][locale]}</h3>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{BMC_BLOCK_LABELS[block].hint}</p>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">{t('cell.count', { n: items.length })}</span>
      </div>
      {items.length ? (
        <ul className={cn('grid gap-1.5', L.wide ? 'grid-cols-2' : 'grid-cols-1')}>{shown.map((it, i) => <PosterItem key={i} item={it} />)}</ul>
      ) : <p className="text-[12px] text-muted-foreground/70 italic">{t('item.empty')}</p>}
      {rest > 0 && <p className="mt-auto text-[12px] font-medium text-primary">{t('cell.more', { n: rest })}</p>}
    </div>
  )
}

/** Canvas Strategyzer cỡ áp phích (1600 x 940) trong khung zoom/pan. */
export function BmcCanvas({ data, onOpen }: { data: BmcData; onOpen: (b: BmcBlock) => void }) {
  const t = businessI18n.useT()
  return (
    <CanvasViewport
      width={BMC_W}
      height={BMC_H}
      left={<span className="flex items-center gap-3"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm border border-primary/20 bg-primary/10" />{t('item.confirmed')}</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm border border-dashed border-primary/40" />{t('item.assumption')}</span></span>}
    >
      {BMC_ORDER.map((b) => <PosterCell key={b} block={b} items={data[b]} onOpen={() => onOpen(b)} />)}
    </CanvasViewport>
  )
}
