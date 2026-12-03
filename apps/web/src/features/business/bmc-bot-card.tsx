import { Link } from 'react-router'
import { toast } from 'sonner'
import { Bot, ChevronDown, ExternalLink, Loader2, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { BotSelect } from '@/features/care/bot-select'
import { businessI18n } from '@/i18n/business'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { chatHref, useBmcBot, useBmcTasks, useBotMutations } from './business-api'

/** Nút gọn trên thanh tiêu đề mở popover bot BMC (chọn/tạo bot, cảnh báo quyền, mở chat và 3 việc gần nhất). */
export function BmcBotCard() {
  const t = businessI18n.useT()
  const locale = useLocale()
  const bot = useBmcBot()
  const tasks = useBmcTasks()
  const m = useBotMutations()
  const onErr = (err: unknown) => toast.error(err instanceof Error ? err.message : String(err))
  const b = bot.data
  const list = (tasks.data ?? []).slice(0, 3)
  const latest = (tasks.data ?? []).find((x) => x.thread)
  const activeCount = (tasks.data ?? []).filter((x) => x.status === 'sent' || x.status === 'needs_approval').length
  const actsWarn = !!(b?.botId && b.actsAsOwner === false)
  const warn = bot.isError || actsWarn

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          title={actsWarn ? t('bot.warnActs') : t('bot.title')}
          className={cn(
            'h-8 gap-1.5 rounded-[9px] bg-card px-2.5 text-[12px] font-medium shadow-xs',
            warn && 'border-amber-500/60 text-amber-700 dark:text-amber-300',
          )}
        >
          <Bot className={cn('size-3.5 shrink-0', warn ? 'text-amber-500' : 'text-primary')} />
          <span className="max-w-[140px] truncate">{b?.botName || t('bot.title')}</span>
          {bot.isLoading ? (
            <Loader2 className="size-3 animate-spin text-muted-foreground" />
          ) : warn ? (
            <TriangleAlert className="size-3.5 shrink-0 text-amber-500" />
          ) : activeCount > 0 ? (
            <span className="rounded-full bg-primary px-1.5 text-[10.5px] font-semibold text-primary-foreground tabular-nums">{activeCount}</span>
          ) : (
            <span className={cn('size-1.5 shrink-0 rounded-full', b?.botId ? 'bg-emerald-500' : 'bg-amber-500')} aria-hidden />
          )}
          <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <Bot className="size-4 shrink-0 text-primary" />
          <h3 className="text-[13px] font-semibold">{t('bot.title')}</h3>
          {bot.isLoading ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : bot.isError ? null : (
            <Badge variant={b?.botId ? 'default' : 'secondary'} className="h-5 px-1.5 text-[11px]">{b?.botId ? t('bot.ready') : t('bot.none')}</Badge>
          )}
          <span className="flex-1" />
          {latest && (
            <Button asChild size="sm" variant="outline" className="h-7 px-2 text-[11.5px]">
              <Link to={chatHref(latest)}><ExternalLink className="size-3" /> {t('bot.openChat')}</Link>
            </Button>
          )}
        </div>
        {bot.isError ? <p className="text-[12px] text-muted-foreground">{t('bot.error')}</p> : (
          <>
            {b && (
              <div className="space-y-2">
                <BotSelect value={b.botId} onChange={(id) => m.choose.mutate(id, { onError: onErr })} noneLabel={t('bot.choose')} />
                {!b.botId && (
                  <Button size="sm" className="h-8 w-full text-[12px]" disabled={m.ensure.isPending} onClick={() => m.ensure.mutate(undefined, { onError: onErr })}>
                    {m.ensure.isPending && <Loader2 className="animate-spin" />} {t('bot.create')}
                  </Button>
                )}
              </div>
            )}
            {actsWarn && (
              <p className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[12px] text-amber-700 dark:text-amber-300">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>{t('bot.warnActs')}</span>
              </p>
            )}
            <div className="space-y-1.5 border-t pt-2.5">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t('bot.tasks')}</p>
              {list.length ? (
                <ul className="space-y-1.5">
                  {list.map((k) => (
                    <li key={k.id} className="flex items-center gap-2 text-[12px]">
                      <Badge variant={k.status === 'error' ? 'destructive' : k.status === 'done' ? 'default' : 'secondary'} className="h-5 px-1.5 text-[11px]">{t(`task.${k.status}` as 'task.sent')}</Badge>
                      <span className="text-muted-foreground">{new Date(k.createdAt).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' })}</span>
                      {k.thread && <Link to={chatHref(k)} className="ml-auto inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3" />{t('bot.openChat')}</Link>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[12px] text-muted-foreground">{t('bot.noTasks')}</p>}
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}
