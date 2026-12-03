import { Link2, Link2Off, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { contentApi, useMcpLink, useMcpMutation } from './content-api'
import { useMcpConnect } from './use-mcp-connect'

export function McpStatusControl() {
  const q = useMcpLink()
  const { connect, pending } = useMcpConnect()
  const auto = useMcpMutation(contentApi.mcpAuto)
  const s = q.data
  const ok = !!s?.registered
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9" aria-label="Trạng thái kết nối GenBot MCP">
          {ok ? <Link2 className="text-emerald-600" /> : <Link2Off className="text-amber-600" />}
          <span className="hidden sm:inline">{ok ? 'GenBot đã kết nối MCP' : 'Chưa kết nối'}</span>
          <Badge variant={ok ? 'secondary' : 'outline'} className="sm:hidden">{ok ? 'Đã nối' : 'Chưa nối'}</Badge>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,26rem)] space-y-3 text-sm">
        {q.isPending ? <p className="text-muted-foreground">Đang kiểm tra…</p> : q.isError || !s ? (
          <p className="text-destructive">{q.error instanceof Error ? q.error.message : 'Không đọc được trạng thái.'}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={s.genbotRunning ? 'secondary' : 'outline'}>{s.genbotRunning ? 'GenBot đang chạy' : 'GenBot chưa chạy'}</Badge>
              <Badge variant={s.registered ? 'secondary' : 'outline'}>{s.registered ? 'Đã đăng ký' : 'Chưa đăng ký'}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Địa chỉ MCP</p>
              <code className="break-all text-xs">{s.url}</code>
            </div>
            {s.error && <p className="text-xs text-destructive">{s.error}</p>}
            <div>
              <p className="mb-1 text-xs text-muted-foreground">Công cụ ({s.tools.length})</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {s.tools.map((t) => (
                  <li key={t.name}><code className="text-xs font-medium">{t.name}</code><span className="block text-xs text-muted-foreground">{t.description}</span></li>
                ))}
              </ul>
            </div>
            <label className="flex items-center justify-between gap-3">
              <span>Tự kết nối khi mở GenBot</span>
              <Switch checked={s.autoRegister} disabled={auto.isPending} onCheckedChange={(v) => auto.mutate(v, { onError: (e: Error) => toast.error(e.message) })} />
            </label>
            <Button className="h-9 w-full" variant="outline" disabled={pending} onClick={connect}>
              {pending && <Loader2 className="animate-spin" />}Kết nối lại
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function McpNotice() {
  const q = useMcpLink()
  if (!q.data || q.data.registered) return null
  return (
    <div className="mx-4 mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs lg:mx-6">
      GenBot cần kết nối MCP để lưu hook và loại kịch bản của từng nội dung. Bấm nút trạng thái bên phải để kết nối.
    </div>
  )
}
