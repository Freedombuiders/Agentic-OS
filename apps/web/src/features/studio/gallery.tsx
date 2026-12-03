import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { STUDIO_CATEGORY_LABELS, type StudioCategory, type StudioKind, type StudioTemplate } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { Picked } from './studio-page'
import { useTemplates } from './studio-api'

const MAX = 12
type Level = 'all' | 'easy' | 'mid' | 'hard'
const LEVELS: { id: Level; label: string }[] = [{ id: 'all', label: 'Mọi độ khó' }, { id: 'easy', label: 'Dễ' }, { id: 'mid', label: 'Vừa' }, { id: 'hard', label: 'Khó' }]
const levelOf = (d: number | null): Level => (d == null ? 'mid' : d <= 2 ? 'easy' : d === 3 ? 'mid' : 'hard')
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()

function Dots({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={`Độ khó ${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={cn('size-1.5 rounded-full', i <= n ? 'bg-primary' : 'bg-muted-foreground/25')} />)}
    </span>
  )
}

function Card({ t, selected, multi, onClick }: { t: StudioTemplate; selected: boolean; multi: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('group relative flex flex-col overflow-hidden rounded-lg border bg-card text-left transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring', selected && 'ring-2 ring-primary')}>
      <div className="relative aspect-[9/16] w-full bg-muted">
        <img src={t.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
        {multi ? (
          <span className={cn('absolute right-2 top-2 flex size-6 items-center justify-center rounded-full border bg-background/90', selected && 'border-primary bg-primary text-primary-foreground')}>
            {selected ? <Check className="size-4" /> : null}
          </span>
        ) : null}
      </div>
      <div className="space-y-1.5 p-2.5">
        <p className="line-clamp-1 text-sm font-medium">{t.name}</p>
        {t.kind === 'edit'
          ? <p className="line-clamp-2 text-xs text-muted-foreground">{t.blurb}</p>
          : <p className="line-clamp-1 text-xs text-muted-foreground">{t.genre || STUDIO_CATEGORY_LABELS[t.category]}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {t.difficulty != null ? <Dots n={t.difficulty} /> : null}
          {t.narration ? <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">Có lời đọc</Badge> : null}
          {!t.ready ? <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">Cần cài thêm</Badge> : null}
        </div>
      </div>
    </button>
  )
}

export function Gallery({ onPick }: { onPick: (p: Picked) => void }) {
  const all = useTemplates()
  const [kind, setKind] = useState<StudioKind>('motion')
  const [cat, setCat] = useState<StudioCategory | 'all'>('all')
  const [text, setText] = useState('')
  const [narr, setNarr] = useState(false)
  const [level, setLevel] = useState<Level>('all')
  const [multi, setMulti] = useState(false)
  const [sel, setSel] = useState<string[]>([])

  const ofKind = useMemo(() => (all.data ?? []).filter((t) => t.kind === kind), [all.data, kind])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const t of ofKind) c[t.category] = (c[t.category] ?? 0) + 1
    return c
  }, [ofKind])
  const list = useMemo(() => {
    const s = norm(text.trim())
    return ofKind.filter((t) =>
      (kind === 'edit' || cat === 'all' || t.category === cat) &&
      (!narr || t.narration) && (level === 'all' || levelOf(t.difficulty) === level) &&
      (!s || norm(`${t.name} ${t.blurb} ${t.genre}`).includes(s)))
  }, [ofKind, kind, cat, text, narr, level])

  const cats = (Object.keys(STUDIO_CATEGORY_LABELS) as StudioCategory[]).filter((c) => c !== 'edit')
  const click = (t: StudioTemplate) => {
    if (!multi) return onPick({ kind: t.kind, refs: [t.ref] })
    setSel((p) => (p.includes(t.ref) ? p.filter((r) => r !== t.ref) : p.length >= MAX ? p : [...p, t.ref]))
  }
  const switchKind = (k: StudioKind) => { setKind(k); setSel([]); setCat('all') }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5">
          {([['motion', 'Video đồ hoạ'], ['edit', 'Edit video tự quay']] as const).map(([k, label]) => (
            <Button key={k} size="sm" variant={kind === k ? 'default' : 'ghost'} onClick={() => switchKind(k)}>
              {label} <span className="ml-1 opacity-70">{(all.data ?? []).filter((t) => t.kind === k).length || ''}</span>
            </Button>
          ))}
        </div>
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm mẫu…" className="pl-8" />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Switch id="multi" checked={multi} onCheckedChange={(v) => { setMulti(v); setSel([]) }} />
          <Label htmlFor="multi" className="text-sm">Chọn nhiều mẫu</Label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {kind === 'motion' ? (
          <>
            <Button size="sm" variant={cat === 'all' ? 'secondary' : 'outline'} onClick={() => setCat('all')}>Tất cả {ofKind.length}</Button>
            {cats.map((c) => (
              <Button key={c} size="sm" variant={cat === c ? 'secondary' : 'outline'} onClick={() => setCat(c)}>{STUDIO_CATEGORY_LABELS[c]} {counts[c] ?? 0}</Button>
            ))}
            <span className="mx-1 h-5 w-px bg-border" />
          </>
        ) : null}
        <Button size="sm" variant={narr ? 'secondary' : 'outline'} onClick={() => setNarr(!narr)}>Có lời đọc</Button>
        {kind === 'motion' ? LEVELS.map((l) => (
          <Button key={l.id} size="sm" variant={level === l.id ? 'secondary' : 'outline'} onClick={() => setLevel(l.id)}>{l.label}</Button>
        )) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-auto pb-16">
        {all.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="aspect-[9/18]" />)}</div>
        ) : all.isError ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Chưa lấy được danh sách mẫu: {all.error instanceof Error ? all.error.message : 'lỗi không rõ'}. Xem tab Cài đặt để kiểm tra bộ dựng video.</p>
        ) : list.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Không có mẫu nào khớp.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {list.map((t) => <Card key={`${t.kind}:${t.ref}`} t={t} multi={multi} selected={sel.includes(t.ref)} onClick={() => click(t)} />)}
          </div>
        )}
      </div>

      {multi && sel.length > 0 ? (
        <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 rounded-lg border bg-background p-3 shadow-lg">
          <span className="text-sm">Đã chọn {sel.length}/{MAX} mẫu</span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSel([])}>Bỏ chọn</Button>
            <Button size="sm" onClick={() => onPick({ kind, refs: sel })}>Tạo video từ {sel.length} mẫu</Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
