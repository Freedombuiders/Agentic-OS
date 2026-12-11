import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { cn } from '@/lib/utils'
import { useDopsBlockers, useResolveBlocker } from './daily-ops-api'
import { BlockSkeleton, hhmm } from './parts'

export function BlockersTab() {
  const t = dailyOpsI18n.useT()
  const [onlyOpen, setOnlyOpen] = useState(true)
  const list = useDopsBlockers(onlyOpen ? 'open' : undefined)
  const resolve = useResolveBlocker()
  const [notes, setNotes] = useState<Record<number, string>>({})
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" className="inline-flex w-fit rounded-[9px] border bg-muted p-[2px]">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" role="tab" aria-selected={onlyOpen === v} onClick={() => setOnlyOpen(v)} className={cn('h-[26px] rounded-[6px] px-2.5 text-[12px] font-medium', onlyOpen === v ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground')}>
            {v ? t('blockers.open') : t('blockers.all')}
          </button>
        ))}
      </div>
      {!list.data ? <BlockSkeleton /> : null}
      {list.data?.length === 0 ? <p className="text-sm text-muted-foreground">{t('blockers.empty')}</p> : null}
      {list.data?.map((b) => (
        <Card key={b.id} className={cn('gap-2 rounded-[14px] border p-4 shadow-xs', b.status === 'open' && 'border-amber-500/40')}>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {b.status === 'open' ? <AlertTriangle className="size-4 text-amber-500" /> : <CheckCircle2 className="size-4 text-emerald-500" />}
            <b>{b.staffName}</b>
            {b.helperName ? <span className="text-muted-foreground">{t('blockers.needs', { h: b.helperName })}</span> : null}
            <span className="ml-auto text-xs text-muted-foreground">{b.date.slice(8)}/{b.date.slice(5, 7)} {hhmm(b.createdAt)}</span>
          </div>
          <p className="text-sm whitespace-pre-wrap">{b.text}</p>
          {b.status === 'resolved' ? (
            <p className="text-xs text-muted-foreground">{t('blockers.resolvedBy', { b: b.resolvedBy ?? '' })} · {hhmm(b.resolvedAt)}{b.resolvedNote ? ` · ${b.resolvedNote}` : ''}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Input className="h-8 max-w-sm flex-1" placeholder={t('blockers.note')} value={notes[b.id] ?? ''} onChange={(e) => setNotes((p) => ({ ...p, [b.id]: e.target.value }))} />
              <Button size="sm" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: b.id, note: notes[b.id] ?? '' })}>{t('blockers.resolve')}</Button>
            </div>
          )}
        </Card>
      ))}
    </div>
  )
}
