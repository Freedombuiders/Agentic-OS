// Liên kết do người dùng chọn. Số điện thoại chỉ là gợi ý, có thể nhiều người dùng chung.
import { useDeferredValue, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowUpRight, Link2, UserPlus } from 'lucide-react'
import { crmNormPhone, type CareThread, type CrmPancakeContact } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CRM_KEY, crmApi, useCrmMutation, useInvalidateCrm } from '@/features/crm/crm-api'
import { dateTimeVi, dateVi } from '@/features/crm/lib/format'
import { LifecycleBadge } from '@/features/crm/shared/fields'
import { crmHref } from '@/features/crm/routes'
import { crmI18n } from '@/i18n/crm'
import { useLocale } from '@/lib/i18n'

function usePancakeStatus(thread: CareThread, poll = false) {
  return useQuery({
    queryKey: [...CRM_KEY, 'pancake', thread.id, thread.phone],
    queryFn: () => crmApi.pancakeStatus(thread.id),
    staleTime: 0,
    refetchInterval: poll ? 30_000 : false,
  })
}

export function PancakeCrmSummary({ thread }: { thread: CareThread }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const contact = usePancakeStatus(thread).data?.contact
  if (!contact) return null
  const due = contact.nextTaskDue
  return (
    <div className="space-y-1.5 rounded-lg border bg-muted/40 p-3 text-xs">
      <Link className="flex items-center justify-between gap-1 font-medium hover:underline" to={crmHref('customers', { id: contact.id })}>
        <span className="truncate">CRM · {contact.name}</span><ArrowUpRight className="size-3.5 shrink-0" />
      </Link>
      {contact.deletedAt ? <p>{t('contacts.deletedBanner')}</p> : (
        <>
          <LifecycleBadge lifecycle={contact.lifecycle} />
          {contact.owner && <p>{t('field.ownerShort')} · {contact.owner}</p>}
          {due && <p>{t('contacts.col.nextTask')} · {due.length > 10 ? dateTimeVi(due, locale) : dateVi(due, locale)}</p>}
        </>
      )}
    </div>
  )
}

export function PancakeCrm({ thread, pageName }: { thread: CareThread; pageName: string }) {
  const t = crmI18n.useT()
  const [open, setOpen] = useState(false)
  const status = usePancakeStatus(thread, true)
  const contact = status.data?.contact
  if (contact) {
    const title = t('pk.openContact', { name: contact.name })
    return (
      <Button asChild variant="secondary" size="sm" className="h-7 gap-1 px-2 text-xs text-primary">
        <Link to={crmHref('customers', { id: contact.id })} title={title} aria-label={title}>CRM <ArrowUpRight /></Link>
      </Button>
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs" title={t('pk.linkCrm')} aria-label={t('pk.linkCrm')} onClick={() => setOpen(true)}>
        <Link2 className="hidden sm:block" /> CRM
      </Button>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('pk.linkCrm')}</DialogTitle>
          <DialogDescription className="break-words">{[pageName, thread.name, thread.phone].filter(Boolean).join(' · ')}</DialogDescription>
        </DialogHeader>
        {status.isError ? (
          <div className="space-y-2"><p role="alert">{t('pk.error')}</p><Button variant="outline" onClick={() => void status.refetch()}>{t('pk.retry')}</Button></div>
        ) : status.data ? (
          <SelectContact thread={thread} matches={status.data.matches} close={() => setOpen(false)} />
        ) : <p>{t('common.loading')}</p>}
      </DialogContent>
    </Dialog>
  )
}

