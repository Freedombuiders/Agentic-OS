import { useMemo, useState } from 'react'
import { Bot, BookOpen, FolderOpen, Plus, Search, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { PRODUCT_BOT_STATUSES, PRODUCT_STATUSES, PRODUCT_STATUS_LABEL, type ProductStatus, type ProductSummary } from '@aios/shared'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CreateProductDialog } from './create-product-dialog'
import { KnowledgeDialog } from './knowledge-dialog'
import { ProductSheet } from './product-sheet'
import { ProductCover } from './product-cover'
import { discountPct, errMsg, fmtVnd, productsApi, useProducts } from './products-api'
import { StatusBadge } from './status-badge'

function ProductCard({ p, onOpen }: { p: ProductSummary; onOpen: () => void }) {
  const inBot = PRODUCT_BOT_STATUSES.includes(p.trangThai)
  const pct = discountPct(p.gia, p.giaGoc)
  return (
    <Card role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen() }}
      className="group h-full min-w-0 cursor-pointer gap-0 overflow-hidden py-0 transition-shadow hover:shadow-md">
      <ProductCover slug={p.slug} loai={p.loai} anh={p.anh} ten={p.ten} showAction>
        <div className="absolute top-2 left-2 rounded-md bg-background/80 backdrop-blur-sm"><StatusBadge status={p.trangThai} /></div>
        <Badge variant="outline" className="absolute top-2 right-2 border-transparent bg-background/85 backdrop-blur-sm">{p.nhanLoai}</Badge>
      </ProductCover>
      <CardContent className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-semibold leading-snug">{p.ten}</h3>
          {p.warnings.length ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="flex shrink-0 items-center gap-0.5 text-amber-600"><TriangleAlert className="size-4" />{p.warnings.length}</span>
              </TooltipTrigger>
              <TooltipContent>{p.warnings.join(' · ')}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        {p.gia !== null ? (
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-lg font-semibold text-foreground">{fmtVnd(p.gia)}{p.donVi ? `/${p.donVi}` : ''}</span>
            {p.giaGoc !== null && p.giaGoc > p.gia ? <span className="text-sm text-muted-foreground line-through">{fmtVnd(p.giaGoc)}</span> : null}
            {pct > 0 ? <Badge className="h-4 px-1.5 text-[11px]">-{pct}%</Badge> : null}
          </p>
        ) : null}
        {p.moTaNgan ? <p className="line-clamp-2 text-sm text-muted-foreground">{p.moTaNgan}</p> : null}
        {p.doiTuong ? <p className="line-clamp-1 text-xs text-muted-foreground">Dành cho: {p.doiTuong}</p> : null}
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          {p.tags.map((t) => <Badge key={t} variant="outline" className="font-normal">{t}</Badge>)}
          {inBot ? <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"><Bot className="size-3.5" /> Bot dùng</span> : null}
        </div>
      </CardContent>
    </Card>
  )
}

