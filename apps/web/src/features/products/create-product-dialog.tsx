import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ProductTemplate } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { errMsg, productKeys, productsApi } from './products-api'

export function CreateProductDialog({
  open, onOpenChange, templates, onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  templates: ProductTemplate[]
  onCreated: (slug: string) => void
}) {
  const qc = useQueryClient()
  const [ten, setTen] = useState('')
  const [loai, setLoai] = useState('')
  const effectiveLoai = loai || templates[0]?.loai || ''

  const create = useMutation({
    mutationFn: () => productsApi.create({ ten: ten.trim(), loai: effectiveLoai }),
    onSuccess: (p) => {
      toast.success('Đã tạo sản phẩm.')
      void qc.invalidateQueries({ queryKey: productKeys.list })
      setTen('')
      onOpenChange(false)
      onCreated(p.slug)
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm sản phẩm hoặc dịch vụ</DialogTitle>
          <DialogDescription>Tạo thư mục mới từ mẫu theo loại, sau đó điền nội dung ở tab Sửa.</DialogDescription>
        </DialogHeader>
        {templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Chưa có mẫu nào. Mẫu theo loại nằm trong thư mục <code className="rounded bg-muted px-1">_mau/</code> (mỗi loại một file .md).
            Thêm file mẫu vào đó rồi quay lại đây.
          </p>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="p-ten">Tên</Label>
              <Input id="p-ten" value={ten} onChange={(e) => setTen(e.target.value)} placeholder="Ví dụ: Khoá học Content 30 ngày" />
            </div>
            <div className="grid gap-1.5">
              <Label>Loại</Label>
              <Select value={effectiveLoai} onValueChange={setLoai}>
                <SelectTrigger><SelectValue placeholder="Chọn loại" /></SelectTrigger>
                <SelectContent>
                  {templates.map((t) => <SelectItem key={t.loai} value={t.loai}>{t.nhanLoai}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Huỷ</Button>
          <Button disabled={!ten.trim() || !effectiveLoai || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? 'Đang tạo…' : 'Tạo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
