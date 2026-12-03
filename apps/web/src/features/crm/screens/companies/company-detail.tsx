// Chi tiết công ty: form sửa, người liên hệ, cơ hội, hợp đồng, việc, dòng thời gian.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { CrmCompany, CrmCompanyInput } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { crmApi, useCompany, useCrmMutation } from '../../crm-api'
import { crmHref } from '../../routes'
import { ActivityTimeline, ContactCreateDialog, ContractList, CustomFieldsForm, DealList, FormField, LifecycleBadge, OwnerPicker, QuickDealForm, TagsInput, TaskList } from '../../shared'
import { Callout, Section, useConfirm } from '../../ui/common'

type Draft = Pick<CrmCompany, 'name' | 'taxCode' | 'industry' | 'size' | 'website' | 'phone' | 'email' | 'address' | 'owner' | 'tags' | 'notes' | 'custom'>
const draftOf = (c: CrmCompany): Draft => ({ name: c.name, taxCode: c.taxCode, industry: c.industry, size: c.size, website: c.website, phone: c.phone, email: c.email, address: c.address, owner: c.owner, tags: c.tags, notes: c.notes, custom: c.custom })

export function CompanyDetail({ id, onOpen }: { id: number; onOpen: (id: number | null) => void }) {
  const q = useCompany(id)
  const confirm = useConfirm()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [addContact, setAddContact] = useState(false)
  const [quickDeal, setQuickDeal] = useState(false)
  const upd = useCrmMutation(crmApi.updateCompany)
  const del = useCrmMutation(crmApi.deleteCompany, { success: 'Đã xoá công ty (có thể khôi phục).' })
  const restore = useCrmMutation(crmApi.restoreCompany, { success: 'Đã khôi phục.' })
  const d = q.data
  const version = d?.company.updatedAt
  useEffect(() => {
    if (d) setDraft(draftOf(d.company))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.company.id, version])

  const back = (
    <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => onOpen(null)}>
      <ArrowLeft /> Danh sách
    </Button>
  )
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Đang tải…</p>
  if (q.isError || !d || !draft) return <div className="space-y-2">{back}<Callout tone="danger">Không tải được công ty{q.error instanceof Error ? `: ${q.error.message}` : '.'}</Callout></div>

  const c = d.company
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(c))
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v })
  const save = () => {
    if (!draft.name.trim()) return toast.error('Tên công ty không được để trống.')
    upd.mutate([id, draft as CrmCompanyInput], { onSuccess: () => toast.success('Đã lưu.') })
  }

  return (
    <div className="space-y-4">
      {back}
      {c.deletedAt && (
        <Callout tone="warn" className="flex items-center justify-between gap-2">
          <span>Công ty này đã bị xoá.</span>
          <Button size="sm" variant="outline" onClick={() => restore.mutate([id])}>
            <RotateCcw /> Khôi phục
          </Button>
        </Callout>
      )}
      <h2 className="text-lg font-semibold">{c.name}</h2>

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
          <FormField label="Tên công ty *" wide><Input value={draft.name} onChange={(e) => set('name', e.target.value)} /></FormField>
          <FormField label="Mã số thuế"><Input value={draft.taxCode} onChange={(e) => set('taxCode', e.target.value)} /></FormField>
          <FormField label="Ngành"><Input value={draft.industry} onChange={(e) => set('industry', e.target.value)} /></FormField>
          <FormField label="Quy mô"><Input value={draft.size} onChange={(e) => set('size', e.target.value)} /></FormField>
          <FormField label="Người phụ trách"><OwnerPicker value={draft.owner} onChange={(v) => set('owner', v)} placeholder="" /></FormField>
          <FormField label="Điện thoại"><Input value={draft.phone} onChange={(e) => set('phone', e.target.value)} /></FormField>
          <FormField label="Email"><Input value={draft.email} onChange={(e) => set('email', e.target.value)} /></FormField>
          <FormField label="Website"><Input value={draft.website} onChange={(e) => set('website', e.target.value)} /></FormField>
          <FormField label="Địa chỉ"><Input value={draft.address} onChange={(e) => set('address', e.target.value)} /></FormField>
          <FormField label="Nhãn" wide><TagsInput value={draft.tags} onChange={(v) => set('tags', v)} /></FormField>
          <FormField label="Ghi chú" wide><Textarea rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} /></FormField>
        </div>
        <div className="mt-3">
          <CustomFieldsForm entity="company" value={draft.custom} onChange={(v) => set('custom', v)} />
        </div>
      </Section>

      <Section
        title={`Người liên hệ (${d.contacts.length})`}
        actions={
          <Button size="sm" variant="outline" onClick={() => setAddContact(true)}>
            <Plus /> Thêm khách
          </Button>
        }
      >
        {!d.contacts.length ? (
          <p className="text-sm text-muted-foreground">Chưa có người liên hệ.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {d.contacts.map((p) => (
              <li key={p.id}>
                <Link to={crmHref('khach-hang', { id: p.id })} className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-muted/50">
                  <span className="min-w-0">
                    <span className="block truncate">{p.name}</span>
                    <span className="text-[11px] text-muted-foreground">{[p.position, p.phone, p.email].filter(Boolean).join(' · ')}</span>
                  </span>
                  <LifecycleBadge lifecycle={p.lifecycle} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title={`Cơ hội (${d.deals.length})`}
        actions={
          <Button size="sm" variant="outline" onClick={() => setQuickDeal(true)}>
            <Plus /> Cơ hội
          </Button>
        }
      >
        <div className="space-y-2">
          {quickDeal && <QuickDealForm companyId={c.id} owner={c.owner} onDone={() => setQuickDeal(false)} />}
          <DealList deals={d.deals} />
        </div>
      </Section>

      <Section title={`Hợp đồng (${d.contracts.length})`}>
        <ContractList contracts={d.contracts} />
      </Section>

      <Section title="Việc cần làm">
        <TaskList query={{ companyId: id }} showContact />
      </Section>

      <Section title="Dòng thời gian">
        <ActivityTimeline companyId={id} />
      </Section>

      {!c.deletedAt && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            className="text-destructive"
            onClick={async () => {
              if (await confirm.ask({ title: `Xoá công ty “${c.name}”?`, description: 'Xoá mềm, có thể khôi phục. Khách thuộc công ty vẫn giữ.', danger: true, confirmText: 'Xoá' })) del.mutate([id], { onSuccess: () => onOpen(null) })
            }}
          >
            <Trash2 /> Xoá công ty
          </Button>
        </div>
      )}
      <ContactCreateDialog open={addContact} onOpenChange={setAddContact} companyId={id} />
      {confirm.dialog}
    </div>
  )
}
