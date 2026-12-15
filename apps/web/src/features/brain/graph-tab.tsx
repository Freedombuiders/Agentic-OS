import { useEffect, useMemo, useState } from 'react'
import { Info, TriangleAlert } from 'lucide-react'
import type { BrainFolderView } from '@aios/shared'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { brainI18n } from '@/i18n/brain'
import { intlLocale, useLocale } from '@/lib/i18n'
import { errMsg, useGraph, useUsage } from './brain-api'
import { degrees, filterGraph, legend, litPaths, MODES, usageByPath, type HighlightMode } from './brain-graph'
import { FolderSelect } from './folder-select'
import { GraphCanvas } from './graph-canvas'
import { GraphSettingsPanel, useGraphSettings } from './graph-settings'

const MODE_KEYS: Record<HighlightMode, { label: 'graph.mode.all.label' | 'graph.mode.used.label' | 'graph.mode.gap.label'; hint: 'graph.mode.all.hint' | 'graph.mode.used.hint' | 'graph.mode.gap.hint' }> = {
  all: { label: 'graph.mode.all.label', hint: 'graph.mode.all.hint' },
  used: { label: 'graph.mode.used.label', hint: 'graph.mode.used.hint' },
  gap: { label: 'graph.mode.gap.label', hint: 'graph.mode.gap.hint' },
}

export function GraphTab({ folders, folder, onFolder, onOpen }: {
  folders: BrainFolderView[]
  folder: BrainFolderView
  onFolder: (id: string) => void
  onOpen: (folderId: string, path: string) => void
}) {
  const t = brainI18n.useT()
  const locale = useLocale()
  const [mode, setMode] = useState<HighlightMode>('all')
  const [st, setSt, resetSt] = useGraphSettings(folder.id)
  const by = st.by
  // chữ lọc trễ một nhịp để không dựng lại layout theo từng phím
  const [text, setText] = useState(st.filter)
  useEffect(() => { const tm = setTimeout(() => setText(st.filter), 300); return () => clearTimeout(tm) }, [st.filter])
  const graph = useGraph(folder.exists ? folder.id : null)
  const usage = useUsage(folder.exists ? folder.id : null, mode !== 'all')

  const full = graph.data
  const fullDeg = useMemo(() => (full ? degrees(full) : new Map<string, number>()), [full])
  const g = useMemo(
    () => (full ? filterGraph(full, { text, withNeighbours: st.withNeighbours, showOrphans: st.showOrphans, ignore: st.ignore }, fullDeg) : full),
    [full, fullDeg, text, st.withNeighbours, st.showOrphans, st.ignore],
  )
  const groups = useMemo(() => (g ? legend(g, by) : []), [g, by])
  const deg = useMemo(() => (g ? degrees(g) : new Map<string, number>()), [g])
  const lit = useMemo(() => (g ? litPaths(g.nodes, usageByPath(usage.data), mode) : null), [g, usage.data, mode])
  const hint = t(MODE_KEYS[mode].hint)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-4">
      {/* Bộ lọc + gợi ý chung một hàng; hướng dẫn thao tác nằm trong tooltip của biểu tượng (i). */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {folders.length > 1 && <FolderSelect folders={folders} value={folder.id} onChange={onFolder} />}
        <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as HighlightMode)} aria-label={t('graph.modeAria')}>
          {MODES.map((m) => (
            <ToggleGroupItem key={m.id} value={m.id} title={t(MODE_KEYS[m.id].hint)} className="h-11 px-3 md:h-9">
              {t(MODE_KEYS[m.id].label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="hidden min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground md:block" title={hint}>{hint}</span>
        <span
          className="ml-auto flex size-7 shrink-0 cursor-help items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
          title={t('graph.helpTooltip')}
          aria-label={t('graph.helpAria')}
        ><Info className="size-4" /></span>
      </div>
      {mode !== 'all' && usage.isError ? <p className="shrink-0 text-sm text-destructive">{t('graph.usageError', { msg: errMsg(usage.error) })}</p> : null}
      {mode !== 'all' && lit && lit.size === 0 && !usage.isLoading ? (
        <p className="shrink-0 text-sm text-muted-foreground">{mode === 'used' ? t('graph.noUsedToday') : t('graph.noGapsToday')}</p>
      ) : null}
      {g?.truncated ? (
        <Alert className="shrink-0">
          <TriangleAlert />
          <AlertTitle>{t('graph.truncatedTitle')}</AlertTitle>
          <AlertDescription>{t('graph.truncatedDesc')}</AlertDescription>
        </Alert>
      ) : null}

      {!folder.exists ? (
        <Alert variant="destructive"><TriangleAlert /><AlertTitle>{t('common.folderMissingTitle')}</AlertTitle><AlertDescription>{t('graph.checkPath')}</AlertDescription></Alert>
      ) : graph.isLoading ? <Skeleton className="min-h-80 w-full flex-1" /> : graph.isError ? (
        <Alert variant="destructive"><TriangleAlert /><AlertTitle>{t('graph.loadError')}</AlertTitle><AlertDescription>{errMsg(graph.error)}</AlertDescription></Alert>
      ) : g && g.nodes.length ? (
        <>
          <div className="min-h-80 flex-1">
            <GraphCanvas key={`${folder.id}`} graph={g} by={by} groups={groups} degree={deg} lit={lit} gap={mode === 'gap'} selected={null} forces={st} display={st}
              extra={<GraphSettingsPanel s={st} set={setSt} reset={resetSt} />} onSelect={(p) => { if (p) onOpen(folder.id, p) }} />
          </div>
          {by !== 'none' ? <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-xs" aria-label={t('graph.legendAria')}>
            {groups.map((l) => (
              <li key={l.key || '(root)'} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: l.color ?? 'var(--foreground)' }} />
                {l.key || (by === 'dir' ? t('graph.legendRoot') : t('graph.legendNoType'))} <span className="text-muted-foreground">{l.count.toLocaleString(intlLocale(locale))}</span>
              </li>
            ))}
          </ul> : null}
        </>
      ) : <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">{t('graph.empty')}</div>}
    </div>
  )
}
