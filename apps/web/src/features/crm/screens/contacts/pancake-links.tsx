import { useDeferredValue, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Link2, MessageCircle, Unlink } from 'lucide-react'
import type { CrmContact, CrmContactLink, CrmPancakeConversation } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { crmI18n } from '@/i18n/crm'
import { useLocale } from '@/lib/i18n'
import { CRM_KEY, crmApi, useCrmMutation, useInvalidateCrm } from '../../crm-api'
import { dateTimeVi } from '../../lib/format'
import { Section, useConfirm } from '../../ui/common'

function Conversation({ item }: { item: CrmPancakeConversation }) {
  const t = crmI18n.useT()
  const locale = useLocale()
  const meta = item.meta
  return (
    <div className="min-w-0 space-y-1 break-words text-xs text-muted-foreground">
      <div className="font-medium text-foreground">{item.pageName} · <span className="capitalize">{item.platform.replaceAll('_', ' ')}</span></div>
      <div className="text-sm text-foreground">{[item.name, item.phone].filter(Boolean).join(' · ') || `#${item.careId}`}</div>
      {item.lastMessageAt && <p>{t('pk.last', { time: dateTimeVi(item.lastMessageAt, locale) })}</p>}
      {!!meta?.assignees.length && <p>{t('pk.assigned', { names: meta.assignees.map((a) => a.name).join(', ') })}</p>}
      {!!meta?.adIds.length && <p>{t('pk.ads', { ids: meta.adIds.join(', ') })}</p>}
      {meta?.postId && <p>{t('pk.post', { id: meta.postId })}</p>}
      {!!item.tags.length && <div className="flex flex-wrap gap-1 pt-1">{item.tags.map((tag) => <Badge variant="secondary" key={tag.id}>{tag.name}</Badge>)}</div>}
    </div>
  )
}

function PickConversation({ contact, close }: { contact: CrmContact; close: () => void }) {
  const t = crmI18n.useT()
  const [search, setSearch] = useState(contact.phone || contact.name)
  const query = useDeferredValue(search.trim())
  const [selected, setSelected] = useState<number | null>(null)
  const list = useQuery({ queryKey: [...CRM_KEY, 'pancakeSearch', query], queryFn: () => crmApi.searchPancake(query) })
  const link = useCrmMutation(crmApi.linkPancake, { success: t('pk.linked') })
  const invalidate = useInvalidateCrm()
  const choice = list.data?.find((item) => item.careId === selected)
  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{t('pk.chooseThread', { name: contact.name })}</DialogTitle>
        <DialogDescription>{t('pk.searchHint')}</DialogDescription>
      </DialogHeader>
      <Input type="search" aria-label={t('pk.search')} placeholder={t('pk.search')} value={search} onChange={(e) => { setSelected(null); setSearch(e.target.value) }} />
      {list.isError ? <p role="alert">{t('pk.error')}</p> : list.isLoading ? <p>{t('common.loading')}</p> : !list.data?.length ? (
        <p className="text-sm text-muted-foreground">{t('pk.empty')}</p>
      ) : (
        <div className="max-h-[45dvh] divide-y overflow-y-auto rounded-lg border">
          {list.data.map((item) => (
            <label key={item.careId} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-muted has-checked:bg-muted">
              <input type="radio" name="pancake-conversation" checked={selected === item.careId} onChange={() => setSelected(item.careId)} />
              <Conversation item={item} />
            </label>
          ))}
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={close}>{t('common.cancel')}</Button>
        <Button disabled={!choice || query !== search.trim() || link.isPending} onClick={() => {
          if (choice) link.mutate([choice.careId, { contactId: contact.id }], { onSuccess: close, onError: () => void invalidate() })
        }}>{t('pk.link')}</Button>
      </DialogFooter>
    </DialogContent>
  )
}

export function PancakeLinks({ contact, links, onUsePhone }: {
  contact: CrmContact
  links: CrmContactLink[]
  onUsePhone?: (phone: string) => void
}) {
  const t = crmI18n.useT()
  const [open, setOpen] = useState(false)
  const confirm = useConfirm()
  const remove = useCrmMutation(crmApi.removeLink, { success: t('pk.unlinked') })
  const items = links.filter((l) => l.channel === 'pancake')
  const add = !contact.deletedAt && (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Link2 />{t('pk.add')}</Button>
      {open && <PickConversation contact={contact} close={() => setOpen(false)} />}
    </Dialog>
  )
  if (!items.length) return add
  return (
    <Section title={t('pk.title')} actions={add}>
      <div className="divide-y">
        {items.map(({ accountId, peerId, channel, pancake }) => (
          <div className="flex flex-wrap items-start justify-between gap-2 py-2" key={JSON.stringify([accountId, peerId])}>
            {pancake ? <Conversation item={pancake} /> : <p className="text-xs text-muted-foreground">{t('pk.missing')} ({accountId})</p>}
            <div className="flex flex-wrap items-center gap-1">
              {pancake?.phone && onUsePhone && <Button size="sm" variant="outline" onClick={() => onUsePhone(pancake.phone!)}>{t('pk.usePhone')}</Button>}
              {pancake && <Button size="sm" variant="outline" asChild><Link to={`/care?c=${pancake.careId}`}><MessageCircle />{t('pk.openChat')}</Link></Button>}
              <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={async () => {
                if (await confirm.ask({ title: t('pk.unlinkTitle', { name: contact.name }), description: t('pk.unlinkDesc'), confirmText: t('pk.unlink') })) {
                  remove.mutate([contact.id, { channel, accountId, peerId }])
                }
              }}><Unlink />{t('pk.unlink')}</Button>
            </div>
          </div>
        ))}
      </div>
      {confirm.dialog}
    </Section>
  )
}
