import { useState } from 'react'
import { KeyRound, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { authI18n } from '@/i18n/auth'
import { api } from '@/lib/api'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type PcRole = 'admin' | 'member'
interface Passcode { id: number; name: string; role: PcRole; enabled: boolean; createdAt: number; lastUsedAt: number | null; sessions: number }
interface PcList { available: boolean; reason: string | null; items: Passcode[] }

const CARD = 'rounded-[14px] border bg-card shadow-xs'
const KEY = ['passcodes'] as const

/** 6 chữ số ngẫu nhiên bằng crypto (loại bỏ lệch modulo). */
function genCode(): string {
  const buf = new Uint32Array(1)
  const limit = 4294967296 - (4294967296 % 1000000)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return String(buf[0] % 1000000).padStart(6, '0')
}

const lenOk = (c: string) => c.trim().length >= 6 && c.trim().length <= 64

export function PasscodesSection() {
  const t = authI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: KEY, queryFn: () => api<PcList>('/passcodes') })
  const available = q.data?.available ?? false
  const items = q.data?.items ?? []

  const [name, setName] = useState('')
  const [role, setRole] = useState<PcRole>('member')
  const [code, setCode] = useState('')
  const [formErr, setFormErr] = useState<string | null>(null)
  const [changing, setChanging] = useState<Passcode | null>(null)
  const [newCode, setNewCode] = useState('')
  const [changeErr, setChangeErr] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Passcode | null>(null)

  const refresh = () => qc.invalidateQueries({ queryKey: KEY })
  const fmtTime = (ms: number | null) => (ms ? new Date(ms).toLocaleString(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short' }) : t('pc.never'))

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('pc.copied'))
    } catch {
      /* không có quyền clipboard thì thôi */
    }
  }

  const create = useMutation({
    mutationFn: (body: { name: string; role: PcRole; code: string }) => api<{ item: Passcode }>('/passcodes', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (_d, v) => {
      toast.success(t('pc.created', { name: v.name, code: v.code }), {
        duration: 30_000,
        action: { label: t('pc.copy'), onClick: () => void copy(v.code) },
      })
      setName('')
      setCode('')
      setRole('member')
      void refresh()
    },
    onError: (e: Error) => setFormErr(e.message),
  })

  const patch = useMutation({
    mutationFn: (v: { id: number; body: Partial<{ name: string; role: PcRole; enabled: boolean; code: string }> }) => api<{ item: Passcode }>(`/passcodes/${v.id}`, { method: 'PATCH', body: JSON.stringify(v.body) }),
    onSuccess: () => void refresh(),
  })

  const remove = useMutation({
    mutationFn: (id: number) => api<{ ok: true }>(`/passcodes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(t('pc.deleted'))
      setDeleting(null)
      void refresh()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function submitAdd(e: React.FormEvent) {
    e.preventDefault()
    setFormErr(null)
    if (!name.trim()) return setFormErr(t('pc.err.name'))
    if (!lenOk(code)) return setFormErr(t('pc.err.length'))
    create.mutate({ name: name.trim(), role, code: code.trim() })
  }

  function submitChange(e: React.FormEvent) {
    e.preventDefault()
    if (!changing) return
    if (!lenOk(newCode)) return setChangeErr(t('pc.err.length'))
    const shown = newCode.trim()
    patch.mutate(
      { id: changing.id, body: { code: shown } },
      {
        onSuccess: () => {
          toast.success(t('pc.created', { name: changing.name, code: shown }), { duration: 30_000, action: { label: t('pc.copy'), onClick: () => void copy(shown) } })
          setChanging(null)
        },
        onError: (er) => setChangeErr(er.message),
      },
    )
  }

  const toggle = (p: Passcode, patchBody: Parameters<typeof patch.mutate>[0]['body']) => patch.mutate({ id: p.id, body: patchBody }, { onError: (er) => toast.error(er.message) })

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{t('pc.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('pc.desc')}</p>
      </div>

      {q.isError ? <p className="text-sm text-destructive">{t('pc.loadError', { msg: (q.error as Error).message })}</p> : null}
      {q.data && !available ? (
        <p role="status" className="rounded-lg border bg-card px-4 py-2.5 text-sm">{q.data.reason ?? t('pc.unavailable')}</p>
      ) : null}

      <div className={cn(CARD, 'overflow-x-auto')}>
        {!q.isLoading && !items.length ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
            <KeyRound className="size-7" aria-hidden />
            {t('pc.empty')}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">{t('pc.col.name')}</th>
                <th className="px-2 py-2.5 font-medium">{t('pc.col.role')}</th>
                <th className="px-2 py-2.5 font-medium">{t('pc.col.enabled')}</th>
                <th className="px-2 py-2.5 font-medium">{t('pc.col.lastUsed')}</th>
                <th className="px-2 py-2.5 font-medium">{t('pc.col.sessions')}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="px-4 py-2.5 font-medium">{p.name}</td>
                  <td className="px-2 py-2.5"><Badge variant={p.role === 'admin' ? 'default' : 'secondary'}>{t(`auth.role.${p.role}`)}</Badge></td>
                  <td className="px-2 py-2.5"><Switch checked={p.enabled} aria-label={`${t('pc.col.enabled')}: ${p.name}`} disabled={patch.isPending} onCheckedChange={(v) => toggle(p, { enabled: v })} /></td>
                  <td className="px-2 py-2.5 text-muted-foreground">{fmtTime(p.lastUsedAt)}</td>
                  <td className="px-2 py-2.5 tabular-nums">{p.sessions}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => { setChanging(p); setNewCode(''); setChangeErr(null) }}>{t('pc.change')}</Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`${t('pc.delete')}: ${p.name}`} onClick={() => setDeleting(p)}><Trash2 aria-hidden /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <form onSubmit={submitAdd} className={cn(CARD, 'space-y-3 p-5')}>
        <p className="font-semibold">{t('pc.add.title')}</p>
        <div className="grid gap-3 md:grid-cols-[1fr_160px_1fr]">
          <div className="space-y-1.5">
            <Label htmlFor="pc-name">{t('pc.add.name')}</Label>
            <Input id="pc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('pc.add.namePh')} disabled={!available} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-role">{t('pc.add.role')}</Label>
            <Select value={role} onValueChange={(v) => setRole(v as PcRole)} disabled={!available}>
              <SelectTrigger id="pc-role" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="member">{t('auth.role.member')}</SelectItem>
                <SelectItem value="admin">{t('auth.role.admin')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pc-code">{t('pc.add.code')}</Label>
            <div className="flex gap-2">
              <Input id="pc-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" disabled={!available} />
              <Button type="button" variant="outline" disabled={!available} onClick={() => setCode(genCode())}>{t('pc.add.generate')}</Button>
            </div>
          </div>
        </div>
        {role === 'admin' ? <p className="text-sm text-amber-600 dark:text-amber-400">{t('pc.add.adminWarn')}</p> : null}
        {formErr ? <p role="alert" className="text-sm text-destructive">{formErr}</p> : null}
        <Button type="submit" disabled={!available || create.isPending}>{t('pc.add.submit')}</Button>
        <p className="text-xs text-muted-foreground">{t('pc.note')}</p>
      </form>

      <Dialog open={!!changing} onOpenChange={(o) => !o && setChanging(null)}>
        <DialogContent>
          <form onSubmit={submitChange} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('pc.changeTitle', { name: changing?.name ?? '' })}</DialogTitle>
              <DialogDescription>{t('pc.changeDesc')}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="pc-new">{t('pc.add.code')}</Label>
              <div className="flex gap-2">
                <Input id="pc-new" autoFocus autoComplete="off" value={newCode} onChange={(e) => setNewCode(e.target.value)} />
                <Button type="button" variant="outline" onClick={() => setNewCode(genCode())}>{t('pc.add.generate')}</Button>
              </div>
              {changing?.role === 'admin' ? <p className="text-sm text-amber-600 dark:text-amber-400">{t('pc.add.adminWarn')}</p> : null}
              {changeErr ? <p role="alert" className="text-sm text-destructive">{changeErr}</p> : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChanging(null)}>{t('pc.cancel')}</Button>
              <Button type="submit" disabled={patch.isPending}>{t('pc.save')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('pc.delTitle', { name: deleting?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('pc.delDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('pc.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && remove.mutate(deleting.id)}>{t('pc.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
