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
import { MODE_LABEL } from './care-api'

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
      else toast.error(e instanceof Error ? e.message : 'Không liên kết được bot.')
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
              <span className="flex items-center gap-2"><Dot b={b} />{b.name}{b.linked ? <Check className="size-3 text-muted-foreground" aria-label="Đã liên kết" /> : null}</span>
            </SelectItem>
          ))}
          {current === GONE ? <SelectItem value={GONE}>Bot không còn trong GenBot</SelectItem> : null}
        </SelectContent>
      </Select>
      {bots.isError ? <p className="mt-1 text-xs text-muted-foreground">{bots.error instanceof Error ? bots.error.message : 'Không lấy được danh sách bot GenBot.'}</p> : null}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tạo khoá mới cho Founder Agentic OS?</AlertDialogTitle>
            <AlertDialogDescription>Bot này đã bật Bot API cho app khác. Tạo khoá mới cho Founder Agentic OS? Khoá cũ sẽ ngừng chạy.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const b = confirm; setConfirm(null); if (b) void link(b, true) }}>Tạo khoá mới</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function ModeSelect({ value, onChange, noneLabel, id }: { value: CareAiMode | null; onChange: (v: CareAiMode | null) => void; noneLabel?: string; id?: string }) {
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : (v as CareAiMode))}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {noneLabel ? <SelectItem value={NONE}>{noneLabel}</SelectItem> : null}
        <SelectItem value="observe">{MODE_LABEL.observe}</SelectItem>
        <SelectItem value="draft">{MODE_LABEL.draft}</SelectItem>
      </SelectContent>
    </Select>
  )
}
