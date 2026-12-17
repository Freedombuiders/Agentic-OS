import { SePayBankPicker } from './sepay-bank-picker'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, CircleHelp, Copy, ExternalLink, QrCode, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { spaApi } from '../spa/order/api'
import { vnd } from '../spa/order/format'

type Config = {
  bank: string; account: string; prefix: string; enabled: boolean; hasSecret: boolean
  hasToken: boolean; polling: boolean; scannedAt: string | null; scanError: string | null
  reviews: { txn: string; order_id: string; code: string; amount: number; received_at: string }[]
}
const key = ['spa','sepay','settings']
const path = '/sepay/settings'

export function SePaySection() {
  const q = useQuery({ queryKey: key, queryFn: () => spaApi<Config>(path), retry: false, refetchInterval: 30000 })
  if (q.isPending) return <p>Đang tải cấu hình SePay…</p>
  if (q.isError) return <p role="alert">{q.error.message}</p>
  return <ConfigForm initial={q.data} />
}

function ConfigForm({initial}: {initial: Config}) {
  const client = useQueryClient()
  const [enabled,setEnabled] = useState(initial.enabled)
  const [bank,setBank] = useState(initial.bank)
  const [account,setAccount] = useState(initial.account)
  const [prefix,setPrefix] = useState(initial.prefix)
  const [secret,setSecret] = useState('')
  const [token,setToken] = useState('')
  const [polling,setPolling] = useState(initial.polling)
  const scan = useMutation({
    mutationFn: () => spaApi<{started:boolean; error?:string}>('/sepay/sync', {method:'POST'}),
    onSuccess(result) {
      void client.invalidateQueries({queryKey:key})
      if (!result.started) toast.info('Đang quét hoặc chưa bật SePay.')
      else if (result.error) toast.error(result.error)
      else toast.success('Đã đối chiếu giao dịch SePay')
    },
    onError(e) { toast.error(e.message) },
  })
  const url = window.location.origin + '/api/hooks/spa/sepay'
  const save = useMutation({
    mutationFn: () => spaApi<Config>(path, {method:'PUT', body:JSON.stringify({
      enabled, bank:bank.trim(), account:account.trim(), prefix:prefix.trim(), secret:secret.trim(),token:token.trim(),polling,
    })}),
    onSuccess(data) {
      setSecret('')
      setToken('')
      client.setQueryData(key, data)
      void client.invalidateQueries({queryKey:['spa','sepay','status']})
      toast.success('Đã lưu cấu hình SePay')
    },
  })
  return <form className="space-y-5 rounded-2xl border bg-card p-5 text-sm shadow-sm"
    onSubmit={e=>{e.preventDefault(); if (bank) save.mutate()}}>
    <div className="flex items-center gap-3">
      <QrCode className="size-10 rounded-xl bg-emerald-600/10 p-2 text-emerald-600" />
      <div className="flex-1">
        <h2 className="font-semibold">SePay · Lenxy Spa</h2>
        <p className="text-muted-foreground">{initial.enabled ? 'Đã bật' : 'Đang tắt'} · QR chuyển khoản và tự động ghi thu</p>
      </div>
      <Switch aria-label="Bật SePay" checked={enabled} onCheckedChange={setEnabled} />
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <SePayBankPicker value={bank} onChange={setBank} />
      <label className="space-y-2">Số tài khoản nhận tiền
        <Input required value={account} onChange={e=>setAccount(e.target.value)} placeholder="Tài khoản liên kết SePay" />
      </label>
    </div>
    <p className="text-xs text-muted-foreground">Chọn ngân hàng và nhập số tài khoản đã liên kết với SePay. Kiểm tra tên người nhận khi quét thử QR trước khi thu tiền.</p>
    <div className="space-y-3 rounded-xl bg-muted/60 p-4">
      <p className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4" /> Webhook nhận tiền</p>
      <p>Trong SePay, tạo webhook cho tiền vào tài khoản trên, chọn xác thực HMAC-SHA256 và gửi mọi giao dịch đến URL sau.</p>
      <div className="flex items-center gap-2">
        <Input aria-label="URL webhook" readOnly value={url} onFocus={e=>e.target.select()} />
        <Button variant="outline" type="button" aria-label="Sao chép URL" onClick={async ()=>{
          try { await navigator.clipboard.writeText(url); toast.success('Đã sao chép URL') }
          catch { toast.error('Hãy chọn và sao chép URL trực tiếp.') }
        }}><Copy /></Button>
      </div>
      <label className="block space-y-2">Khóa bí mật HMAC
        <Input type="password" autoComplete="new-password" value={secret} minLength={16} required={!initial.hasSecret && !polling}
          placeholder={initial.hasSecret?'Đã lưu khóa · Bỏ trống để giữ nguyên':'Dán Secret Key từ SePay'} onChange={e=>setSecret(e.target.value)} />
      </label>
      <label className="block space-y-2">Tiền tố chuyển khoản nếu ngân hàng yêu cầu
        <Input value={prefix} maxLength={12} onChange={e=>setPrefix(e.target.value.toUpperCase())} placeholder="Ví dụ SEVQR" />
      </label>
    </div>
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex items-center justify-between">
        <label htmlFor="sepay-poll" className="font-semibold">Quét tự động mỗi phút</label>
        <Switch id="sepay-poll" checked={polling} onCheckedChange={setPolling}/>
      </div>
      <label className="block space-y-2">API Token v2
        <Input type="password" autoComplete="new-password" value={token} required={polling && !initial.hasToken}
          placeholder={initial.hasToken?'Đã lưu token · Bỏ trống để giữ nguyên':'Dán API Token gồm 64 ký tự'}
          onChange={e=>setToken(e.target.value)} />
      </label>
      <details className="group rounded-xl bg-muted/60 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2.5 font-medium focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <CircleHelp aria-hidden className="size-4 shrink-0 text-nav-accent" />
          Cách lấy API Token SePay
          <ChevronDown aria-hidden className="ml-auto size-4 shrink-0 group-open:rotate-180" />
        </summary>
        <div className="space-y-3 px-4 pb-4">
          <ol className="list-decimal space-y-2 pl-5 leading-relaxed marker:font-semibold">
            <li>Đăng nhập SePay, tắt <strong>Test mode</strong> và mở <strong>Cấu hình Công ty → API Access</strong>.</li>
            <li>Chọn <strong>+ Thêm API</strong>, đặt tên <strong>Lenxy Spa</strong>, chọn <strong>Hoạt động</strong> rồi bấm <strong>Thêm</strong>.</li>
            <li>Sao chép mã trong danh sách API Access và dán vào ô <strong>API Token v2</strong> phía trên. Chỉ dán mã, bỏ phần <code>Bearer</code> nếu có.</li>
            <li>Bật SePay và <strong>Quét tự động mỗi phút</strong>, bấm <strong>Lưu cài đặt SePay</strong> rồi chọn <strong>Quét ngay</strong> để kiểm tra.</li>
          </ol>
          <p className="text-xs leading-relaxed text-muted-foreground">Token có toàn quyền API. Giữ kín mã, tránh gửi qua chat hoặc chụp màn hình. Ô khóa HMAC dùng khóa riêng của webhook.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" asChild variant="outline" size="sm">
              <a href="https://my.sepay.vn/companyapi" target="_blank" rel="noopener noreferrer">
                Mở API Access <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </Button>
            <a href="https://developer.sepay.vn/vi/sepay-api/v2/tao-api-token" target="_blank" rel="noopener noreferrer"
              className="text-xs underline underline-offset-4">Hướng dẫn của SePay</a>
          </div>
        </div>
      </details>
      <p className="text-xs text-muted-foreground">Quét giao dịch có mã LX trong 30 phút gần nhất, bù tối đa 24 giờ nếu gián đoạn. Có thể dùng cùng webhook hoặc dùng riêng.</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs">Lần thành công gần nhất · {initial.scannedAt ? new Date(initial.scannedAt).toLocaleString('vi-VN') : 'Chưa quét'}</span>
        <Button type="button" variant="outline" disabled={!initial.enabled || !initial.hasToken || scan.isPending || save.isPending} onClick={()=>scan.mutate()}>
          {scan.isPending?'Đang quét…':'Quét ngay'}
        </Button>
      </div>
      {initial.scanError && <p className="text-destructive" role="alert">{initial.scanError}</p>}
    </div>
    <p className="text-xs text-muted-foreground">Khi tạo QR, VietQR của SePay nhận ngân hàng, tài khoản, số tiền và mã tham chiếu. Lưu cài đặt sẽ hết hiệu lực các mã đang chờ.</p>
    {save.error && <p role="alert" className="text-destructive">{save.error.message}</p>}
    <Button disabled={save.isPending || !bank} type="submit">Lưu cài đặt SePay</Button>
    {initial.reviews.length>0 && <div className="space-y-2 border-t pt-4">
      <h3 className="font-semibold">Giao dịch cần đối chiếu · 20 giao dịch gần nhất</h3>
      {initial.reviews.map(r=><Link key={r.txn} to={'/spa/orders/'+r.order_id} className="block underline">
        {r.code} · #{r.txn} · {vnd(Number(r.amount))} · {new Date(r.received_at).toLocaleString('vi-VN')}
      </Link>)}
    </div>}
  </form>
}
