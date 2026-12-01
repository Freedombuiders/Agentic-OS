import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, FolderOpen, Loader2, Sparkles, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import type { Product } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Markdown } from './markdown'
import { ProductCover } from './product-cover'
import { discountPct, errMsg, fmtVnd, productKeys, productsApi, useCoverJob, useProduct, useStartCover } from './products-api'
import { StatusBadge } from './status-badge'

function EditTab({ product }: { product: Product }) {
  const qc = useQueryClient()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const value = draft ?? product.raw
  const save = useMutation({
    mutationFn: () => productsApi.save(product.slug, value),
    onSuccess: () => {
      toast.success('Đã lưu.')
      setDraft(null)
      setError(null)
      void qc.invalidateQueries({ queryKey: productKeys.list })
      void qc.invalidateQueries({ queryKey: productKeys.one(product.slug) })
      void qc.invalidateQueries({ queryKey: productKeys.knowledge })
    },
    onError: (e) => setError(errMsg(e)),
  })
  return (
    <div className="grid gap-2">
      <Textarea
        value={value}
        onChange={(e) => setDraft(e.target.value)}
        spellCheck={false}
        className="min-h-[28rem] font-mono text-xs"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={draft === null} onClick={() => { setDraft(null); setError(null) }}>Hoàn tác</Button>
        <Button disabled={draft === null || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </div>
    </div>
  )
}

function CoverSection({ product }: { product: Product }) {
  const job = useCoverJob(product.slug, true).data
  const start = useStartCover()
  const [openForm, setOpenForm] = useState(false)
  const [ghiChu, setGhiChu] = useState('')
  const running = job?.status === 'running'
  const submit = () => {
    start.mutate({ slug: product.slug, ghiChu: ghiChu.trim() || undefined }, { onSuccess: () => setOpenForm(false) })
  }
  return (
    <div className="grid gap-2">
      <ProductCover slug={product.slug} loai={product.loai} anh={product.anh} ten={product.ten} className="rounded-lg" />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={running} onClick={() => setOpenForm((v) => !v)}>
          {running ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {running ? 'Codex đang vẽ…' : product.anh ? 'Tạo lại ảnh' : 'Tạo ảnh bằng Codex'}
        </Button>
        {running ? <span className="text-xs text-muted-foreground">Mất khoảng 30 đến 90 giây.</span> : null}
      </div>
      {openForm && !running ? (
        <div className="flex flex-wrap gap-2">
          <Input className="min-w-48 flex-1" maxLength={500} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit() }} placeholder="Gợi ý thêm cho ảnh (tuỳ chọn)" />
          <Button disabled={start.isPending} onClick={submit}>Tạo</Button>
        </div>
      ) : null}
      {job?.status === 'error' && job.error ? <p className="text-sm text-destructive">{job.error}</p> : null}
    </div>
  )
}

function Overview({ product }: { product: Product }) {
  const info = Object.entries(product.thongTin)
  return (
    <div className="grid gap-4">
      {product.doiTuong ? (
        <div>
          <p className="text-xs text-muted-foreground">Đối tượng</p>
          <p className="text-sm">{product.doiTuong}</p>
        </div>
      ) : null}
      {info.length ? (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
          {info.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="text-sm">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {product.goi.length ? (
        <Table>
          <TableHeader>
            <TableRow><TableHead>Gói</TableHead><TableHead>Giá</TableHead><TableHead>Mô tả</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {product.goi.map((g, i) => (
              <TableRow key={`${g.ten}-${i}`}>
                <TableCell className="font-medium">{g.ten}</TableCell>
                <TableCell>{fmtVnd(g.gia)}</TableCell>
                <TableCell className="whitespace-normal text-muted-foreground">{g.moTa ?? ''}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      {product.body.trim() ? <Markdown text={product.body} /> : <p className="text-sm text-muted-foreground">Chưa có nội dung. Mở tab Sửa để viết.</p>}
    </div>
  )
}

export function ProductSheet({
  slug, tab, onTabChange, onClose,
}: {
  slug: string | null
  tab: string
  onTabChange: (t: string) => void
  onClose: () => void
}) {
  const q = useProduct(slug)
  const p = q.data
  const open = async () => {
    try {
      await productsApi.open(slug ?? undefined)
    } catch (e) {
      toast.error(errMsg(e))
    }
  }
  return (
    <Sheet open={!!slug} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent side="right" className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="text-xl leading-snug">{p?.ten ?? 'Sản phẩm'}</SheetTitle>
          <SheetDescription asChild>
            <div className="flex flex-wrap items-center gap-2">
              {p ? (
                <>
                  <Badge variant="secondary">{p.nhanLoai}</Badge>
                  <StatusBadge status={p.trangThai} />
                  {p.gia !== null ? (
                    <span className="flex items-baseline gap-2">
                      <span className="text-lg font-semibold text-foreground">{fmtVnd(p.gia)}{p.donVi ? `/${p.donVi}` : ''}</span>
                      {p.giaGoc !== null && p.giaGoc > p.gia ? <span className="text-sm line-through">{fmtVnd(p.giaGoc)}</span> : null}
                      {discountPct(p.gia, p.giaGoc) > 0 ? <Badge>-{discountPct(p.gia, p.giaGoc)}%</Badge> : null}
                    </span>
                  ) : null}
                </>
              ) : null}
            </div>
          </SheetDescription>
          {p ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {p.link ? (
                <Button asChild size="sm">
                  <a href={p.link} target="_blank" rel="noreferrer"><ExternalLink /> Mở trang đăng ký</a>
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={() => void open()}><FolderOpen /> Mở thư mục</Button>
            </div>
          ) : null}
        </SheetHeader>
        <div className="px-4 pb-6">
          {q.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : q.isError ? (
            <p className="text-sm text-destructive">{errMsg(q.error)}</p>
          ) : p ? (
            <div className="grid gap-3">
              <CoverSection product={p} />
              {p.warnings.length ? (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm">
                  <p className="flex items-center gap-1.5 font-medium"><TriangleAlert className="size-4" /> Cần chú ý</p>
                  <ul className="list-disc pl-5">{p.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                </div>
              ) : null}
              <Tabs value={tab} onValueChange={onTabChange}>
                <TabsList className="flex h-auto flex-wrap justify-start">
                  <TabsTrigger value="overview">Tổng quan</TabsTrigger>
                  {p.docs.map((d) => <TabsTrigger key={d.file} value={`doc:${d.file}`}>{d.title}</TabsTrigger>)}
                  <TabsTrigger value="edit">Sửa</TabsTrigger>
                </TabsList>
                <TabsContent value="overview" className="mt-3"><Overview product={p} /></TabsContent>
                {p.docs.map((d) => (
                  <TabsContent key={d.file} value={`doc:${d.file}`} className="mt-3"><Markdown text={d.content} /></TabsContent>
                ))}
                <TabsContent value="edit" className="mt-3"><EditTab key={p.updatedAt} product={p} /></TabsContent>
              </Tabs>
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
