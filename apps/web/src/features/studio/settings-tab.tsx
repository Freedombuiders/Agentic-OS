import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Minus, X } from 'lucide-react'
import { toast } from 'sonner'
import type { StudioKind } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { BotSelect } from '@/features/care/bot-select'
import { studioApi, useEngine, useStudioBots } from './studio-api'

const ROWS: { kind: StudioKind; label: string }[] = [
  { kind: 'motion', label: 'Video đồ hoạ' },
  { kind: 'edit', label: 'Edit video tự quay' },
]
const onErr = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Có lỗi xảy ra.')

function BotCard() {
  const qc = useQueryClient()
  const bots = useStudioBots()
  const save = useMutation({
    mutationFn: ({ kind, id }: { kind: StudioKind; id: string | null }) => studioApi.setBot(kind, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['studio', 'bots'] }), onError: onErr,
  })
  return (
    <Card>
      <CardHeader><CardTitle>Bot làm video</CardTitle><CardDescription>Bot GenBot nhận việc và dựng video. Bot được bật "Acts as me" để dùng công cụ trên máy.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {ROWS.map((r) => {
          const b = bots.data?.find((x) => x.kind === r.kind)
          return (
            <div key={r.kind} className="space-y-1.5">
              <Label htmlFor={`bot-${r.kind}`}>{r.label}</Label>
              <BotSelect id={`bot-${r.kind}`} value={b?.botId ?? null} onChange={(id) => save.mutate({ kind: r.kind, id })} noneLabel="Chưa chọn bot" />
              {b?.botId && b.actsAsOwner === false ? <p className="text-xs text-destructive">Bot này chưa bật "Acts as me", có thể không dùng được công cụ dựng video.</p> : null}
            </div>
          )
        })}
        {bots.isError ? <p className="text-xs text-muted-foreground">Chưa lấy được cấu hình bot: {bots.error instanceof Error ? bots.error.message : ''}</p> : null}
      </CardContent>
    </Card>
  )
}

function EngineCard() {
  const qc = useQueryClient()
  const q = useEngine()
  const set = (s: unknown) => qc.setQueryData(['studio', 'engine'], s)
  const restart = useMutation({ mutationFn: studioApi.restart, onSuccess: (s) => { set(s); toast.success('Đã khởi động lại bộ dựng.') }, onError: onErr })
  const link = useMutation({ mutationFn: studioApi.link, onSuccess: (s) => { set(s); toast.success('Đã đăng ký lại với GenBot.') }, onError: onErr })
  const e = q.data
  const mcp = e?.genbotMcp
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2">Bộ dựng video (LumReels)
        {e ? <Badge variant={e.running ? 'default' : 'destructive'}>{e.running ? 'Đang chạy' : 'Đã dừng'}</Badge> : null}</CardTitle>
      <CardDescription>Phần mềm dựng video chạy ngay trên máy này.</CardDescription></CardHeader>
      <CardContent className="space-y-4 text-sm">
        {q.isError ? <Alert variant="destructive"><AlertDescription>{q.error instanceof Error ? q.error.message : 'Không đọc được tình trạng bộ dựng.'}</AlertDescription></Alert> : null}
        {e ? (
          <>
            <p className="text-muted-foreground">{e.url}{e.version ? ` · bản ${e.version}` : ''}{e.upstreamCommit ? ` (${e.upstreamCommit.slice(0, 7)})` : ''}</p>
            {e.error ? <p className="text-destructive">{e.error}</p> : null}
            <ul className="space-y-1.5">
              {e.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  {c.ok === 'off' ? <Minus className="mt-0.5 size-4 text-muted-foreground" aria-label="Tắt" /> : c.ok ? <Check className="mt-0.5 size-4 text-green-600" aria-label="Tốt" /> : <X className="mt-0.5 size-4 text-destructive" aria-label="Lỗi" />}
                  <span><span className="font-medium">{c.label}</span>{c.detail ? <span className="text-muted-foreground"> · {c.detail}</span> : null}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-md border p-3">
              <p className="font-medium">Edit video tự quay: {e.editReady ? 'đã sẵn sàng' : 'chưa cài'}</p>
              {e.editNote ? <p className="text-muted-foreground">{e.editNote}</p> : null}
              {!e.editReady ? <p className="mt-1 text-xs text-muted-foreground">Cần Python 3.10 đến 3.12 và khoảng 6 GB trống. Cài bằng lệnh <code className="rounded bg-muted px-1">node edit/setup.mjs</code> trong thư mục vendor/lumreels.</p> : null}
            </div>
            {e.vieneuUrl ? <p className="text-muted-foreground">Giọng đọc trên máy (VieNeu): {e.vieneuUrl}</p> : null}
            <p className="text-muted-foreground">
              Liên kết với GenBot: {mcp?.registered ? 'đã đăng ký' : 'chưa đăng ký'}{mcp?.enabled === false ? ' (đang tắt)' : ''}{mcp?.error ? ` · ${mcp.error}` : ''}
            </p>
          </>
        ) : !q.isError ? <p className="text-muted-foreground">Đang kiểm tra…</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => restart.mutate()} disabled={restart.isPending}>{restart.isPending ? <Loader2 className="animate-spin" /> : null} Khởi động lại</Button>
          <Button variant="outline" onClick={() => link.mutate()} disabled={link.isPending}>{link.isPending ? <Loader2 className="animate-spin" /> : null} Đăng ký lại với GenBot</Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function SettingsTab() {
  return <div className="mx-auto grid max-w-3xl gap-4"><BotCard /><EngineCard /></div>
}
