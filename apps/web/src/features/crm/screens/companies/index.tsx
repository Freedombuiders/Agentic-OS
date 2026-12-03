// Tab "Công ty": danh sách + chi tiết (id=).
import { useDeferredValue, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { crmApi, useCompanies, useCrmMutation, useCrmSettings } from '../../crm-api'
import { OptionSelect, OwnerPicker } from '../../shared'
import { Empty, SplitView } from '../../ui/common'
import { CompanyDetail } from './company-detail'

const PAGE = 30

export function CompaniesScreen() {
  const [params, setParams] = useSearchParams()
  const id = Number(params.get('id')) || null
  const { settings } = useCrmSettings()
  const [q, setQ] = useState('')
  const [owner, setOwner] = useState('')
  const [tag, setTag] = useState('')
  const [deleted, setDeleted] = useState(false)
  const [page, setPage] = useState(0)
  const [adding, setAdding] = useState(false)
  const dq = useDeferredValue(q.trim())
  const list = useCompanies({ q: dq || undefined, owner: owner || undefined, tag: tag || undefined, deleted: deleted || undefined, limit: PAGE, offset: page * PAGE })
  const total = list.data?.total ?? 0
  const open = (cid: number | null) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (cid) n.set('id', String(cid))
      else n.delete('id')
      return n
    })
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(0)
  }
  const owners = [...new Set([settings.userName, ...settings.owners].filter(Boolean))]
  const compact = !!id

  const listPane = (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Tìm tên, MST, ngành…" value={q} onChange={(e) => reset(setQ)(e.target.value)} />
          </div>
          <Button onClick={() => setAdding(true)}>
            <Plus /> Thêm công ty
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <OptionSelect value={owner} onChange={reset(setOwner)} emptyLabel="Mọi người phụ trách" options={owners.map((s) => ({ value: s, label: s }))} />
          <OptionSelect value={tag} onChange={reset(setTag)} emptyLabel="Mọi nhãn" options={settings.tags.map((s) => ({ value: s, label: s }))} />
          <OptionSelect value={deleted ? 'deleted' : ''} onChange={(v) => reset(setDeleted)(v === 'deleted')} emptyLabel="Đang dùng" options={[{ value: 'deleted', label: 'Đã xoá' }]} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {list.isLoading ? (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        ) : list.isError ? (
          <Empty>Không tải được danh sách công ty: {list.error instanceof Error ? list.error.message : 'lỗi không rõ'}.</Empty>
        ) : !list.data?.items.length ? (
          <Empty>{deleted ? 'Không có công ty nào đã xoá.' : dq || owner || tag ? 'Không có công ty khớp bộ lọc.' : 'Chưa có công ty nào.'}</Empty>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Công ty</TableHead>
                  {!compact && <TableHead>MST</TableHead>}
                  {!compact && <TableHead>Ngành</TableHead>}
                  {!compact && <TableHead>Quy mô</TableHead>}
                  <TableHead className="text-right">Số khách</TableHead>
                  {!compact && <TableHead>Phụ trách</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.items.map((c) => (
                  <TableRow key={c.id} onClick={() => open(c.id)} data-state={c.id === id ? 'selected' : undefined} className="cursor-pointer">
                    <TableCell>
                      <p className="font-medium">{c.name}</p>
                      {c.tags.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {c.tags.slice(0, 3).map((t) => (
                            <Badge key={t} variant="outline">
                              {t}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    {!compact && <TableCell>{c.taxCode}</TableCell>}
                    {!compact && <TableCell>{c.industry}</TableCell>}
                    {!compact && <TableCell>{c.size}</TableCell>}
                    <TableCell className="text-right tabular-nums">{c.contactCount ?? 0}</TableCell>
                    {!compact && <TableCell>{c.owner}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      {total > PAGE && (
        <div className="flex shrink-0 items-center justify-between pb-3 text-xs text-muted-foreground">
          <span>
            {page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)} / {total} công ty
          </span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon-sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Trang trước">
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon-sm" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(page + 1)} aria-label="Trang sau">
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
      <SplitView list={listPane} detail={id ? <CompanyDetail key={id} id={id} onOpen={open} /> : undefined} />
      <AddCompany open={adding} onOpenChange={setAdding} onCreated={open} />
    </>
  )
}

function AddCompany({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: number) => void }) {
  const { settings } = useCrmSettings()
  const [f, setF] = useState({ name: '', taxCode: '', industry: '', size: '', phone: '', owner: settings.userName })
  const create = useCrmMutation(crmApi.createCompany, { success: 'Đã thêm công ty.' })
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm công ty</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Tên công ty *</Label>
            <Input autoFocus value={f.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Mã số thuế</Label>
            <Input value={f.taxCode} onChange={(e) => set('taxCode', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Điện thoại</Label>
            <Input value={f.phone} onChange={(e) => set('phone', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Ngành</Label>
            <Input value={f.industry} onChange={(e) => set('industry', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Quy mô</Label>
            <Input value={f.size} onChange={(e) => set('size', e.target.value)} placeholder="VD 10–50 người" />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Người phụ trách</Label>
            <OwnerPicker value={f.owner} onChange={(v) => set('owner', v)} placeholder="" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            disabled={!f.name.trim() || create.isPending}
            onClick={() =>
              create.mutate([{ ...f, name: f.name.trim() }], {
                onSuccess: (c) => {
                  setF({ name: '', taxCode: '', industry: '', size: '', phone: '', owner: settings.userName })
                  onOpenChange(false)
                  onCreated(c.id)
                },
              })
            }
          >
            Thêm công ty
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
