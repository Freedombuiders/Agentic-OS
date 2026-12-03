// Chi tiết công ty: form sửa, người liên hệ, cơ hội, hợp đồng, việc, dòng thời gian.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { CrmCompany, CrmCompanyInput } from '@aios/shared'
import { crmI18n } from '@/i18n/crm'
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
  const t = crmI18n.useT()
  const q = useCompany(id)
  const confirm = useConfirm()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [addContact, setAddContact] = useState(false)
  const [quickDeal, setQuickDeal] = useState(false)
  const upd = useCrmMutation(crmApi.updateCompany)
  const del = useCrmMutation(crmApi.deleteCompany, { success: t('companies.deletedToast') })
  const restore = useCrmMutation(crmApi.restoreCompany, { success: t('common.restored') })
  const d = q.data
  const version = d?.company.updatedAt
  useEffect(() => {
    if (d) setDraft(draftOf(d.company))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.company.id, version])

  const back = (
    <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => onOpen(null)}>
      <ArrowLeft /> {t('common.list')}
    </Button>
  )
  if (q.isLoading) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
  if (q.isError || !d || !draft) return <div className="space-y-2">{back}<Callout tone="danger">{t('companies.loadOneError')}{q.error instanceof Error ? `: ${q.error.message}` : '.'}</Callout></div>

  const c = d.company
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(c))
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v })
  const save = () => {
    if (!draft.name.trim()) return toast.error(t('companies.nameRequiredToast'))
    upd.mutate([id, draft as CrmCompanyInput], { onSuccess: () => toast.success(t('common.saved')) })
  }

  return (
    <div className="space-y-4">
      {back}
      {c.deletedAt && (
        <Callout tone="warn" className="flex items-center justify-between gap-2">
          <span>{t('companies.deletedBanner')}</span>
          <Button size="sm" variant="outline" onClick={() => restore.mutate([id])}>
            <RotateCcw /> {t('common.restore')}
          </Button>
        </Callout>
      )}
      <h2 className="text-lg font-semibold">{c.name}</h2>

      <Section
        title={t('common.details')}
        actions={
          <>
            {dirty && <span className="self-center text-xs text-amber-600">{t('common.unsavedChanges')}</span>}
            <Button size="sm" variant="ghost" disabled={!dirty} onClick={() => setDraft(draftOf(c))}>
              {t('common.undo')}
            </Button>
            <Button size="sm" disabled={!dirty || upd.isPending} onClick={save}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label={t('field.companyNameRequired')} wide><Input value={draft.name} onChange={(e) => set('name', e.target.value)} /></FormField>
          <FormField label={t('field.taxId')}><Input value={draft.taxCode} onChange={(e) => set('taxCode', e.target.value)} /></FormField>
          <FormField label={t('field.industry')}><Input value={draft.industry} onChange={(e) => set('industry', e.target.value)} /></FormField>
          <FormField label={t('field.size')}><Input value={draft.size} onChange={(e) => set('size', e.target.value)} /></FormField>
          <FormField label={t('field.owner')}><OwnerPicker value={draft.owner} onChange={(v) => set('owner', v)} placeholder="" /></FormField>
          <FormField label={t('field.phone')}><Input value={draft.phone} onChange={(e) => set('phone', e.target.value)} /></FormField>
          <FormField label={t('field.email')}><Input value={draft.email} onChange={(e) => set('email', e.target.value)} /></FormField>
          <FormField label={t('field.website')}><Input value={draft.website} onChange={(e) => set('website', e.target.value)} /></FormField>
          <FormField label={t('field.address')}><Input value={draft.address} onChange={(e) => set('address', e.target.value)} /></FormField>
          <FormField label={t('field.tags')} wide><TagsInput value={draft.tags} onChange={(v) => set('tags', v)} /></FormField>
          <FormField label={t('field.notes')} wide><Textarea rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} /></FormField>
        </div>
        <div className="mt-3">
          <CustomFieldsForm entity="company" value={draft.custom} onChange={(v) => set('custom', v)} />
        </div>
      </Section>

      <Section
        title={t('companies.peopleSection', { count: d.contacts.length })}
        actions={
          <Button size="sm" variant="outline" onClick={() => setAddContact(true)}>
            <Plus /> {t('contacts.add')}
          </Button>
        }
      >
        {!d.contacts.length ? (
          <p className="text-sm text-muted-foreground">{t('companies.noPeople')}</p>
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
        title={t('contacts.dealsSection', { count: d.deals.length })}
        actions={
          <Button size="sm" variant="outline" onClick={() => setQuickDeal(true)}>
            <Plus /> {t('field.deal')}
          </Button>
        }
      >
        <div className="space-y-2">
          {quickDeal && <QuickDealForm companyId={c.id} owner={c.owner} onDone={() => setQuickDeal(false)} />}
          <DealList deals={d.deals} />
        </div>
      </Section>

      <Section title={t('contacts.contractsSection', { count: d.contracts.length })}>
        <ContractList contracts={d.contracts} />
      </Section>

      <Section title={t('common.todos')}>
        <TaskList query={{ companyId: id }} showContact />
      </Section>

      <Section title={t('common.timeline')}>
        <ActivityTimeline companyId={id} />
      </Section>

      {!c.deletedAt && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            className="text-destructive"
            onClick={async () => {
              if (await confirm.ask({ title: t('companies.deleteTitle', { name: c.name }), description: t('companies.deleteDesc'), danger: true, confirmText: t('common.delete') })) del.mutate([id], { onSuccess: () => onOpen(null) })
            }}
          >
            <Trash2 /> {t('companies.deleteBtn')}
          </Button>
        </div>
      )}
      <ContactCreateDialog open={addContact} onOpenChange={setAddContact} companyId={id} />
      {confirm.dialog}
    </div>
  )
}
