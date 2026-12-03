import { Link2, Link2Off, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { marketingI18n } from '@/i18n/marketing'
import { contentApi, useMcpLink, useMcpMutation } from './content-api'
import { useMcpConnect } from './use-mcp-connect'

export function McpStatusControl() {
  const t = marketingI18n.useT()
  const q = useMcpLink()
  const { connect, pending } = useMcpConnect()
  const auto = useMcpMutation(contentApi.mcpAuto)
  const s = q.data
  const ok = !!s?.registered
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9" aria-label={t('mcp.statusAria')}>
          {ok ? <Link2 className="text-emerald-600" /> : <Link2Off className="text-amber-600" />}
          <span className="hidden sm:inline">{ok ? t('mcp.connectedLabel') : t('mcp.notConnectedLabel')}</span>
          <Badge variant={ok ? 'secondary' : 'outline'} className="sm:hidden">{ok ? t('mcp.linkedShort') : t('mcp.notLinkedShort')}</Badge>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,26rem)] space-y-3 text-sm">
        {q.isPending ? <p className="text-muted-foreground">{t('common.checking')}</p> : q.isError || !s ? (
          <p className="text-destructive">{q.error instanceof Error ? q.error.message : t('mcp.readError')}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={s.genbotRunning ? 'secondary' : 'outline'}>{s.genbotRunning ? t('mcp.genbotRunning') : t('mcp.genbotNotRunning')}</Badge>
              <Badge variant={s.registered ? 'secondary' : 'outline'}>{s.registered ? t('mcp.registered') : t('mcp.notRegistered')}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t('channels.mcpAddress')}</p>
              <code className="break-all text-xs">{s.url}</code>
            </div>
            {s.error && <p className="text-xs text-destructive">{s.error}</p>}
            <div>
              <p className="mb-1 text-xs text-muted-foreground">{t('mcp.toolsCount', { n: s.tools.length })}</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {s.tools.map((tool) => (
                  <li key={tool.name}><code className="text-xs font-medium">{tool.name}</code><span className="block text-xs text-muted-foreground">{tool.description}</span></li>
                ))}
              </ul>
            </div>
            <label className="flex items-center justify-between gap-3">
              <span>{t('mcp.autoConnect')}</span>
              <Switch checked={s.autoRegister} disabled={auto.isPending} onCheckedChange={(v) => auto.mutate(v, { onError: (e: Error) => toast.error(e.message) })} />
            </label>
            <Button className="h-9 w-full" variant="outline" disabled={pending} onClick={connect}>
              {pending && <Loader2 className="animate-spin" />}{t('mcp.reconnect')}
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function McpNotice() {
  const t = marketingI18n.useT()
  const q = useMcpLink()
  if (!q.data || q.data.registered) return null
  return (
    <div className="rounded-[14px] border border-warn-border bg-warn px-3.5 py-2.5 text-xs text-warn-foreground">
      {t('mcp.notice')}
    </div>
  )
}
