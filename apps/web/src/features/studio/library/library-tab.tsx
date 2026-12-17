import { DateFilter, useDateFilter } from '@/components/date-filter'
import { QuickFilter } from '@/components/quick-filter'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check, Clapperboard, Copy, ExternalLink, Eye, Film, FolderOpen, Layers, Play, Plus, RefreshCw, RotateCcw, Search, Sparkles, Tag, Trash2, Volume2, X,
} from 'lucide-react'
import type { VideoTemplate, VideoTemplateCategory, VideoTemplateCreateInput } from '@aios/shared'
import { cn } from '@/lib/utils'
import {
  useAnalyzeVideoTemplate,
  useCreateVideoTemplate,
  useDeleteVideoTemplate,
  useUpdateVideoTemplate,
  useVideoTemplates,
} from './library-api'

const CATEGORY_LABELS: Record<'all' | VideoTemplateCategory, string> = {
  all: 'Tất cả',
  'ugc-fashion': 'UGC Thời trang',
  'ugc-product': 'UGC Sản phẩm',
  'pov-dialogue': 'POV Hội thoại',
  'split-explainer': 'Split-Screen Chuyên gia',
  'lifestyle-review': 'Review Lifestyle',
  other: 'Khác',
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  ready: { label: 'rea-video', cls: 'bg-emerald-500/90 text-white' },
  analyzing: { label: 'Đang phân tích…', cls: 'bg-amber-500/90 text-white' },
  pending: { label: 'Chờ phân tích', cls: 'bg-black/65 text-white/85' },
  failed: { label: 'Lỗi', cls: 'bg-destructive text-white' },
}

type DetailTab = 'formula' | 'shots' | 'videomd' | 'samples'
type SortMode = 'newest' | 'samples' | 'shortest'

