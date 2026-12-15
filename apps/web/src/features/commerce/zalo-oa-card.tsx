// [BW] Thẻ Zalo OA ở tab Kênh bán: nối OA của Bluewind vào hộp thư Chăm sóc (tin khách → hộp thư, bot/nhân viên trả lời qua OA).
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, BookOpen, CircleAlert, KeyRound, Link2Off, Loader2, MessageCircle, RefreshCw, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { useRole } from '@/lib/auth'
import { useTx } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errText } from './commerce-api'
import { timeAgo } from './ui'

interface OaStatus {
  configured: boolean
  connected: boolean
  appId: string
  oaId: string
  oaName: string
  avatar: string | null
  accountId: string | null
  saved: string[]
  tokenExpiresAt: string | null
  pollEnabled: boolean
  lastPollAt: string | null
  lastError: string | null
  webhookPath: string
  conversations: number
  needReply: number
}

const KEY = ['zalo-oa'] as const
const json = (method: string, body?: unknown): RequestInit => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const oaApi = {
  status: () => api<OaStatus>('/zalo-oa/status'),
  save: (b: Record<string, unknown>) => api<OaStatus>('/zalo-oa/config', json('PUT', b)),
  remove: () => api<OaStatus>('/zalo-oa/config', json('DELETE')),
  test: () => api<OaStatus>('/zalo-oa/test', json('POST')),
  poll: () => api<{ fetched: number; status: OaStatus }>('/zalo-oa/poll', json('POST')),
}

function useOaMutation<A, R>(fn: (a: A) => Promise<R>, onDone?: (r: R) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: KEY })
      onDone?.(r)
    },
    onError: (e) => toast.error(errText(e)),
  })
}

const FIELDS = [
  { key: 'appId', label: 'App ID', secret: false, hint: { en: 'Zalo for Developers › your app', vi: 'Zalo for Developers › ứng dụng của bạn' } },
  { key: 'secretKey', label: 'Secret key', secret: true, hint: { en: 'App secret, used to refresh the OA token', vi: 'Khoá bí mật của ứng dụng, dùng để gia hạn token OA' } },
  { key: 'accessToken', label: 'OA access token', secret: true, hint: { en: 'From the API Explorer, type "OA Access Token"', vi: 'Lấy ở API Explorer, chọn loại "OA Access Token"' } },
  { key: 'refreshToken', label: 'OA refresh token', secret: true, hint: { en: 'Lets AIOS renew the token by itself (valid 3 months)', vi: 'Để AIOS tự gia hạn token (dùng được 3 tháng)' } },
  { key: 'oaSecretKey', label: 'OA secret key (webhook)', secret: true, hint: { en: 'Optional: only if Zalo calls a public webhook', vi: 'Tuỳ chọn: chỉ cần khi Zalo gọi webhook công khai' } },
] as const

