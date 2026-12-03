import { ChevronLeft, ChevronRight, Pencil, Sparkles } from 'lucide-react'
import { BMC_BLOCK_LABELS, BMC_INTERVIEW, type BmcBlock, type BmcData } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { businessI18n } from '@/i18n/business'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { BMC_ORDER } from './bmc-canvas'

/** Hộp chi tiết một khối: đủ các ý + nguồn, câu trả lời phỏng vấn, sửa / nhờ bot / chuyển khối. */
export function BlockDetail({ block, data, onBlock, onClose, onEdit, onAsk, onJump, asking }: {
  block: BmcBlock | null; data: BmcData; onBlock: (b: BmcBlock) => void; onClose: () => void
  onEdit: (b: BmcBlock) => void; onAsk: (b: BmcBlock) => void; onJump: (b: BmcBlock) => void; asking: boolean
}) {
  const t = businessI18n.useT()
  const locale = useLocale()
  const idx = block ? BMC_ORDER.indexOf(block) : -1
  const go = (d: -1 | 1) => { if (idx >= 0) onBlock(BMC_ORDER[(idx + d + BMC_ORDER.length) % BMC_ORDER.length]!) }
  const items = block ? data[block] : []
  const assumed = items.filter((i) => i.xacNhan === 'gia-dinh').length
  const questions = block ? BMC_INTERVIEW.filter((q) => q.block === block) : []
  return (
    <Dialog open={!!block} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="flex max-h-[88vh] flex-col gap-3 sm:max-w-3xl"
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).closest('input,textarea')) return
          if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) } else if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
        }}
      >
        {block && (
          <>
            <DialogHeader>
              <DialogTitle>{BMC_BLOCK_LABELS[block][locale]}</DialogTitle>
              <DialogDescription>{BMC_BLOCK_LABELS[block].hint}</DialogDescription>
              <div className="flex gap-2 pt-1">
                <Badge variant="default">{t('detail.confirmed', { n: items.length - assumed })}</Badge>
                <Badge variant="outline">{t('detail.assumptions', { n: assumed })}</Badge>
              </div>
            </DialogHeader>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
              <section>
                <h4 className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">{t('detail.items')}</h4>
                {items.length ? (
                  <ul className="space-y-1.5">
                    {items.map((it, i) => {
                      const a = it.xacNhan === 'gia-dinh'
                      return (
                        <li key={i} className={cn('rounded-lg border px-3 py-2 text-[13.5px] leading-snug', a ? 'border-dashed border-primary/40 bg-primary/[0.03]' : 'border-primary/20 bg-primary/10')}>
                          <span>{it.text}</span>
                          {a && <span className="ml-1.5 rounded bg-muted px-1 py-px align-middle text-[10px] text-muted-foreground">{t('item.assumption')}</span>}
                          {it.nguon && <div className="mt-0.5 text-[11.5px] text-muted-foreground">{t('item.source')}: {it.nguon}</div>}
                        </li>
                      )
                    })}
                  </ul>
                ) : <p className="text-[13px] text-muted-foreground italic">{t('item.empty')}</p>}
              </section>
              <section>
                <h4 className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">{t('detail.questions')}</h4>
                {questions.length ? (
                  <div className="space-y-2">
                    {questions.map((q) => {
                      const ans = data.phongVan?.[q.id]?.trim()
                      return (
                        <div key={q.id} className="rounded-lg border p-3">
                          <p className="text-[13px] font-medium">{q[locale]}</p>
                          {ans ? <p className="mt-1 text-[13px] whitespace-pre-wrap text-foreground/85">{ans}</p> : (
                            <p className="mt-1 text-[13px] text-muted-foreground">
                              <span className="italic">{t('detail.notAnswered')}</span>{' · '}
                              <button type="button" className="text-primary hover:underline" onClick={() => onJump(block)}>{t('detail.answerIt')}</button>
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : <p className="text-[13px] text-muted-foreground">{t('detail.noQuestions')}</p>}
              </section>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <Button variant="outline" size="icon" aria-label={t('detail.prev')} onClick={() => go(-1)}><ChevronLeft /></Button>
              <Button variant="outline" size="icon" aria-label={t('detail.next')} onClick={() => go(1)}><ChevronRight /></Button>
              <span className="flex-1" />
              <Button variant="outline" disabled={asking} onClick={() => onAsk(block)}><Sparkles /> {t('detail.ask')}</Button>
              <Button onClick={() => onEdit(block)}><Pencil /> {t('detail.edit')}</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
