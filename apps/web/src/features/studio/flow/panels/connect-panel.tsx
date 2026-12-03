// Kết nối: tài khoản Flow (đăng nhập, dự án, credit), liên kết MCP "flow" với GenBot, tiến trình flow-mcp trên máy.
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, FolderPlus, Loader2, Plug, RefreshCw, RotateCw, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FLOW_KEYS, errText, flowApi, useFlowSession, useFlowStatus } from '../flow-api'
import { Block, PanelHead } from '../ui'

function Row({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {ok === null ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-muted-foreground/40" />
        : ok ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Được" /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Chưa" />}
      <span>{children}</span>
    </li>
  )
}

function Account() {
  const qc = useQueryClient()
  const [asked, setAsked] = useState(false)
  const [title, setTitle] = useState('')
  const s = useFlowSession(asked)
  const f = s.data
  const check = () => { if (!asked) setAsked(true); else void qc.invalidateQueries({ queryKey: FLOW_KEYS.session }) }
  const make = useMutation({
    mutationFn: () => flowApi.call('new_project', title.trim() ? { title: title.trim() } : {}),
    onSuccess: () => { toast.success('Đã tạo và mở dự án mới trong Flow.'); setTitle(''); void qc.invalidateQueries({ queryKey: ['flow'] }) },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Block title="Tài khoản Flow" aside={
      <Button size="sm" variant="outline" onClick={check} disabled={s.isFetching}>
        {s.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />} {asked ? 'Kiểm tra lại' : 'Kiểm tra'}
      </Button>
    }>
      {s.isError ? <p className="text-sm text-destructive">{errText(s.error)}</p> : null}
      {f ? (
        <ul className="space-y-1.5">
          <Row ok={f.signedIn}>{f.signedIn ? 'Đã đăng nhập Google' : 'Chưa đăng nhập: đăng nhập Google trong cửa sổ Chrome của Flow vừa mở, rồi kiểm tra lại.'}</Row>
          {f.signedIn ? <Row ok={f.inProject}>{f.inProject ? 'Đang mở một dự án Flow' : 'Chưa mở dự án: mở một dự án trong cửa sổ Flow, hoặc tạo mới bên dưới.'}</Row> : null}
          {f.credits_remaining !== undefined ? <Row ok={null}>Còn <b>{f.credits_remaining}</b> credit</Row> : null}
        </ul>
      ) : !s.isFetching ? (
        <p className="text-sm text-muted-foreground">Bấm Kiểm tra để xem đăng nhập và số credit. Cửa sổ Chrome riêng của Flow sẽ mở nếu đang đóng.</p>
      ) : null}
      <div className="space-y-1.5 border-t pt-3">
        <p className="text-xs font-medium text-muted-foreground">Dự án mới (ảnh, video, nhân vật của bot sẽ nằm trong dự án đang mở)</p>
        <div className="flex gap-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên dự án (tuỳ chọn)" maxLength={80} aria-label="Tên dự án mới" />
          <Button variant="outline" onClick={() => make.mutate()} disabled={make.isPending}>{make.isPending ? <Loader2 className="animate-spin" /> : <FolderPlus />} Tạo</Button>
        </div>
      </div>
    </Block>
  )
}

function Engine() {
  const qc = useQueryClient()
  const q = useFlowStatus()
  const set = (s: unknown) => qc.setQueryData(FLOW_KEYS.status, s)
  const restart = useMutation({ mutationFn: flowApi.restart, onSuccess: (s) => { set(s); toast.success('Đã khởi động lại flow-mcp.') }, onError: (e) => toast.error(errText(e)) })
  const link = useMutation({ mutationFn: flowApi.link, onSuccess: (s) => { set(s); toast.success('Đã đăng ký lại với GenBot.') }, onError: (e) => toast.error(errText(e)) })
  const e = q.data
  const mcp = e?.genbotMcp
  return (
    <>
      <Block title="Bot GenBot" aside={
        <Button size="sm" variant="outline" onClick={() => link.mutate()} disabled={link.isPending}>{link.isPending ? <Loader2 className="animate-spin" /> : <RotateCw />} Đăng ký lại</Button>
      }>
        <ul className="space-y-1.5">
          <Row ok={mcp ? mcp.registered && mcp.enabled !== false : null}>
            {!mcp ? 'Đang kiểm tra…' : mcp.registered ? (mcp.enabled === false ? 'Công cụ "flow" đang bị tắt trong GenBot › Apps › MCP servers.' : 'Bot đã có công cụ "flow" (tạo ảnh, video, nối cảnh, ghép phim, phụ đề).') : `Chưa liên kết với GenBot${mcp.error ? `: ${mcp.error}` : '.'}`}
          </Row>
          <Row ok={null}>Bot cần bật "Acts as me" trong GenBot thì mới dùng được công cụ khi nhận việc.</Row>
        </ul>
      </Block>
      <Block title="flow-mcp trên máy này" aside={
        <Button size="sm" variant="outline" onClick={() => restart.mutate()} disabled={restart.isPending}>{restart.isPending ? <Loader2 className="animate-spin" /> : <RotateCw />} Khởi động lại</Button>
      }>
        {q.isError ? <p className="text-sm text-destructive">{errText(q.error)}</p> : null}
        {e ? (
          <ul className="space-y-1.5">
            <Row ok={e.running}>{e.running ? `Đang chạy${e.version ? ` · bản ${e.version}${e.upstreamCommit ? ` (${e.upstreamCommit.slice(0, 7)})` : ''}` : ''}` : (e.error ?? 'Chưa chạy.')}</Row>
            {!e.installed ? <Row ok={false}>Cài một lần: <code className="rounded bg-muted px-1">cd vendor/flow-mcp && npm install && npm run build</code></Row> : null}
            <Row ok={null}>File lưu ở <code className="break-all rounded bg-muted px-1 text-xs">{e.outputDir}</code></Row>
          </ul>
        ) : <p className="text-sm text-muted-foreground">Đang kiểm tra…</p>}
        <p className="text-xs text-muted-foreground">Máy phải bật, không ngủ và cửa sổ Chrome của Flow phải mở trong lúc bot tạo video.</p>
      </Block>
    </>
  )
}

export function ConnectPanel() {
  return (
    <div className="space-y-4">
      <PanelHead icon={<Plug />} title="Kết nối Google Flow" desc="Bot GenBot tạo ảnh và video qua đây, dùng credit trong gói Flow của bạn." />
      <Account />
      <Engine />
    </div>
  )
}
