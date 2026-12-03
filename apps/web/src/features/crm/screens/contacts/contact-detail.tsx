// Hồ sơ khách 360°.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Building2, Mail, MessageCircle, Phone, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { CrmContact, CrmContactInput, CrmLifecycle } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { crmApi, useContact, useCrmMutation, useCrmSettings } from '../../crm-api'
import { crmHref } from '../../routes'
import { normPhone } from '../../lib/format'
import {
  ActivityTimeline,
  CompanyPicker,
  ComboInput,
  ContractList,
  CustomFieldsForm,
  DealList,
  FormField,
  LifecycleSelect,
  OwnerPicker,
  QuickDealForm,
  TagsInput,
  TaskList,
} from '../../shared'
import { Callout, Section, useConfirm } from '../../ui/common'

type Draft = Pick<CrmContact, 'name' | 'phone' | 'email' | 'zalo' | 'position' | 'companyId' | 'source' | 'owner' | 'tags' | 'address' | 'birthday' | 'gender' | 'website' | 'notes' | 'custom'>
const draftOf = (c: CrmContact): Draft => ({ name: c.name, phone: c.phone, email: c.email, zalo: c.zalo, position: c.position, companyId: c.companyId, source: c.source, owner: c.owner, tags: c.tags, address: c.address, birthday: c.birthday, gender: c.gender, website: c.website, notes: c.notes, custom: c.custom })

