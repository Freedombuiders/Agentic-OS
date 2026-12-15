import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import type { BotState, BotStatus } from './model'
import type { SceneApi } from './office-scene'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { botCityI18n } from '@/i18n/bot-city'

// three.js nặng (~700 KB) nên chỉ tải khi mở tab Office.
const OfficeScene = lazy(() => import('./office-scene'))

export function OfficeView({ states, selected, onSelect, working }: {
  states: BotState[]; selected: string | null; onSelect: (id: string) => void; working: number
}) {
  const t = botCityI18n.useT()
  const { mode } = useTheme()
  const api = useRef<SceneApi>(null)
  const shown = useDemo(states)

  return (
    <section className="overflow-hidden rounded-[14px] border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted-foreground">
          <Legend c="bg-violet-500" t={t('status.working')} />
          <Legend c="bg-orange-500" t={t('status.waiting')} />
          <Legend c="bg-emerald-500" t={t('status.done')} />
          <Legend c="bg-slate-400" t={t('status.idle')} />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[12.5px] text-muted-foreground">
            {working ? (
              <b className="font-semibold text-foreground">{t(working === 1 ? 'office.workingOne' : 'office.workingMany', { n: working })}</b>
            ) : t('office.nobodyWorking')}
          </span>
          <div className="flex gap-1.5">
            <ZoomBtn label={t('office.zoomOut')} onClick={() => api.current?.zoomBy(1 / 1.2)}><Minus className="size-3.5" /></ZoomBtn>
            <ZoomBtn label={t('office.zoomIn')} onClick={() => api.current?.zoomBy(1.2)}><Plus className="size-3.5" /></ZoomBtn>
            <ZoomBtn label={t('office.fit')} onClick={() => api.current?.fit()}><Maximize2 className="size-3.5" />{t('office.fit')}</ZoomBtn>
          </div>
        </div>
      </div>
      <div className="relative isolate h-[min(76vh,920px)] min-h-[520px] overflow-hidden">
        <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-muted-foreground">{t('office.building')}</div>}>
          <OfficeScene states={shown} selected={selected} onSelect={onSelect} dark={mode === 'dark'} apiRef={api} />
        </Suspense>
      </div>
    </section>
  )
}

function Legend({ c, t }: { c: string; t: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={cn('size-2.5 rounded-full', c)} />{t}</span>
}

function ZoomBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="inline-flex h-[30px] min-w-[30px] items-center justify-center gap-1 rounded-lg border bg-card px-2.5 text-[12.5px] font-medium hover:bg-muted">
      {children}
    </button>
  )
}

/** Thêm ?demo vào URL để xem bot đổi trạng thái liên tục (đi ra quầy, về bàn…). */
function useDemo(states: BotState[]) {
  const on = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!on) return
    const id = setInterval(() => setTick((t) => t + 1), 6000)
    return () => clearInterval(id)
  }, [on])
  return useMemo(() => {
    if (!on) return states
    const order: BotStatus[] = ['working', 'waiting', 'idle', 'done', 'idle', 'working']
    return states.map((s, i) => ({ ...s, status: order[(i * 7 + tick * (i % 3 + 1)) % order.length] }))
  }, [on, states, tick])
}
