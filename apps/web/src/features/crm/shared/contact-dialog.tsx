// Dialog thêm khách mới (dùng ở tab Khách hàng và ở hồ sơ công ty). Cảnh báo trùng SĐT/email khi gõ.
import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { CrmLifecycle } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { crmApi, CRM_KEY, useCrmMutation, useCrmSettings } from '../crm-api'
import { crmHref } from '../routes'
import { normPhone } from '../lib/format'
import { Callout } from '../ui/common'
import { ComboInput, LifecycleSelect, OwnerPicker, TagsInput } from './fields'
import { CompanyPicker } from './pickers'

export function ContactCreateDialog({ open, onOpenChange, companyId: fixedCompany, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; companyId?: number | null; onCreated?: (id: number) => void }) {
  const { settings } = useCrmSettings()
  const [f, setF] = useState({ name: '', phone: '', email: '', zalo: '', position: '', source: '', owner: settings.userName, lifecycle: 'lead' as CrmLifecycle })
  const [companyId, setCompanyId] = useState<number | null>(fixedCompany ?? null)
  const [tags, setTags] = useState<string[]>([])
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))
  const phone = useDeferredValue(normPhone(f.phone))
  const email = useDeferredValue(f.email.trim())
  const checkable = phone.length >= 8 || email.includes('@')
  const dups = useQuery({
    queryKey: [...CRM_KEY, 'dup-check', phone, email],
    queryFn: () => crmApi.duplicates({ phone: phone.length >= 8 ? phone : undefined, email: email.includes('@') ? email : undefined }),
    enabled: open && checkable,
  })
  const create = useCrmMutation(crmApi.createContact, { success: 'Đã thêm khách.' })
  const reset = () => {
    setF({ name: '', phone: '', email: '', zalo: '', position: '', source: '', owner: settings.userName, lifecycle: 'lead' })
    setTags([])
    setCompanyId(fixedCompany ?? null)
  }
  const submit = () =>
    create.mutate([{ ...f, companyId, tags, name: f.name.trim() }], {
      onSuccess: (c) => {
        reset()
        onOpenChange(false)
        onCreated?.(c.id)
      },
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Thêm khách</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Tên *</Label>
            <Input autoFocus value={f.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Số điện thoại</Label>
            <Input value={f.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input value={f.email} onChange={(e) => set('email', e.target.value)} type="email" />
          </div>
          {!!dups.data?.length && (
            <Callout tone="warn" className="sm:col-span-2">
              Có thể đã có khách này:{' '}
              {dups.data.map((d) => (
                <Link key={d.id} to={crmHref('khach-hang', { id: d.id })} onClick={() => onOpenChange(false)} className="mr-2 font-medium underline">
                  {d.name}
                  {d.phone && ` (${d.phone})`}
                </Link>
              ))}
            </Callout>
          )}
          <div className="space-y-1">
            <Label className="text-xs">Zalo</Label>
            <Input value={f.zalo} onChange={(e) => set('zalo', e.target.value)} placeholder="SĐT Zalo nếu khác" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Chức vụ</Label>
            <Input value={f.position} onChange={(e) => set('position', e.target.value)} />
          </div>
          {fixedCompany == null && (
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs">Công ty</Label>
              <CompanyPicker value={companyId} onChange={setCompanyId} />
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-xs">Nguồn</Label>
            <ComboInput value={f.source} onChange={(v) => set('source', v)} options={settings.sources} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Người phụ trách</Label>
            <OwnerPicker value={f.owner} onChange={(v) => set('owner', v)} placeholder="" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Vòng đời</Label>
            <LifecycleSelect value={f.lifecycle} onChange={(v) => set('lifecycle', v)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Nhãn</Label>
            <TagsInput value={tags} onChange={setTags} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button disabled={!f.name.trim() || create.isPending} onClick={submit}>
            Thêm khách
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
