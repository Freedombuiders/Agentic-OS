import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { careI18n } from '@/i18n/care'
import { useCareMutations, useThreadDetail } from './care-api'
import { ZaloAvatar } from './zalo-avatar'
import { PancakeCrmSummary } from './pancake-crm'

export function CustomerProfile({ conversationId }: { conversationId: number | null }) {
  const tr = careI18n.useT()
  const detail = useThreadDetail(conversationId)
  const { patchThread } = useCareMutations()
  const t = detail.data?.thread
  const [note, setNote] = useState('')
  useEffect(() => { if (t) setNote(t.note) }, [t?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null
  const patch = (p: Parameters<typeof patchThread.mutate>[0]['patch']) => patchThread.mutate({ id: t.id, patch: p })
  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <div className="-mx-4 -mt-4 border-b py-3 text-center text-sm font-semibold">{tr('profile.title')}</div>
      <div className="flex flex-col items-center gap-2 pt-1 text-center">
        <ZaloAvatar src={t.avatar} name={t.name} isGroup={t.kind === 'group'} collage={t.memberAvatars} memberCount={t.memberCount} size={72} />
        <div className="min-w-0 max-w-full">
          <div className="truncate text-base font-semibold">{t.name}</div>
          <div className="text-sm text-muted-foreground">{t.kind === 'group' ? (t.memberCount ? tr('profile.groupMembers', { count: t.memberCount }) : tr('chat.zaloGroup')) : t.phone ?? tr('profile.noPhone')}</div>
        </div>
      </div>
      {t.kind === 'dm' && t.accountId.startsWith('pk:') && <PancakeCrmSummary thread={t} />}
      <Separator />
      <div className="space-y-2 text-sm">
        <div className="font-medium">{tr('profile.status')}</div>
        {t.needsHuman ? (
          <div className="flex items-center justify-between gap-2 rounded border border-warn-border bg-warn p-2">
            <Badge variant="destructive">{tr('list.needsYou')}</Badge>
            <Button size="sm" variant="outline" onClick={() => patch({ needsHuman: false })}>{tr('profile.handBackToBot')}</Button>
          </div>
        ) : null}
        {t.kind === 'dm' ? (
          <label className="flex items-center justify-between gap-2">
            {tr('profile.optedOut')}
            <Switch checked={t.optedOut} onCheckedChange={(v) => patch({ optedOut: v })} aria-label={tr('profile.optedOut')} />
          </label>
        ) : null}
      </div>
      <Separator />
      <div className="space-y-2 text-sm">
        <div className="font-medium">{tr('profile.notes')}</div>
        <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== t.note && patch({ note })} placeholder={tr('profile.notesPlaceholder')} />
      </div>
      <Button size="sm" variant="outline" className="w-full" onClick={() => patch({ status: t.status === 'done' ? 'reply' : 'done' })}>
        {t.status === 'done' ? tr('chat.reopen') : tr('chat.markDone')}
      </Button>
    </div>
  )
}
