import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ProductTemplate } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { productsI18n } from '@/i18n/products'
import { errMsg, productKeys, productsApi } from './products-api'

export function CreateProductDialog({
  open, onOpenChange, templates, onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  templates: ProductTemplate[]
  onCreated: (slug: string) => void
}) {
  const t = productsI18n.useT()
  const qc = useQueryClient()
  const [ten, setTen] = useState('')
  const [loai, setLoai] = useState('')
  const effectiveLoai = loai || templates[0]?.loai || ''

  const create = useMutation({
    mutationFn: () => productsApi.create({ ten: ten.trim(), loai: effectiveLoai }),
    onSuccess: (p) => {
      toast.success(t('products.create.toast'))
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
          <DialogTitle>{t('products.create.title')}</DialogTitle>
          <DialogDescription>{t('products.create.description')}</DialogDescription>
        </DialogHeader>
        {templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('products.create.noTemplatesPrefix')}
            <code className="rounded bg-muted px-1">_mau/</code>
            {t('products.create.noTemplatesSuffix')}
          </p>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="p-ten">{t('products.create.nameLabel')}</Label>
              <Input id="p-ten" value={ten} onChange={(e) => setTen(e.target.value)} placeholder={t('products.create.namePlaceholder')} />
            </div>
            <div className="grid gap-1.5">
              <Label>{t('products.create.typeLabel')}</Label>
              <Select value={effectiveLoai} onValueChange={setLoai}>
                <SelectTrigger><SelectValue placeholder={t('products.create.typePlaceholder')} /></SelectTrigger>
                <SelectContent>
                  {templates.map((tpl) => <SelectItem key={tpl.loai} value={tpl.loai}>{tpl.nhanLoai}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('products.create.cancel')}</Button>
          <Button disabled={!ten.trim() || !effectiveLoai || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? t('products.create.creating') : t('products.create.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