function SelectContact({ thread, matches, close }: { thread: CareThread; matches: CrmPancakeContact[]; close: () => void }) {
  const t = crmI18n.useT()
  const [create, setCreate] = useState(false)
  const [name, setName] = useState(thread.name)
  const [phone, setPhone] = useState(thread.phone ?? '')
  const [checkedPhone, setCheckedPhone] = useState('')
  const [search, setSearch] = useState('')
  const query = useDeferredValue(search.trim())
  const [selected, setSelected] = useState<number | null>(null)
  const link = useCrmMutation(crmApi.linkPancake, { success: t('pk.linked') })
  const invalidate = useInvalidateCrm()
  const results = useQuery({
    queryKey: [...CRM_KEY, 'contacts', 'pancake', query],
    queryFn: () => crmApi.contacts({ q: query, limit: 12 }),
    enabled: !create && !!query,
  })
  const digits = crmNormPhone(phone)
  const edited = digits !== crmNormPhone(thread.phone ?? '')
  const duplicates = useQuery({
    queryKey: [...CRM_KEY, 'duplicates', digits],
    queryFn: () => crmApi.duplicates({ phone: digits }),
    enabled: create && edited && !!digits,
  })
  const samePhone = create && edited ? (digits ? duplicates.data ?? [] : []) : matches
  const checking = create && edited && !!digits && !duplicates.isSuccess
  const rows = !create && query ? results.data?.items ?? [] : samePhone
  const choice = rows.find((r) => r.id === selected)
  const separate = !!digits && checkedPhone === digits
  const blocked = create ? (!name.trim() || checking || (samePhone.length > 0 && !separate)) : (!choice || query !== search.trim())
  const changeMode = () => {
    setCreate(!create)
    setCheckedPhone('')
    setSelected(null)
    setSearch('')
  }
  const submit = () => {
    if (blocked || link.isPending) return
    link.mutate([thread.id, create ? { create: { name, phone }, allowDuplicate: separate } : { contactId: choice!.id }], {
      onSuccess: close, onError: () => void invalidate(),
    })
  }
  return (
    <div className="space-y-4">
      {create ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">{t('pk.createHint')}</p>
          <Label className="grid gap-1.5">{t('field.nameRequired')}<Input value={name} maxLength={250} onChange={(e) => setName(e.target.value)} /></Label>
          <Label className="grid gap-1.5">{t('field.phone')}<Input value={phone} maxLength={64} inputMode="tel" onChange={(e) => { setPhone(e.target.value); setCheckedPhone('') }} /></Label>
          {checking && <p className="text-xs">{duplicates.isError ? t('pk.error') : t('common.loading')}</p>}
        </div>
      ) : (
        <Label className="grid gap-2">{t('pk.existing')}
          <Input placeholder={t('picker.searchContact')} value={search} onChange={(e) => { setSearch(e.target.value); setSelected(null) }} />
        </Label>
      )}
      {!create && query && !rows.length && (
        <p className="text-xs text-muted-foreground">{results.isError ? t('pk.error') : results.isFetching ? t('picker.searching') : t('contacts.emptyFiltered')}</p>
      )}
      {!!rows.length && (
        <div className="space-y-2">
          {!query && <p className="text-xs font-medium text-warn-foreground">{t('pk.matches')}</p>}
          <div className="max-h-52 divide-y overflow-y-auto rounded-lg border">
            {rows.map((row) => (
              <label key={row.id} className="flex items-center gap-2 p-2.5 has-checked:bg-muted">
                {!create && <input type="radio" name="crm-contact" value={row.id} checked={selected === row.id} onChange={() => setSelected(row.id)} />}
                <span className="min-w-0 break-words">
                  {row.name} <span className="text-xs text-muted-foreground">#{row.id}</span>
                  <span className="block text-xs text-muted-foreground">{[row.companyName, row.phone].filter(Boolean).join(' · ')}</span>
                </span>
              </label>
            ))}
          </div>
          {create && <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={separate} onChange={(e) => setCheckedPhone(e.target.checked ? digits : '')} />{t('pk.separate')}</label>}
        </div>
      )}
      <DialogFooter className="gap-2 sm:justify-between">
        <Button variant="ghost" onClick={changeMode} disabled={link.isPending}>{!create && <UserPlus />}{t(create ? 'pk.existing' : 'pk.new')}</Button>
        <Button disabled={blocked || link.isPending} onClick={submit}>{t(create ? 'pk.create' : 'pk.link')}</Button>
      </DialogFooter>
    </div>
  )
}
