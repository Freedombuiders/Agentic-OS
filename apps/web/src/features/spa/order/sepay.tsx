import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QrCode } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { spaApi } from './api'
import { parseMoney, vnd } from './format'
import { Panel } from './parts'

export function useSePay() {
  return useQuery({queryKey:['spa','sepay','status'], queryFn:()=>spaApi<{enabled:boolean}>('/sepay/status'), retry:false})
}

type QR = {ref:string; amount:number; expires:string; bank:string; account:string; des:string; url:string}

export function SePayPanel({id,debt,auto}: {id:string; debt:number; auto:boolean}) {
  const client = useQueryClient()
  const [amount,setAmount] = useState(debt)
  const [failed,setFailed] = useState(false)
  const path = '/orders/'+id+'/sepay'
  const issue = useMutation({
    mutationFn: (value:number)=>spaApi<QR>(path,{method:'POST',body:JSON.stringify({amount:value})}),
    onSuccess:()=>setFailed(false),
  })
  const started = useRef(false)
  const { mutate } = issue
  useEffect(()=>{
    if (auto && !started.current) {
      started.current = true
      mutate(debt)
    }
  },[auto,debt,mutate])
  const qr = issue.data
  const check = useQuery({
    queryKey:['spa','sepay',id,qr?.ref],
    queryFn:()=>spaApi<{state:string}>(path+'/'+qr?.ref),
    enabled:!!qr,
    refetchInterval:q=>!q.state.data || q.state.data.state==='pending' ? 3000 : false,
    retry:1,
  })
  const state = check.data?.state
  useEffect(()=>{
    if (state==='paid' && qr) {
      toast.success('SePay đã nhận '+vnd(qr.amount))
      void client.invalidateQueries({queryKey:['spa']})
    }
  },[client,state,qr])
  const expired = qr && (state==='expired' || Date.parse(qr.expires)<=Date.now())
  return <Panel title="SePay · QR chuyển khoản">
    <div className="space-y-3 text-sm">
      {qr && state==='paid' ? <p role="status">Đã nhận {vnd(qr.amount)}</p>
      : qr && state==='review' ? <p role="alert">Giao dịch cần đối chiếu. Kiểm tra sao kê trước khi ghi thu.</p>
      : qr && !expired ? <div className="space-y-1.5 text-center">
        <strong className="text-xl">{vnd(qr.amount)}</strong>
        {failed ? <p role="alert">Không tải được QR. Kiểm tra ngân hàng và tài khoản trong Cài đặt.</p>
          : <img className="mx-auto w-64 max-w-full rounded-xl bg-white p-2" src={qr.url} referrerPolicy="no-referrer"
            alt="QR chuyển khoản SePay" onError={()=>setFailed(true)} />}
        <p>{qr.bank} · {qr.account}</p>
        <p className="font-mono font-semibold">{qr.des}</p>
        <p role="status" className="text-xs">{check.isError ? 'Mất kết nối. Đang thử lại…' : 'Chờ tiền về'} · Hạn {new Date(qr.expires).toLocaleTimeString('vi-VN')}</p>
        <p className="text-xs text-muted-foreground">Không ghi thu thủ công khi đang chờ xác nhận.</p>
      </div> : <>
        {expired && <p>Mã đã hết hiệu lực. Kiểm tra giao dịch trước khi tạo lại.</p>}
        <label className="block">Số tiền cần thu
          <Input inputMode="numeric" value={amount||''} onChange={e=>setAmount(parseMoney(e.target.value))}/>
        </label>
        <Button className="w-full" disabled={issue.isPending||amount<1||amount>debt} onClick={()=>mutate(amount)}>
          <QrCode/> Tạo QR · {vnd(amount)}
        </Button>
        {issue.error && <p role="alert">{issue.error.message}</p>}
      </>}
      {qr && !expired && <Button size="sm" variant="outline" onClick={()=>{issue.reset();setAmount(debt)}}>Đóng mã</Button>}
    </div>
  </Panel>
}
