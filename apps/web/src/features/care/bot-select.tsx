import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check } from 'lucide-react'
import { linkGenbotBot, useGenbotBots, type GenbotBot } from '@/features/genbot/bots-api'
import { ApiError } from '@/lib/api'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import type { CareAiMode } from '@aios/shared'
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { modeLabel } from './care-api'

const NONE = '__none__'
const GONE = '__gone__'
const hint = (b: GenbotBot) => /zalo|cskh/i.test(b.name)

function Dot({ b }: { b: GenbotBot }) {
  return b.avatarUrl
    ? <img src={b.avatarUrl} alt="" className="size-4 rounded-full object-cover" />
    : <span className="size-4 rounded-full border" style={{ background: b.color ?? undefined }} />
}

/** Chọn bot GenBot; value = id hàng bảng bots (hoặc null = mặc định, nhãn do nơi gọi đặt). Bot chưa liên kết được liên kết khi chọn. */
export function BotSelect({ value, onChange, noneLabel, id }: { value: string | null; onChange: (v: string | null) => void; noneLabel: string; id?: string }) {
  const t = careI18n.useT()
  const bots = useGenbotBots()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<GenbotBot | null>(null)
  const list = [...(bots.data ?? [])].sort((a, b) => Number(hint(b)) - Number(hint(a)))
  const current = value == null ? NONE : (list.find((b) => b.linkedId === value)?.id ?? GONE)

  async function link(b: GenbotBot, replaceKey = false) {
    setBusy(true)
    try {
      const r = await linkGenbotBot(b.id, replaceKey)
      await qc.invalidateQueries({ queryKey: ['genbot', 'bots'] })
      onChange(r.id)
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setConfirm(b)
      else toast.error(e instanceof Error ? e.message : t('botSelect.linkError'))
    } finally {
      setBusy(false)
    }
  }

  function pick(v: string) {
    if (v === NONE) return onChange(null)
    const b = list.find((x) => x.id === v)
    if (!b) return
    if (b.linkedId) onChange(b.linkedId)
    else void link(b)
  }

  return (
    <>
      <Select value={current} onValueChange={pick} disabled={busy}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{noneLabel}</SelectItem>
          {list.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              <span className="flex items-center gap-2"><Dot b={b} />{b.name}{b.linked ? <Check className="size-3 text-muted-foreground" aria-label={t('botSelect.linked')} /> : null}</span>
            </SelectItem>
          ))}
          {current === GONE ? <SelectItem value={GONE}>{t('botSelect.gone')}</SelectItem> : null}
        </SelectContent>
      </Select>
      {bots.isError ? <p className="mt-1 text-xs text-muted-foreground">{bots.error instanceof Error ? bots.error.message : t('botSelect.loadError')}</p> : null}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('botSelect.newKeyTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('botSelect.newKeyDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const b = confirm; setConfirm(null); if (b) void link(b, true) }}>{t('botSelect.newKeyAction')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function ModeSelect({ value, onChange, noneLabel, id }: { value: CareAiMode | null; onChange: (v: CareAiMode | null) => void; noneLabel?: string; id?: string }) {
  const locale = useLocale()
  const t = careI18n.useT()
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : (v as CareAiMode))}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {noneLabel ? <SelectItem value={NONE}>{noneLabel}</SelectItem> : null}
        <SelectItem value="on">{t('botSelect.modePrefix', { mode: modeLabel('on', locale) })}</SelectItem>
        <SelectItem value="draft">{t('botSelect.modePrefix', { mode: modeLabel('draft', locale) })}</SelectItem>
        <SelectItem value="off">{t('botSelect.modePrefix', { mode: modeLabel('off', locale) })}</SelectItem>
      </SelectContent>
    </Select>
  )
}
