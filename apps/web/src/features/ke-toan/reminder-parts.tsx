import { useState } from 'react'
import { Copy, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import { type KtReceivableItem } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { keToanI18n } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { useKtLabels } from './labels'
import { useAddReminder, useDiscardReminder, useSendReminder } from './ke-toan-api'
import { Chip } from './parts'
import { vndFull } from './format'

export function ComposeDialog({ item, onClose }: { item: KtReceivableItem | null; onClose: () => void }) {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const add = useAddReminder()
  const [level, setLevel] = useState('1')
  const [text, setText] = useState('')
  const open = !!item
  const fill = (l: string) => {
    setLevel(l)
    if (!item || text) return
    const who = item.contactName || t('rem.defaultRecipient')
    setText(t('rem.template', { who, stage: item.label, contract: item.contractCode, amount: vndFull(item.remainingVnd, locale) }))
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setText(''); setLevel('1'); onClose() } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('rem.composeTitle')}</DialogTitle>
          <DialogDescription>{item ? `${item.contactName || item.companyName} · ${item.contractCode} · ${item.label}` : ''}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="rm-level">{t('rem.levelLabel')}</Label>
            <Select value={level} onValueChange={fill}>
              <SelectTrigger id="rm-level"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">{t('rem.level1')}</SelectItem>
                <SelectItem value="2">{t('rem.level2')}</SelectItem>
                <SelectItem value="3">{t('rem.level3')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rm-text">{t('rem.contentLabel')}</Label>
            <Textarea id="rm-text" rows={6} value={text} onChange={(e) => setText(e.target.value)} onFocus={() => !text && fill(level)} placeholder={t('rem.contentPlaceholder')} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('rem.cancel')}</Button>
          <Button
            disabled={!text.trim() || add.isPending}
            onClick={() => item && add.mutate({ paymentId: item.paymentId, level: Number(level) as 1 | 2 | 3, text }, { onSuccess: () => { setText(''); onClose() } })}
          >
            {t('rem.saveDraft')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DraftDialog({ item, onClose }: { item: KtReceivableItem | null; onClose: () => void }) {
  const t = keToanI18n.useT()
  const labels = useKtLabels()
  const send = useSendReminder()
  const discard = useDiscardReminder()
  const r = item?.reminder
  const copy = async () => {
    if (!r) return
    try {
      await navigator.clipboard.writeText(r.text)
      toast.success(t('rem.copied'))
    } catch {
      toast.error(t('rem.copyError'))
    }
  }
  return (
    <Dialog open={!!item && !!r} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('rem.draftTitle')}</DialogTitle>
          <DialogDescription>{item?.contactName || item?.companyName} · {item?.label}</DialogDescription>
        </DialogHeader>
        {r ? (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Chip className="bg-muted">{labels.reminderStatus[r.status]}</Chip>
              <span className="text-muted-foreground">
                {r.createdBy === 'chu' ? t('rem.metaOwner', { level: r.level }) : t('rem.metaBot', { level: r.level, bot: r.createdBy })}
              </span>
            </div>
            <div className="whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 text-sm">{r.text}</div>
            {item && !item.hasZalo ? (
              <p className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
                {t('rem.noZaloWarning')}
              </p>
            ) : null}
          </div>
        ) : null}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" disabled={!r || r.status === 'bo-qua' || discard.isPending} onClick={() => r && discard.mutate(r.id, { onSuccess: onClose })}>
            <X className="size-4" /> {t('rem.skip')}
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={copy}><Copy className="size-4" /> {t('rem.copy')}</Button>
            {item?.hasZalo ? (
              <Button disabled={!r || r.status !== 'nhap' || send.isPending} onClick={() => r && send.mutate(r.id, { onSuccess: onClose })}>
                <Send className="size-4" /> {t('rem.sendToCare')}
              </Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