export function ZaloOaCard() {
  const tx = useTx()
  const role = useRole()
  const admin = role === 'admin'
  const { data: s, isLoading } = useQuery({ queryKey: KEY, queryFn: oaApi.status, refetchInterval: 30_000 })
  const [open, setOpen] = useState(false)
  const test = useOaMutation(() => oaApi.test(), (r) => (r.connected ? toast.success(tx('Connected: {n}', 'Đã nối: {n}', { n: r.oaName })) : toast.error(r.lastError ?? tx('Not connected', 'Chưa nối được'))))
  const poll = useOaMutation(() => oaApi.poll(), (r) => toast.success(tx('Checked {n} recent messages', 'Đã xem {n} tin gần nhất', { n: r.fetched })))
  const toggle = useOaMutation((v: boolean) => oaApi.save({ pollEnabled: v }))
  const remove = useOaMutation(() => oaApi.remove())

  if (isLoading || !s) return <Skeleton className="h-40 rounded-[16px]" />

  const badge = s.connected
    ? { cls: 'bg-ok text-ok-foreground', text: tx('Connected', 'Đã nối') }
    : s.configured
      ? { cls: 'bg-destructive/10 text-destructive', text: tx('Needs attention', 'Cần xử lý') }
      : { cls: 'bg-muted text-muted-foreground', text: tx('Not connected', 'Chưa nối') }

  return (
    <div className="grid gap-3 md:grid-cols-[1.3fr_1fr]">
      <div className="flex flex-col rounded-[16px] border bg-card p-4 shadow-xs">
        <div className="flex items-start gap-3">
          {s.avatar ? (
            <img src={s.avatar} alt="" className="size-11 rounded-[12px] object-cover" />
          ) : (
            <div className="grid size-11 place-items-center rounded-[12px] bg-[#0068FF] text-[13px] font-bold text-white">OA</div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">{s.oaName ? `Zalo OA · ${s.oaName}` : 'Zalo Official Account'}</div>
            <div className="text-[12px] text-muted-foreground">
              {tx('Customer messages to the OA land in Care inbox; replies go back through the OA.', 'Tin khách nhắn OA vào hộp thư Chăm sóc; trả lời đi ra lại qua OA.')}
            </div>
          </div>
          <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', badge.cls)}>{badge.text}</span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
          <Stat value={s.conversations} label={tx('conversations', 'hội thoại')} />
          <Stat value={s.needReply} label={tx('need reply', 'cần trả lời')} tone={s.needReply ? 'warn' : undefined} />
          <Stat value={s.lastPollAt ? timeAgo(s.lastPollAt) : '—'} label={tx('last check', 'lần hỏi gần nhất')} />
        </div>

        {s.lastError && (
          <p className="mt-2 flex items-start gap-1.5 text-[12px] text-destructive"><CircleAlert className="mt-0.5 size-3.5 shrink-0" />{s.lastError}</p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
          {admin && <Button size="sm" variant={s.configured ? 'outline' : 'default'} onClick={() => setOpen(true)}><KeyRound />{s.configured ? tx('Keys', 'Khoá') : tx('Connect OA', 'Kết nối OA')}</Button>}
          {s.configured && (
            <>
              <Button size="sm" variant="ghost" disabled={test.isPending} onClick={() => test.mutate(undefined)}>{test.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{tx('Test', 'Kiểm')}</Button>
              <Button size="sm" variant="ghost" disabled={poll.isPending || !s.oaId} onClick={() => poll.mutate(undefined)}>{poll.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}{tx('Check messages', 'Hỏi tin ngay')}</Button>
            </>
          )}
          {s.accountId && (
            <Button size="sm" variant="ghost" asChild className="ml-auto"><Link to="/care"><MessageCircle />{tx('Open inbox', 'Mở hộp thư')}<ArrowRight /></Link></Button>
          )}
        </div>
        {s.configured && admin && (
          <div className="mt-2.5 flex items-center gap-2 border-t pt-2.5 text-[12px]">
            <Switch checked={s.pollEnabled} onCheckedChange={(v) => toggle.mutate(v)} />
            <span className="flex-1">{tx('Check for new messages every 20 s', 'Hỏi tin mới 20 giây/lần')}</span>
            <Button size="sm" variant="ghost" className="h-7 text-muted-foreground" onClick={() => remove.mutate(undefined)}><Link2Off />{tx('Remove token', 'Gỡ token')}</Button>
          </div>
        )}
      </div>

      <div className="rounded-[16px] border bg-tint/60 p-4 text-[12.5px] leading-relaxed">
        <div className="mb-1.5 font-display text-[15px] font-semibold">{tx('How it works', 'Cách hoạt động')}</div>
        <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
          <li>{tx('Create an app at developers.zalo.me and link it to your Zalo OA.', 'Tạo ứng dụng ở developers.zalo.me, liên kết với Zalo OA của bạn.')}</li>
          <li>{tx('Get an OA access + refresh token in API Explorer, paste them here.', 'Lấy access + refresh token OA ở API Explorer, dán vào đây.')}</li>
          <li>{tx('AIOS checks the OA every 20 s: no public address needed.', 'AIOS tự hỏi OA 20 giây/lần: không cần địa chỉ công khai.')}</li>
          <li>{tx('Customers who share their phone are matched to orders in CRM.', 'Khách chia sẻ số điện thoại được nối với đơn hàng trong CRM.')}</li>
        </ol>
        <p className="mt-2 text-[11.5px] text-muted-foreground">
          {tx('Zalo allows consultation replies within 7 days of the customer\'s last message: free for the first 48 hours, charged after that. Replies over 2,000 characters are sent in parts. Text only for now.', 'Zalo cho gửi tin tư vấn trong 7 ngày kể từ tin cuối của khách: 48 giờ đầu miễn phí, sau đó tính phí. Tin dài hơn 2.000 ký tự tự chia thành nhiều tin. Hiện mới gửi được tin chữ.')}
        </p>
        <Button size="sm" variant="link" className="mt-1 h-auto px-0" asChild>
          <a href="https://developers.zalo.me/docs/official-account/bat-dau/xac-thuc-va-uy-quyen-cho-ung-dung-new" target="_blank" rel="noreferrer"><BookOpen />{tx('Zalo OA API docs', 'Tài liệu API Zalo OA')}</a>
        </Button>
      </div>

      <OaDialog open={open} status={s} onClose={() => setOpen(false)} />
    </div>
  )
}

function Stat({ value, label, tone }: { value: string | number; label: string; tone?: 'warn' }) {
  return (
    <div className={cn('rounded-[10px] bg-inner px-2.5 py-2', tone === 'warn' && 'bg-amber-50 dark:bg-amber-950/30')}>
      <div className={cn('font-display text-[18px] font-semibold tabular-nums', tone === 'warn' && 'text-amber-700 dark:text-amber-400')}>{value}</div>
      <span className="text-muted-foreground">{label}</span>
    </div>
  )
}

function OaDialog({ open, status, onClose }: { open: boolean; status: OaStatus; onClose: () => void }) {
  const tx = useTx()
  const [form, setForm] = useState<Record<string, string>>({})
  useEffect(() => {
    if (open) setForm({ appId: status.appId })
  }, [open, status.appId])
  const save = useOaMutation((b: Record<string, string>) => oaApi.save(b), (r) => {
    if (r.connected) {
      toast.success(tx('Connected: {n}', 'Đã nối: {n}', { n: r.oaName }))
      onClose()
    } else toast.error(r.lastError ?? tx('Saved, but could not reach the OA yet.', 'Đã lưu nhưng chưa nối được OA.'))
  })
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tx('Connect Zalo OA', 'Kết nối Zalo OA')}</DialogTitle>
          <DialogDescription>{tx('Keys are encrypted on this machine. Leave a field empty to keep the saved value.', 'Khoá được mã hoá trên máy này. Để trống ô nào thì giữ giá trị đã lưu.')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {FIELDS.map((f) => {
            const saved = f.key === 'appId' ? !!status.appId : status.saved.includes(f.key)
            return (
              <div key={f.key} className="grid gap-1">
                <Label htmlFor={`oa-${f.key}`} className="flex items-center gap-2">
                  {f.label}
                  {saved && f.secret && <span className="rounded-full bg-ok px-1.5 text-[10.5px] font-semibold text-ok-foreground">{tx('saved', 'đã lưu')}</span>}
                </Label>
                <Input
                  id={`oa-${f.key}`}
                  type={f.secret ? 'password' : 'text'}
                  autoComplete="off"
                  placeholder={saved && f.secret ? '••••••••' : ''}
                  value={form[f.key] ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                />
                <span className="text-[11.5px] text-muted-foreground">{tx(f.hint.en, f.hint.vi)}</span>
              </div>
            )
          })}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{tx('Cancel', 'Huỷ')}</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate(form)}>{save.isPending && <Loader2 className="animate-spin" />}{tx('Save & connect', 'Lưu và nối')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
