// Hộp thoại cho các thao tác chạm vào số buổi.
// Trừ buổi dùng Dialog (có form), huỷ buổi và thu hồi thẻ BẮT BUỘC qua AlertDialog
// vì cả hai đều đụng tới tiền khách đã trả và không sửa lại được bằng một cú nhấn.
import { useEffect, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { SpaCardDetail, SpaCardUseResult } from '@aios/shared'
import { spaCardI18n } from '@/i18n/spa-card'
import { useExtendCard, useRevokeCard, useSpaStaff, useUseSession, useVoidSession } from './api'

/** Trừ buổi: chọn dịch vụ còn buổi + KTV. KTV là bắt buộc, không cho trừ buổi vô danh. */
export function SpaUseSessionDialog({
  card,
  open,
  onOpenChange,
  onUsed,
}: {
  card: SpaCardDetail
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Trừ buổi xong: màn chi tiết thẻ mở luôn báo cáo tình trạng của buổi vừa check-in. */
  onUsed?: (r: SpaCardUseResult) => void
}) {
  const t = spaCardI18n.useT()
  const staff = useSpaStaff()
  const mutation = useUseSession(card.id)
  // total = 0 là dịch vụ không giới hạn buổi: luôn trừ được.
  const usable = card.items.filter((i) => i.total === 0 || i.used < i.total)
  const [itemId, setItemId] = useState('')
  const [staffId, setStaffId] = useState('')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    setItemId(usable[0]?.id ?? '')
    setNote('')
    setTouched(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, card.id])

  const options = staff.data ?? []
  const canSubmit = !!itemId && !!staffId.trim() && !mutation.isPending

  const submit = () => {
    setTouched(true)
    if (!canSubmit) return
    mutation.mutate(
      { items: [{ card_item_id: itemId, staff_id: staffId.trim(), note: note.trim() || null }] },
      {
        onSuccess: (r) => {
          onOpenChange(false)
          onUsed?.(r)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('use.title')}</DialogTitle>
          <DialogDescription>{t('use.desc')}</DialogDescription>
        </DialogHeader>

        {card.status !== 'active' ? (
          <p className="text-sm" style={{ color: 'var(--spa-warn)' }}>
            {t('use.blocked', { status: t(`status.${card.status}`) })}
          </p>
        ) : usable.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--spa-warn)' }}>{t('use.noItem')}</p>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="spa-use-service">{t('use.service')}</Label>
              <Select value={itemId} onValueChange={setItemId}>
                <SelectTrigger id="spa-use-service" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {usable.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.service_name ?? i.service_id}
                      {i.total === 0 ? ' · ∞' : ` · ${i.total - i.used}/${i.total}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="spa-use-staff">{t('use.staff')}</Label>
              {options.length > 0 ? (
                <Select value={staffId} onValueChange={setStaffId}>
                  <SelectTrigger id="spa-use-staff" className="w-full">
                    <SelectValue placeholder={t('use.staff')} />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                // Lát cắt đội ngũ chưa sẵn sàng: cho nhập tay mã nhân viên để vẫn ghi được người chịu trách nhiệm.
                <Input id="spa-use-staff" value={staffId} onChange={(e) => setStaffId(e.target.value)} placeholder="NV-00001" />
              )}
              {touched && !staffId.trim() && (
                <p className="text-[11px]" style={{ color: 'var(--spa-danger)' }}>{t('use.staffRequired')}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="spa-use-note">{t('use.note')}</Label>
              <Textarea id="spa-use-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('action.cancel')}</Button>
          <Button onClick={submit} disabled={card.status !== 'active' || usable.length === 0 || mutation.isPending}>
            {t('use.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Huỷ một buổi đã trừ. Bắt buộc có lý do — bản ghi không bị xoá, lý do là dấu vết duy nhất. */
export function SpaVoidSessionDialog({
  cardId,
  usageId,
  onOpenChange,
}: {
  cardId: string
  usageId: string | null
  onOpenChange: (v: boolean) => void
}) {
  const t = spaCardI18n.useT()
  const mutation = useVoidSession(cardId)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (usageId) {
      setReason('')
      setTouched(false)
    }
  }, [usageId])

  return (
    <AlertDialog open={!!usageId} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('void.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('void.desc')}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="spa-void-reason">{t('void.reason')}</Label>
          <Textarea id="spa-void-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          {touched && !reason.trim() && (
            <p className="text-[11px]" style={{ color: 'var(--spa-danger)' }}>{t('void.reasonRequired')}</p>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('action.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault()
              setTouched(true)
              if (!reason.trim() || !usageId || mutation.isPending) return
              mutation.mutate({ usageId, reason: reason.trim() }, { onSuccess: () => onOpenChange(false) })
            }}
          >
            {t('action.void')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Thu hồi thẻ: một chiều, buổi còn lại mất hiệu lực. */
export function SpaRevokeCardDialog({
  cardId,
  open,
  onOpenChange,
}: {
  cardId: string
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const t = spaCardI18n.useT()
  const mutation = useRevokeCard(cardId)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (open) {
      setReason('')
      setTouched(false)
    }
  }, [open])

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('revoke.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('revoke.desc')}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="spa-revoke-reason">{t('revoke.reason')}</Label>
          <Textarea id="spa-revoke-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          {touched && !reason.trim() && (
            <p className="text-[11px]" style={{ color: 'var(--spa-danger)' }}>{t('void.reasonRequired')}</p>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('action.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault()
              setTouched(true)
              if (!reason.trim() || mutation.isPending) return
              mutation.mutate({ reason: reason.trim() }, { onSuccess: () => onOpenChange(false) })
            }}
          >
            {t('action.revoke')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Gia hạn thẻ: đặt hạn mới hoặc bỏ hạn. */
export function SpaExtendCardDialog({
  cardId,
  currentExpiry,
  open,
  onOpenChange,
}: {
  cardId: string
  currentExpiry: string | null
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const t = spaCardI18n.useT()
  const mutation = useExtendCard(cardId)
  const [date, setDate] = useState('')

  useEffect(() => {
    if (open) setDate(currentExpiry ? currentExpiry.slice(0, 10) : '')
  }, [open, currentExpiry])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('extend.title')}</DialogTitle>
          <DialogDescription>{t('extend.desc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="spa-extend-date">{t('extend.newDate')}</Label>
          <Input id="spa-extend-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('action.cancel')}</Button>
          <Button
            variant="outline"
            onClick={() => mutation.mutate({ expires_at: null }, { onSuccess: () => onOpenChange(false) })}
            disabled={mutation.isPending}
          >
            {t('extend.clear')}
          </Button>
          <Button
            onClick={() =>
              mutation.mutate(
                { expires_at: date ? new Date(`${date}T23:59:59`).toISOString() : null },
                { onSuccess: () => onOpenChange(false) },
              )
            }
            disabled={mutation.isPending}
          >
            {t('action.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