export function LibraryTab() {
  const dates = useDateFilter()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<'all' | VideoTemplateCategory>('all')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [lang, setLang] = useState<'all' | 'en' | 'vi'>('all')
  const [sort, setSort] = useState<SortMode>('newest')
  const [showAllTags, setShowAllTags] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<DetailTab>('formula')
  const [showCreate, setShowCreate] = useState(false)
  const [copied, setCopied] = useState(false)

  // Tải toàn bộ danh sách để đếm chính xác category/tag và lọc tức thì 0ms
  const { data: allTemplates = [], isLoading } = useVideoTemplates()
  const createMut = useCreateVideoTemplate()
  const updateMut = useUpdateVideoTemplate()
  const analyzeMut = useAnalyzeVideoTemplate()
  const deleteMut = useDeleteVideoTemplate()

  // Đếm số lượng theo từng danh mục
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allTemplates.length }
    for (const t of allTemplates) {
      counts[t.category] = (counts[t.category] ?? 0) + 1
    }
    return counts
  }, [allTemplates])

  // Gom toàn bộ tag theo độ phổ biến (có xét category & ngôn ngữ đang chọn)
  const tagStats = useMemo(() => {
    const map = new Map<string, number>()
    for (const t of allTemplates) {
      if (category !== 'all' && t.category !== category) continue
      if (lang !== 'all' && t.language.toLowerCase() !== lang) continue
      for (const raw of t.tags) {
        const tg = raw.trim().toLowerCase()
        if (!tg) continue
        map.set(tg, (map.get(tg) ?? 0) + 1)
      }
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [allTemplates, category, lang])

  // Danh sách đã lọc + sắp xếp
  const templates = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const filtered = allTemplates.filter((t) => {
      if (!dates.matches(t.createdAt)) return false
      if (category !== 'all' && t.category !== category) return false
      if (lang !== 'all' && t.language.toLowerCase() !== lang) return false
      if (selectedTags.length > 0) {
        const lowerTags = new Set(t.tags.map((tg) => tg.toLowerCase()))
        if (!selectedTags.every((st) => lowerTags.has(st))) return false
      }
      if (!needle) return true
      return (
        t.title.toLowerCase().includes(needle)
        || t.slug.toLowerCase().includes(needle)
        || t.formulaSummary.toLowerCase().includes(needle)
        || t.visualDescription.toLowerCase().includes(needle)
        || t.audioDescription.toLowerCase().includes(needle)
        || t.tags.some((tag) => tag.toLowerCase().includes(needle))
      )
    })
    const copy = [...filtered]
    if (sort === 'samples') copy.sort((a, b) => b.samples.length - a.samples.length)
    else if (sort === 'shortest') copy.sort((a, b) => (a.durationSec ?? 999) - (b.durationSec ?? 999))
    return copy
  }, [allTemplates, q, category, lang, selectedTags, sort, dates.range])

  const hasActiveFilter = Boolean(dates.range.days || q.trim() || category !== 'all' || lang !== 'all' || selectedTags.length > 0)

  const toggleTag = (tag: string) => {
    const norm = tag.trim().toLowerCase()
    setSelectedTags((prev) => (prev.includes(norm) ? prev.filter((x) => x !== norm) : [...prev, norm]))
  }

  const clearFilters = () => {
    dates.reset()
    setQ('')
    setCategory('all')
    setLang('all')
    setSelectedTags([])
  }

  const selected = useMemo(
    () => (openId ? allTemplates.find((t) => t.id === openId) ?? null : null),
    [allTemplates, openId],
  )

  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  const copyVideoMd = async (text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const visibleTags = showAllTags ? tagStats : tagStats.slice(0, 12)

  return (
    <div className="space-y-4">
      {/* Bộ lọc tập trung: Tìm kiếm + Danh mục (kèm số lượng) + Tag tương tác + Ngôn ngữ / Sắp xếp */}
      <div className="space-y-2.5 rounded-xl border bg-card p-3">
        {/* Hàng 1: Tìm kiếm + Ngôn ngữ + Sắp xếp + Thêm mới */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm tên concept, #tag, mô tả hình, giọng, sản phẩm…"
                className="h-8 w-full rounded-lg border bg-background pl-8 pr-7 text-[12px] outline-none focus:ring-2 focus:ring-primary/30"
              />
              {q ? (
                <button
                  type="button"
                  onClick={() => setQ('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted"
                  title="Xoá từ khoá"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-0.5 rounded-lg border bg-muted/40 p-0.5 text-[11px]">
              {([['all', 'Mọi ngôn ngữ'], ['en', 'EN'], ['vi', 'VI']] as const).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={cn(
                    'h-6 rounded-md px-2 font-medium transition-colors',
                    lang === code ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <QuickFilter label="Sắp xếp" value={sort} onChange={v => setSort(v as SortMode)}
              options={[{ value: 'newest', label: 'Mới nhất' }, { value: 'samples', label: 'Nhiều mẫu nhất' }, { value: 'shortest', label: 'Ngắn → Dài' }]} />
          </div>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm Template mới
          </button>
        </div>

        <DateFilter range={dates.range} onChange={dates.setRange} />
        {/* Hàng 2: Danh mục kèm số lượng */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-muted-foreground">Danh mục:</span>
          {(Object.keys(CATEGORY_LABELS) as Array<'all' | VideoTemplateCategory>).map((cat) => {
            const count = categoryCounts[cat] ?? 0
            if (cat !== 'all' && count === 0 && category !== cat) return null
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors',
                  category === cat
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span>{CATEGORY_LABELS[cat]}</span>
                <span className={cn('rounded-full px-1.5 text-[10px]', category === cat ? 'bg-white/20 text-white' : 'bg-background text-muted-foreground')}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Hàng 3: Lọc nhanh theo #Tag */}
        {tagStats.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t pt-2">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Tag className="h-3 w-3" /> Tag:
            </span>
            {visibleTags.map(([tg, cnt]) => {
              const active = selectedTags.includes(tg)
              return (
                <button
                  key={tg}
                  type="button"
                  onClick={() => toggleTag(tg)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] transition-colors',
                    active
                      ? 'border-primary bg-primary/12 font-semibold text-primary'
                      : 'border-border/60 bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  <span>#{tg}</span>
                  <span className="text-[10px] opacity-70">{cnt}</span>
                </button>
              )
            })}
            {tagStats.length > 12 ? (
              <button
                type="button"
                onClick={() => setShowAllTags((v) => !v)}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                {showAllTags ? 'Thu gọn' : `+${tagStats.length - 12} tag nữa`}
              </button>
            ) : null}

            {hasActiveFilter ? (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-destructive hover:bg-destructive/10"
              >
                <RotateCcw className="h-3 w-3" /> Xoá bộ lọc ({templates.length}/{allTemplates.length})
              </button>
            ) : (
              <span className="ml-auto text-[11px] text-muted-foreground">{allTemplates.length} template</span>
            )}
          </div>
        ) : null}
      </div>

      {/* Grid tập trung show video (9:16), hover phát xem trước, bấm vào mới hiện chi tiết */}
      {isLoading ? (
        <div className="rounded-xl border bg-card p-10 text-center text-[13px] text-muted-foreground">Đang tải kho template…</div>
      ) : templates.length === 0 ? (
        <div className="space-y-2 rounded-xl border border-dashed bg-card p-10 text-center text-[13px] text-muted-foreground">
          <div>Không thấy template khớp với bộ lọc hiện tại.</div>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-3 text-[12px] font-medium text-foreground hover:bg-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Xoá toàn bộ bộ lọc
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {templates.map((tpl) => (
            <VideoTemplateCard
              key={tpl.id}
              tpl={tpl}
              selectedTags={selectedTags}
              onPickTag={toggleTag}
              onOpen={() => {
                setOpenId(tpl.id)
                setDetailTab('formula')
              }}
            />
          ))}
        </div>
      )}

      {/* Modal chi tiết khi bấm vào 1 video */}
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 backdrop-blur-[2px]"
          onClick={() => setOpenId(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <TemplateDetailModal
              tpl={selected}
              detailTab={detailTab}
              setDetailTab={setDetailTab}
              copied={copied}
              onClose={() => setOpenId(null)}
              onPickTag={(tg) => {
                toggleTag(tg)
                setOpenId(null)
              }}
              onCopyMd={() => void copyVideoMd(selected.videoMd)}
              onAnalyze={() => analyzeMut.mutate(selected.id)}
              analyzing={analyzeMut.isPending}
              onDelete={() => {
                if (window.confirm(`Xoá template "${selected.title}"?`)) {
                  deleteMut.mutate(selected.id)
                  setOpenId(null)
                }
              }}
              onSaveNotes={(patch) => updateMut.mutate({ id: selected.id, patch })}
              saving={updateMut.isPending}
            />
          </div>
        </div>
      ) : null}

      {showCreate ? (
        <CreateTemplateDialog
          busy={createMut.isPending}
          onClose={() => setShowCreate(false)}
          onSubmit={async (payload) => {
            const created = await createMut.mutateAsync(payload)
            setOpenId(created.id)
            setDetailTab('formula')
            setShowCreate(false)
          }}
        />
      ) : null}
    </div>
  )
}

function VideoTemplateCard({
  tpl,
  selectedTags,
  onPickTag,
  onOpen,
}: {
  tpl: VideoTemplate
  selectedTags: string[]
  onPickTag: (tag: string) => void
  onOpen: () => void
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [hovering, setHovering] = useState(false)
  const badge = STATUS_BADGE[tpl.analysisStatus] ?? STATUS_BADGE.pending

  // Ưu tiên phát video gốc; nếu chưa có thì phát sample final đầu tiên
  const previewVideoUrl =
    tpl.sourceVideoUrl
    ?? (tpl.samples[0]?.finalVideoPath ? `/api/video-templates/${tpl.id}/media/sample/${tpl.samples[0].id}/final` : null)

  const handleEnter = () => {
    setHovering(true)
    const v = videoRef.current
    if (v) {
      v.currentTime = 0
      void v.play().catch(() => {})
    }
  }

  const handleLeave = () => {
    setHovering(false)
    const v = videoRef.current
    if (v) {
      v.pause()
      v.currentTime = 0
    }
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen() } }}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-card text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary/30"
    >
      {/* Khung Video 9:16 chiếm trọng tâm thẻ */}
      <div className="relative aspect-[9/16] w-full overflow-hidden bg-black">
        {previewVideoUrl ? (
          <video
            ref={videoRef}
            src={`${previewVideoUrl}#t=0.2`}
            muted
            loop
            playsInline
            preload="metadata"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : tpl.contactSheetUrl ? (
          <img
            src={tpl.contactSheetUrl}
            alt={tpl.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-white/40">
            <Film className="h-8 w-8" />
          </div>
        )}

        {/* Top badges */}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-center justify-between gap-1">
          <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-xs backdrop-blur-xs', badge.cls)}>
            {badge.label}
          </span>
          {tpl.durationSec ? (
            <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
              {Math.round(tpl.durationSec)}s
            </span>
          ) : null}
        </div>

        {/* Center play cue when not hovering */}
        <div
          className={cn(
            'pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-200',
            hovering ? 'opacity-0' : 'opacity-100',
          )}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white shadow-md backdrop-blur-xs">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </span>
        </div>

        {/* Bottom gradient overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-2.5 pt-10 text-white">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] text-white/80">
            <span className="rounded bg-white/15 px-1.5 py-0.5 backdrop-blur-xs">{CATEGORY_LABELS[tpl.category]}</span>
            <span>·</span>
            <span>{tpl.shots.length} shot</span>
            {tpl.samples.length > 0 ? (
              <>
                <span>·</span>
                <span>{tpl.samples.length} mẫu</span>
              </>
            ) : null}
          </div>
          <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-white">
            {tpl.title}
          </h3>
        </div>
      </div>

      {/* Chân thẻ gọn 2 dòng tóm tắt công thức */}
      <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
        <p className="line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
          {tpl.formulaSummary || 'Bấm để xem phân tích hình, tiếng và công thức rea-video.'}
        </p>
        {tpl.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {tpl.tags.slice(0, 3).map((tag) => {
              const active = selectedTags.includes(tag.toLowerCase())
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onPickTag(tag)
                  }}
                  className={cn(
                    'rounded px-1.5 py-0.5 text-[10px] transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground font-medium'
                      : 'bg-muted text-muted-foreground hover:bg-primary/15 hover:text-primary',
                  )}
                  title={`Lọc theo #${tag}`}
                >
                  #{tag}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function TemplateDetailModal({
  tpl,
  detailTab,
  setDetailTab,
  copied,
  onClose,
  onPickTag,
  onCopyMd,
  onAnalyze,
  analyzing,
  onDelete,
  onSaveNotes,
  saving,
}: {
  tpl: VideoTemplate
  detailTab: DetailTab
  setDetailTab: (t: DetailTab) => void
  copied: boolean
  onClose: () => void
  onPickTag: (tag: string) => void
  onCopyMd: () => void
  onAnalyze: () => void
  analyzing: boolean
  onDelete: () => void
  onSaveNotes: (patch: { category?: VideoTemplateCategory; tags?: string[]; formulaSummary?: string; visualDescription?: string; audioDescription?: string; videoMd?: string }) => void
  saving: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [editCat, setEditCat] = useState<VideoTemplateCategory>(tpl.category)
  const [editTags, setEditTags] = useState(tpl.tags.join(', '))
  const [formula, setFormula] = useState(tpl.formulaSummary)
  const [visual, setVisual] = useState(tpl.visualDescription)
  const [audio, setAudio] = useState(tpl.audioDescription)

  const startEdit = () => {
    setEditCat(tpl.category)
    setEditTags(tpl.tags.join(', '))
    setFormula(tpl.formulaSummary)
    setVisual(tpl.visualDescription)
    setAudio(tpl.audioDescription)
    setEditing(true)
  }

  return (
    <div className="space-y-4 p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[17px] font-semibold text-foreground">{tpl.title}</h2>
            <code className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{tpl.slug}</code>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
            <span>{CATEGORY_LABELS[tpl.category]}</span>
            <span>·</span>
            <span>{tpl.aspectRatio}</span>
            {tpl.durationSec ? <><span>·</span><span>{tpl.durationSec}s</span></> : null}
            <span>·</span>
            <span>Analyzer: <strong>{tpl.analyzer}</strong></span>
            {tpl.sourceUrl ? (
              <>
                <span>·</span>
                <a href={tpl.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                  Link gốc <ExternalLink className="h-3 w-3" />
                </a>
              </>
            ) : null}
          </div>
          {tpl.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1 pt-1">
              {tpl.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onPickTag(tag)}
                  className="rounded-md bg-muted px-2 py-0.5 text-[10.5px] text-muted-foreground hover:bg-primary/15 hover:text-primary"
                  title={`Lọc kho theo #${tag}`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onAnalyze}
            disabled={analyzing}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-[12px] font-medium hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', analyzing && 'animate-spin')} />
            {analyzing ? 'Đang chạy rea-video…' : 'Chạy rea-video'}
          </button>
          <button
            type="button"
            onClick={onCopyMd}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-[12px] font-medium hover:bg-muted"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Đã copy VIDEO.md' : 'Copy VIDEO.md'}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-destructive/30 px-2 text-[12px] text-destructive hover:bg-destructive/10"
            title="Xoá template"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-background hover:bg-muted"
            title="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Video gốc + Contact sheet */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="md:col-span-5">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Film className="h-3.5 w-3.5" /> Video gốc</span>
            <span>{tpl.sourcePlatform}</span>
          </div>
          {tpl.sourceVideoUrl ? (
            <video
              key={tpl.sourceVideoUrl}
              src={tpl.sourceVideoUrl}
              controls
              playsInline
              className="max-h-[360px] w-full rounded-xl border bg-black object-contain"
            />
          ) : (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed bg-muted/40 text-[12px] text-muted-foreground">
              Chưa lưu file video gốc
            </div>
          )}
        </div>
        <div className="md:col-span-7">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Layers className="h-3.5 w-3.5" /> Contact Sheet &amp; Thư mục đĩa</span>
            <span className="inline-flex max-w-[260px] items-center gap-1 truncate" title={tpl.templateDir}>
              <FolderOpen className="h-3 w-3 shrink-0" /> {tpl.slug}/
            </span>
          </div>
          {tpl.contactSheetUrl ? (
            <img
              src={tpl.contactSheetUrl}
              alt="Contact sheet"
              className="max-h-[360px] w-full rounded-xl border bg-muted object-contain"
            />
          ) : (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed bg-muted/40 text-[12px] text-muted-foreground">
              Chưa có contact sheet
            </div>
          )}
        </div>
      </div>

      {/* Sub-tabs phân tích */}
      <div className="flex flex-wrap gap-1 border-b pb-2">
        {([
          ['formula', 'Công thức · Hình & Tiếng', Sparkles],
          ['shots', `Shot-by-Shot (${tpl.shots.length})`, Clapperboard],
          ['videomd', 'VIDEO.md (Cho Bot/AI)', Layers],
          ['samples', `Video mẫu đã làm (${tpl.samples.length})`, Film],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setDetailTab(id)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium transition-colors',
              detailTab === id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Công thức + Mô tả hình + Mô tả tiếng */}
      {detailTab === 'formula' ? (
        <div className="space-y-3">
          {!editing ? (
            <>
              <div className="rounded-lg border bg-muted/30 p-3">
                <div className="mb-1 flex items-center justify-between">
                  <h4 className="text-[12px] font-semibold text-foreground">Tóm tắt công thức chuyển đổi</h4>
                  <button type="button" onClick={startEdit} className="text-[11.5px] font-medium text-primary hover:underline">
                    Chỉnh sửa
                  </button>
                </div>
                <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-foreground/90">
                  {tpl.formulaSummary || 'Chưa có tóm tắt.'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border p-3">
                  <h4 className="mb-1.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
                    <Eye className="h-3.5 w-3.5 text-primary" /> Mô tả Hình ảnh (Visual)
                  </h4>
                  <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-muted-foreground">
                    {tpl.visualDescription || 'Chưa có mô tả hình ảnh.'}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <h4 className="mb-1.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
                    <Volume2 className="h-3.5 w-3.5 text-primary" /> Mô tả Âm thanh (Voice / BGM / SFX)
                  </h4>
                  <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-muted-foreground">
                    {tpl.audioDescription || 'Chưa có mô tả âm thanh.'}
                  </p>
                </div>
              </div>

              {tpl.narrative.length > 0 ? (
                <div className="rounded-lg border p-3">
                  <h4 className="mb-2 text-[12px] font-semibold text-foreground">Nhịp kể chuyện (Narrative Line · rea-video)</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead>
                        <tr className="border-b text-[11px] text-muted-foreground">
                          <th className="py-1.5 pr-3">Mốc</th>
                          <th className="py-1.5 pr-3">Shot</th>
                          <th className="py-1.5 pr-3">Nhiệm vụ</th>
                          <th className="py-1.5">Nội dung / Ý đồ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tpl.narrative.map((n, i) => (
                          <tr key={i} className="border-b last:border-0">
                            <td className="py-1.5 pr-3 font-mono text-[11px] text-muted-foreground">{n.time}</td>
                            <td className="py-1.5 pr-3 text-[11px]">{n.shots}</td>
                            <td className="py-1.5 pr-3"><span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">{n.job}</span></td>
                            <td className="py-1.5 text-foreground/90">{n.whatItSays}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {(tpl.remakeRecipe.requiredMaterials.length > 0 || tpl.remakeRecipe.pitfalls.length > 0 || tpl.remakeRecipe.voiceLock) ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-lg border p-3">
                    <h4 className="mb-1.5 text-[12px] font-semibold">Nguyên liệu cần chuẩn bị &amp; Cấu hình Remake</h4>
                    <div className="space-y-1 text-[12px] text-muted-foreground">
                      <div>Cấu trúc: <strong>{tpl.remakeRecipe.blocks} block × {tpl.remakeRecipe.blockSeconds}s</strong></div>
                      {tpl.remakeRecipe.voiceLock ? <div>Khóa giọng: <span className="text-foreground">{tpl.remakeRecipe.voiceLock}</span></div> : null}
                      {tpl.remakeRecipe.requiredMaterials.map((m, i) => <div key={i}>• {m}</div>)}
                    </div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <h4 className="mb-1.5 text-[12px] font-semibold">Lưu ý né lỗi khi clone</h4>
                    <div className="space-y-1 text-[12px] text-muted-foreground">
                      {tpl.remakeRecipe.pitfalls.map((p, i) => <div key={i}>• {p}</div>)}
                    </div>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <div className="space-y-3 rounded-lg border p-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11.5px] font-medium">Danh mục</label>
                  <select value={editCat} onChange={(e) => setEditCat(e.target.value as VideoTemplateCategory)} className="h-9 w-full rounded-lg border bg-background px-2.5 text-[12px]">
                    {(Object.keys(CATEGORY_LABELS) as Array<'all' | VideoTemplateCategory>)
                      .filter((k) => k !== 'all')
                      .map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-medium">Tags (cách nhau dấu phẩy)</label>
                  <input value={editTags} onChange={(e) => setEditTags(e.target.value)} className="h-9 w-full rounded-lg border bg-background px-3 text-[12px]" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-medium">Tóm tắt công thức</label>
                <textarea rows={2} value={formula} onChange={(e) => setFormula(e.target.value)} className="w-full rounded-lg border bg-background p-2 text-[12px]" />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-medium">Mô tả hình ảnh (Visual)</label>
                <textarea rows={4} value={visual} onChange={(e) => setVisual(e.target.value)} className="w-full rounded-lg border bg-background p-2 text-[12px]" />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-medium">Mô tả âm thanh (Voice / Music / SFX)</label>
                <textarea rows={4} value={audio} onChange={(e) => setAudio(e.target.value)} className="w-full rounded-lg border bg-background p-2 text-[12px]" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(false)} className="h-8 rounded-lg border px-3 text-[12px]">Huỷ</button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    onSaveNotes({
                      category: editCat,
                      tags: editTags.split(',').map((s) => s.trim()).filter(Boolean),
                      formulaSummary: formula,
                      visualDescription: visual,
                      audioDescription: audio,
                    })
                    setEditing(false)
                  }}
                  className="h-8 rounded-lg bg-primary px-3 text-[12px] font-medium text-primary-foreground"
                >
                  {saving ? 'Đang lưu…' : 'Lưu & đồng bộ VIDEO.md'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Tab 2: Shot-by-Shot */}
      {detailTab === 'shots' ? (
        <div className="space-y-2.5">
          {tpl.shots.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-[12.5px] text-muted-foreground">
              Chưa có danh sách shot. Bấm <strong>Chạy rea-video</strong> để tách tự động.
            </div>
          ) : (
            tpl.shots.map((s) => (
              <div key={s.index} className="rounded-lg border p-3">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Shot #{s.index}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{s.time} ({s.durationSec}s)</span>
                    <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium">{s.job}</span>
                  </div>
                  {s.madeWith ? <span className="text-[11px] text-muted-foreground">{s.madeWith}</span> : null}
                </div>
                <p className="text-[12.5px] text-foreground">{s.picture}</p>
                <div className="mt-2 grid grid-cols-1 gap-1.5 text-[11.5px] text-muted-foreground md:grid-cols-2">
                  <div><strong>Góc máy:</strong> {s.camera || '-'}</div>
                  <div><strong>Ánh sáng:</strong> {s.lighting || '-'}</div>
                  <div><strong>Overlay / Chữ:</strong> {s.overlays || '-'}</div>
                  <div><strong>Âm thanh / Thoại:</strong> {s.audio || '-'}</div>
                </div>
                {s.remakePrompt ? (
                  <div className="mt-2 rounded bg-muted/50 p-2 text-[11.5px] text-foreground/85">
                    <strong>Hướng remake:</strong> {s.remakePrompt}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}

      {/* Tab 3: VIDEO.md */}
      {detailTab === 'videomd' ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11.5px] text-muted-foreground">
            <span>Định dạng chuẩn <code>VIDEO.md</code> của <strong>JuneYaooo/rea-video</strong> — Bot/AI chỉ cần đọc file này là học ngay công thức, không cần phân tích lại.</span>
            <button type="button" onClick={onCopyMd} className="font-medium text-primary hover:underline">
              {copied ? 'Đã copy!' : 'Copy toàn bộ'}
            </button>
          </div>
          <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 font-mono text-[11.5px] leading-relaxed">
            {tpl.videoMd || '(Trống)'}
          </pre>
        </div>
      ) : null}

      {/* Tab 4: Video mẫu đã làm */}
      {detailTab === 'samples' ? (
        <div className="space-y-3">
          {tpl.samples.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-[12.5px] text-muted-foreground">
              Chưa có video mẫu nào được gắn vào template này.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {tpl.samples.map((sm) => (
                <div key={sm.id} className="space-y-2 rounded-lg border p-3">
                  <div>
                    <h4 className="text-[13px] font-semibold">{sm.title}</h4>
                    <div className="text-[11.5px] text-muted-foreground">
                      {[sm.character, sm.product, sm.lang?.toUpperCase()].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <SampleVideo
                    key={sm.finalVideoPath ?? ''}
                    src={sm.finalVideoPath ? `/api/video-templates/${tpl.id}/media/sample/${sm.id}/final` : null}
                  />
                  {sm.note ? <p className="text-[11.5px] text-muted-foreground">{sm.note}</p> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function SampleVideo({ src }: { src: string | null }) {
  const [unavailable, setUnavailable] = useState(false)
  if (!src || unavailable) {
    return <p className="rounded-lg border border-dashed px-3 py-4 text-[12.5px] text-muted-foreground">Video mẫu hiện chưa có trên máy chủ.</p>
  }
  return (
    <video
      src={src}
      controls
      playsInline
      preload="metadata"
      onError={() => setUnavailable(true)}
      className="max-h-[360px] w-full rounded-lg border bg-black object-contain"
    />
  )
}

function CreateTemplateDialog({
  busy,
  onClose,
  onSubmit,
}: {
  busy: boolean
  onClose: () => void
  onSubmit: (payload: Partial<VideoTemplateCreateInput>) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<VideoTemplateCategory>('ugc-product')
  const [sourceUrl, setSourceUrl] = useState('')
  const [tagsRaw, setTagsRaw] = useState('')
  const [formulaSummary, setFormulaSummary] = useState('')
  const [visualDescription, setVisualDescription] = useState('')
  const [audioDescription, setAudioDescription] = useState('')
  const [autoAnalyze, setAutoAnalyze] = useState(true)
  const [err, setErr] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    try {
      await onSubmit({
        title: title.trim(),
        category,
        sourceUrl: sourceUrl.trim() || undefined,
        tags: tagsRaw.split(',').map((s) => s.trim()).filter(Boolean),
        formulaSummary: formulaSummary.trim(),
        visualDescription: visualDescription.trim(),
        audioDescription: audioDescription.trim(),
        autoAnalyze,
      })
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Không tạo được template.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-lg space-y-3 rounded-xl border bg-card p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-semibold">Thêm Template Video mới (rea-video)</h3>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
        {err ? <div className="rounded-lg bg-destructive/10 p-2 text-[12px] text-destructive">{err}</div> : null}
        <div>
          <label className="mb-1 block text-[12px] font-medium">Tên concept / template *</label>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Review áo khoác mùa đông bên cốp xe SUV" className="h-9 w-full rounded-lg border bg-background px-3 text-[12.5px]" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium">Danh mục</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as VideoTemplateCategory)} className="h-9 w-full rounded-lg border bg-background px-2.5 text-[12.5px]">
              {(Object.keys(CATEGORY_LABELS) as Array<'all' | VideoTemplateCategory>)
                .filter((k) => k !== 'all')
                .map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium">Tags (phẩy cách)</label>
            <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="tiktok-shop, fashion, suv" className="h-9 w-full rounded-lg border bg-background px-3 text-[12.5px]" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[12px] font-medium">Link video gốc (TikTok / YouTube / IG)</label>
          <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://www.tiktok.com/@.../video/..." className="h-9 w-full rounded-lg border bg-background px-3 text-[12.5px]" />
        </div>
        <div>
          <label className="mb-1 block text-[12px] font-medium">Tóm tắt công thức (tuỳ chọn)</label>
          <textarea rows={2} value={formulaSummary} onChange={(e) => setFormulaSummary(e.target.value)} placeholder="Hook → Proof → CTA..." className="w-full rounded-lg border bg-background p-2.5 text-[12.5px]" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium">Mô tả hình (tuỳ chọn)</label>
            <textarea rows={2} value={visualDescription} onChange={(e) => setVisualDescription(e.target.value)} placeholder="Bối cảnh, ánh sáng, góc máy..." className="w-full rounded-lg border bg-background p-2 text-[12px]" />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium">Mô tả tiếng (tuỳ chọn)</label>
            <textarea rows={2} value={audioDescription} onChange={(e) => setAudioDescription(e.target.value)} placeholder="Giọng đọc, nhịp, nhạc nền..." className="w-full rounded-lg border bg-background p-2 text-[12px]" />
          </div>
        </div>
        <label className="flex items-center gap-2 text-[12px]">
          <input type="checkbox" checked={autoAnalyze} onChange={(e) => setAutoAnalyze(e.target.checked)} />
          Tự tải video gốc bằng <code>yt-dlp</code> và chạy phân tích <code>rea-video</code> ngay
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="h-8 rounded-lg border px-3 text-[12px]">Huỷ</button>
          <button type="submit" disabled={busy || !title.trim()} className="h-8 rounded-lg bg-primary px-4 text-[12px] font-medium text-primary-foreground disabled:opacity-50">
            {busy ? 'Đang tải & phân tích…' : 'Lưu vào Kho Template'}
          </button>
        </div>
      </form>
    </div>
  )
}