export function ContactDetail({ id, onOpen }: { id: number; onOpen: (id: number | null) => void }) {
  const q = useContact(id)
  const { settings } = useCrmSettings()
  const confirm = useConfirm()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [quickDeal, setQuickDeal] = useState(false)
  const [merge, setMerge] = useState<CrmContact | null>(null)
  const [keep, setKeep] = useState<'this' | 'other'>('this')
  const upd = useCrmMutation(crmApi.updateContact)
  const del = useCrmMutation(crmApi.deleteContact, { success: 'Đã xoá khách (có thể khôi phục).' })
  const restore = useCrmMutation(crmApi.restoreContact, { success: 'Đã khôi phục.' })
  const mergeM = useCrmMutation(crmApi.mergeContacts, { success: 'Đã gộp khách.' })

  const d = q.data
  const version = d?.contact.updatedAt
  useEffect(() => {
    if (d) setDraft(draftOf(d.contact))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.contact.id, version])

  const back = (
    <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => onOpen(null)}>
      <ArrowLeft /> Danh sách
    </Button>
  )
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Đang tải hồ sơ…</p>
  if (q.isError || !d || !draft) return <div className="space-y-2">{back}<Callout tone="danger">Không tải được hồ sơ khách{q.error instanceof Error ? `: ${q.error.message}` : '.'}</Callout></div>

  const c = d.contact
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(c))
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v })
  const save = () => {
    if (!draft.name.trim()) return toast.error('Tên không được để trống.')
    upd.mutate([id, draft as CrmContactInput], { onSuccess: () => toast.success('Đã lưu.') })
  }
  const setLifecycle = (lifecycle: CrmLifecycle) => upd.mutate([id, { lifecycle }], { onSuccess: () => toast.success('Đã đổi vòng đời.') })
  const zaloNum = normPhone(c.zalo || c.phone)
  const deleted = !!c.deletedAt

  const doMerge = async () => {
    if (!merge) return
    const keepId = keep === 'this' ? c.id : merge.id
    const mergeId = keep === 'this' ? merge.id : c.id
    mergeM.mutate([keepId, mergeId], {
      onSuccess: () => {
        setMerge(null)
        onOpen(keepId)
      },
    })
  }

  return (
    <div className="space-y-4">
      {back}
      {deleted && (
        <Callout tone="warn" className="flex items-center justify-between gap-2">
          <span>Khách này đã bị xoá.</span>
          <Button size="sm" variant="outline" onClick={() => restore.mutate([id])}>
            <RotateCcw /> Khôi phục
          </Button>
        </Callout>
      )}

      <Section>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <h2 className="truncate text-lg font-semibold">{c.name}</h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {c.phone && (
                <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:underline">
                  <Phone className="size-3.5" /> {c.phone}
                </a>
              )}
              {c.email && (
                <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:underline">
                  <Mail className="size-3.5" /> {c.email}
                </a>
              )}
              {zaloNum && (
                <a href={`https://zalo.me/${zaloNum}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                  <MessageCircle className="size-3.5" /> Zalo
                </a>
              )}
              {d.company && (
                <Link to={crmHref('cong-ty', { id: d.company.id })} className="inline-flex items-center gap-1 text-primary hover:underline">
                  <Building2 className="size-3.5" /> {d.company.name}
                </Link>
              )}
            </div>
          </div>
          <div className="w-40 shrink-0 space-y-1">
            <Label className="text-xs">Vòng đời</Label>
            <LifecycleSelect value={c.lifecycle} onChange={setLifecycle} />
          </div>
        </div>
      </Section>

      <Section
        title="Thông tin"
        actions={
          <>
            {dirty && <span className="self-center text-xs text-amber-600">Có thay đổi chưa lưu</span>}
            <Button size="sm" variant="ghost" disabled={!dirty} onClick={() => setDraft(draftOf(c))}>
              Hoàn tác
            </Button>
            <Button size="sm" disabled={!dirty || upd.isPending} onClick={save}>
              Lưu
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Tên *"><Input value={draft.name} onChange={(e) => set('name', e.target.value)} /></FormField>
          <FormField label="Chức vụ"><Input value={draft.position} onChange={(e) => set('position', e.target.value)} /></FormField>
          <FormField label="Số điện thoại"><Input value={draft.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" /></FormField>
          <FormField label="Email"><Input value={draft.email} onChange={(e) => set('email', e.target.value)} type="email" /></FormField>
          <FormField label="Zalo"><Input value={draft.zalo} onChange={(e) => set('zalo', e.target.value)} placeholder="Trống = dùng SĐT" /></FormField>
          <FormField label="Công ty"><CompanyPicker value={draft.companyId} onChange={(v) => set('companyId', v)} /></FormField>
          <FormField label="Nguồn"><ComboInput value={draft.source} onChange={(v) => set('source', v)} options={settings.sources} /></FormField>
          <FormField label="Người phụ trách"><OwnerPicker value={draft.owner} onChange={(v) => set('owner', v)} placeholder="" /></FormField>
          <FormField label="Ngày sinh (YYYY-MM-DD hoặc năm)"><Input value={draft.birthday} onChange={(e) => set('birthday', e.target.value)} /></FormField>
          <FormField label="Giới tính"><ComboInput value={draft.gender} onChange={(v) => set('gender', v)} options={['Nam', 'Nữ', 'Khác']} /></FormField>
          <FormField label="Website"><Input value={draft.website} onChange={(e) => set('website', e.target.value)} /></FormField>
          <FormField label="Địa chỉ"><Input value={draft.address} onChange={(e) => set('address', e.target.value)} /></FormField>
          <FormField label="Nhãn" wide><TagsInput value={draft.tags} onChange={(v) => set('tags', v)} /></FormField>
          <FormField label="Ghi chú chung" wide><Textarea rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} /></FormField>
        </div>
        <div className="mt-3">
          <CustomFieldsForm entity="contact" value={draft.custom} onChange={(v) => set('custom', v)} />
        </div>
      </Section>

      <Section
        title={`Cơ hội (${d.deals.length})`}
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setQuickDeal(true)}>
              <Plus /> Cơ hội
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link to={crmHref('pipeline')}>Pipeline</Link>
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {quickDeal && <QuickDealForm contactId={c.id} companyId={c.companyId} owner={c.owner} onDone={() => setQuickDeal(false)} />}
          <DealList deals={d.deals} />
        </div>
      </Section>

      <Section
        title={`Hợp đồng (${d.contracts.length})`}
        actions={
          <Button size="sm" variant="ghost" asChild>
            <Link to={crmHref('hop-dong')}>Tab Hợp đồng</Link>
          </Button>
        }
      >
        <ContractList contracts={d.contracts} />
      </Section>

      <Section title="Việc cần làm">
        <TaskList query={{ contactId: id }} />
      </Section>

      <Section title="Dòng thời gian">
        <ActivityTimeline contactId={id} />
      </Section>

      {d.duplicates.length > 0 && (
        <Section title="Có thể trùng" description="Cùng SĐT hoặc email với khách khác.">
          <ul className="divide-y rounded-lg border text-sm">
            {d.duplicates.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                <button type="button" className="min-w-0 text-left hover:underline" onClick={() => onOpen(o.id)}>
                  {o.name} <span className="text-xs text-muted-foreground">{[o.phone, o.email].filter(Boolean).join(' · ')}</span>
                </button>
                <Button size="sm" variant="outline" onClick={() => { setKeep('this'); setMerge(o) }}>
                  Gộp
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!deleted && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            className="text-destructive"
            onClick={async () => {
              if (await confirm.ask({ title: `Xoá khách “${c.name}”?`, description: 'Khách được xoá mềm, có thể khôi phục từ bộ lọc “Đã xoá”.', danger: true, confirmText: 'Xoá' }))
                del.mutate([id], { onSuccess: () => onOpen(null) })
            }}
          >
            <Trash2 /> Xoá khách
          </Button>
        </div>
      )}

      <Dialog open={!!merge} onOpenChange={(o) => !o && setMerge(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gộp hai khách</DialogTitle>
            <DialogDescription>Chọn hồ sơ giữ lại. Hoạt động, cơ hội, hợp đồng, việc của khách còn lại sẽ chuyển sang hồ sơ giữ.</DialogDescription>
          </DialogHeader>
          {merge && (
            <div className="space-y-2 text-sm">
              {([['this', c], ['other', merge]] as const).map(([k, x]) => (
                <label key={k} className="flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 has-[:checked]:border-primary">
                  <input type="radio" name="keep" checked={keep === k} onChange={() => setKeep(k)} className="mt-1" />
                  <span>
                    <span className="font-medium">Giữ {x.name}</span>
                    <span className="block text-xs text-muted-foreground">{[x.phone, x.email, x.companyName].filter(Boolean).join(' · ') || 'Chưa có liên hệ'}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setMerge(null)}>Huỷ</Button>
            <Button disabled={mergeM.isPending} onClick={doMerge}>Xác nhận gộp</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirm.dialog}
    </div>
  )
}