export function ProductsPage() {
  const q = useProducts()
  const [loai, setLoai] = useState('all')
  const [status, setStatus] = useState<'all' | ProductStatus>('all')
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [knowledgeOpen, setKnowledgeOpen] = useState(false)
  const [slug, setSlug] = useState<string | null>(null)
  const [tab, setTab] = useState('overview')

  const products = useMemo(() => q.data?.products ?? [], [q.data])
  const templates = useMemo(() => q.data?.templates ?? [], [q.data])

  const types = useMemo(() => {
    const m = new Map<string, { nhanLoai: string; count: number }>()
    for (const t of templates) m.set(t.loai, { nhanLoai: t.nhanLoai, count: 0 })
    for (const p of products) {
      const cur = m.get(p.loai)
      m.set(p.loai, { nhanLoai: cur?.nhanLoai ?? p.nhanLoai, count: (cur?.count ?? 0) + 1 })
    }
    return [...m.entries()]
  }, [products, templates])

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase()
    return products.filter((p) => {
      if (loai !== 'all' && p.loai !== loai) return false
      if (status !== 'all' && p.trangThai !== status) return false
      if (!s) return true
      return [p.ten, p.moTaNgan ?? '', ...p.tags].some((x) => x.toLowerCase().includes(s))
    })
  }, [products, loai, status, search])

  const openFolder = async () => {
    try { await productsApi.open() } catch (e) { toast.error(errMsg(e)) }
  }
  const show = (s: string, t = 'overview') => { setSlug(s); setTab(t) }

  return (
    <>
      <PageHeader
        actions={
          <>
            <Button variant="outline" onClick={() => setKnowledgeOpen(true)}><BookOpen /> Kiến thức cho bot</Button>
            <Button variant="outline" onClick={() => void openFolder()}><FolderOpen /> Mở thư mục</Button>
            <Button onClick={() => setCreateOpen(true)}><Plus /> Thêm</Button>
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3 lg:px-6">
        <div className="shrink-0 space-y-3">
          {q.data ? (
            <p className="flex min-w-0 gap-2 text-xs text-muted-foreground">
              <span className="truncate" title={q.data.dir}>{q.data.dir}</span>
              <span className="shrink-0">· Sửa file .md bằng Obsidian hay bất kỳ trình soạn nào, quay lại đây là thấy.</span>
            </p>
          ) : null}

          {q.data?.errors.length ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
              <p className="font-medium">Không đọc được: {q.data.errors.map((e) => e.slug).join(', ')}, kiểm tra phần --- đầu file</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {q.data.errors.map((e) => <li key={e.slug}><span className="font-medium text-foreground">{e.slug}</span>: {e.error}</li>)}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup type="single" variant="outline" value={loai} onValueChange={(v) => v && setLoai(v)} className="flex-wrap">
              <ToggleGroupItem value="all" className="h-9 max-md:h-11">Tất cả ({products.length})</ToggleGroupItem>
              {types.map(([k, v]) => (
                <ToggleGroupItem key={k} value={k} className="h-9 max-md:h-11">{v.nhanLoai} ({v.count})</ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Select value={status} onValueChange={(v) => setStatus(v as 'all' | ProductStatus)}>
              <SelectTrigger className="w-40 max-md:h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả trạng thái</SelectItem>
                {PRODUCT_STATUSES.map((s) => <SelectItem key={s} value={s}>{PRODUCT_STATUS_LABEL[s]}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="relative min-w-48 flex-1 sm:max-w-xs">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-8 max-md:h-11" placeholder="Tìm tên, mô tả, thẻ…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-6">
          {q.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-80" />)}
            </div>
          ) : q.isError ? (
            <p className="text-sm text-destructive">{errMsg(q.error)}</p>
          ) : products.length === 0 ? (
            <div className="grid justify-items-center gap-3 rounded-lg border border-dashed p-8 text-center">
              <p className="font-medium">Chưa có sản phẩm nào</p>
              <p className="max-w-lg text-sm text-muted-foreground">
                Mỗi sản phẩm là một thư mục <code className="rounded bg-muted px-1">san-pham/&lt;tên&gt;/</code> trong second brain, gồm file{' '}
                <code className="rounded bg-muted px-1">index.md</code> (thông tin và nội dung bán hàng) và các file .md khác như FAQ, xử lý từ chối, kịch bản chốt.
              </p>
              <Button onClick={() => setCreateOpen(true)}><Plus /> Thêm sản phẩm</Button>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có sản phẩm khớp bộ lọc.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((p) => <ProductCard key={p.slug} p={p} onOpen={() => show(p.slug)} />)}
            </div>
          )}
        </div>
      </div>

      <ProductSheet slug={slug} tab={tab} onTabChange={setTab} onClose={() => setSlug(null)} />
      <CreateProductDialog open={createOpen} onOpenChange={setCreateOpen} templates={templates} onCreated={(s) => show(s, 'edit')} />
      <KnowledgeDialog open={knowledgeOpen} onOpenChange={setKnowledgeOpen} />
    </>
  )
}
