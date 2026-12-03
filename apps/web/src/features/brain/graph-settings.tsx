// Cài đặt đồ thị kiểu Obsidian: lọc, mồ côi, tô màu, kích thước và các lực. Lưu theo từng thư mục trong localStorage.
import { useEffect, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { brainI18n } from '@/i18n/brain'
import type { ColorBy } from './brain-graph'
import { DEFAULT_FORCES, type ForceParams } from './graph-layout'

export interface GraphSettings extends ForceParams {
  filter: string
  withNeighbours: boolean
  showOrphans: boolean
  ignore: string
  by: ColorBy
  /** hệ số kích thước chấm */
  nodeSize: number
  /** hệ số độ dày đường nối */
  linkWidth: number
}

export const DEFAULT_SETTINGS: GraphSettings = {
  ...DEFAULT_FORCES, filter: '', withNeighbours: true, showOrphans: true, ignore: '', by: 'none', nodeSize: 1, linkWidth: 1,
}

const key = (folder: string) => `aios.brain.graph.${folder}`

function load(folder: string): GraphSettings {
  try {
    const raw = localStorage.getItem(key(folder))
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GraphSettings>) }
  } catch { /* không có localStorage: dùng mặc định */ }
  return DEFAULT_SETTINGS
}

/** Cài đặt của một thư mục; đổi thư mục thì nạp lại cài đặt riêng của thư mục đó. */
export function useGraphSettings(folder: string): [GraphSettings, (p: Partial<GraphSettings>) => void, () => void] {
  const [state, setState] = useState(() => ({ folder, s: load(folder) }))
  const cur = state.folder === folder ? state.s : load(folder)
  useEffect(() => {
    if (state.folder !== folder) setState({ folder, s: load(folder) })
  }, [folder, state.folder])
  const write = (s: GraphSettings) => {
    setState({ folder, s })
    try { localStorage.setItem(key(folder), JSON.stringify(s)) } catch { /* bỏ qua */ }
  }
  return [cur, (p) => write({ ...cur, ...p }), () => write(DEFAULT_SETTINGS)]
}

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs"><Label>{label}</Label><span className="tabular-nums text-muted-foreground">{value}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} className="h-4 w-full cursor-pointer accent-primary" />
    </div>
  )
}

export function GraphSettingsPanel({ s, set, reset }: { s: GraphSettings; set: (p: Partial<GraphSettings>) => void; reset: () => void }) {
  const t = brainI18n.useT()
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" size="icon" variant="secondary" className="size-11 md:size-9" aria-label={t('graphSettings.aria')}><SlidersHorizontal /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[80vh] w-72 space-y-4 overflow-y-auto">
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('graphSettings.filters')}</h4>
          <Input value={s.filter} onChange={(e) => set({ filter: e.target.value })} placeholder={t('graphSettings.searchPlaceholder')} aria-label={t('graphSettings.searchAria')} />
          <div className="flex items-center justify-between text-sm"><Label htmlFor="g-nb">{t('graphSettings.withNeighbours')}</Label><Switch id="g-nb" checked={s.withNeighbours} onCheckedChange={(v) => set({ withNeighbours: v })} /></div>
          <div className="flex items-center justify-between text-sm"><Label htmlFor="g-or">{t('graphSettings.showOrphans')}</Label><Switch id="g-or" checked={s.showOrphans} onCheckedChange={(v) => set({ showOrphans: v })} /></div>
          <div className="space-y-1">
            <Label htmlFor="g-ig" className="text-xs">{t('graphSettings.ignoreLabel')}</Label>
            <Input id="g-ig" value={s.ignore} onChange={(e) => set({ ignore: e.target.value })} placeholder="_ASSETS, archive" />
          </div>
        </section>
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('graphSettings.colouring')}</h4>
          <ToggleGroup type="single" variant="outline" size="sm" value={s.by} onValueChange={(v) => v && set({ by: v as ColorBy })} aria-label={t('graphSettings.colourByAria')} className="w-full">
            <ToggleGroupItem value="none" className="flex-1 px-2 text-xs">{t('graphSettings.colourNone')}</ToggleGroupItem>
            <ToggleGroupItem value="dir" className="flex-1 px-2 text-xs">{t('graphSettings.colourFolder')}</ToggleGroupItem>
            <ToggleGroupItem value="loai" className="flex-1 px-2 text-xs">{t('graphSettings.colourType')}</ToggleGroupItem>
          </ToggleGroup>
        </section>
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('graphSettings.display')}</h4>
          <Slider label={t('graphSettings.dotSize')} value={s.nodeSize} min={0.4} max={3} step={0.1} onChange={(v) => set({ nodeSize: v })} />
          <Slider label={t('graphSettings.linkThickness')} value={s.linkWidth} min={0.3} max={4} step={0.1} onChange={(v) => set({ linkWidth: v })} />
        </section>
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">{t('graphSettings.forces')}</h4>
          <Slider label={t('graphSettings.centreForce')} value={s.center} min={0} max={1} step={0.01} onChange={(v) => set({ center: v })} />
          <Slider label={t('graphSettings.repelForce')} value={s.repel} min={0} max={20} step={0.5} onChange={(v) => set({ repel: v })} />
          <Slider label={t('graphSettings.linkForce')} value={s.linkStrength} min={0} max={2} step={0.05} onChange={(v) => set({ linkStrength: v })} />
          <Slider label={t('graphSettings.linkDistance')} value={s.linkDistance} min={20} max={250} step={5} onChange={(v) => set({ linkDistance: v })} />
        </section>
        <Button type="button" variant="outline" size="sm" className="w-full" onClick={reset}>{t('graphSettings.reset')}</Button>
      </PopoverContent>
    </Popover>
  )
}
