import { Link } from 'react-router'
import { toast } from 'sonner'
import { Bot, ExternalLink, Loader2, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { BotSelect } from '@/features/care/bot-select'
import { businessI18n } from '@/i18n/business'
import { intlLocale, useLocale } from '@/lib/i18n'
import { chatHref, useBmcBot, useBmcTasks, useBotMutations } from './business-api'

/** Thẻ gọn: bot BMC (tạo / chọn bot khác), trạng thái, mở chat và 3 việc gần nhất. */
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
  return (
    <Card className="flex flex-col gap-2.5 rounded-[14px] p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Bot className="size-4 text-primary" />
        <h3 className="text-[13px] font-semibold">{t('bot.title')}</h3>
        
        {bot.isLoading ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : bot.isError ? null : (
          <Badge variant={b?.botId ? 'default' : 'secondary'}>{b?.botId ? t('bot.ready') : t('bot.none')}</Badge>
        )}
        <span className="flex-1" />
        {b && <div className="w-44"><BotSelect value={b.botId} onChange={(id) => m.choose.mutate(id, { onError: onErr })} noneLabel={t('bot.choose')} /></div>}
        {latest && <Button asChild size="sm" variant="outline" className="h-7 text-[12px]"><Link to={chatHref(latest)}><ExternalLink /> {t('bot.openChat')}</Link></Button>}
        {b && !b.botId && (
          <Button size="sm" className="h-7 text-[12px]" disabled={m.ensure.isPending} onClick={() => m.ensure.mutate(undefined, { onError: onErr })}>
            {m.ensure.isPending && <Loader2 className="animate-spin" />} {t('bot.create')}
          </Button>
        )}
      </div>
      {bot.isError ? <p className="text-[12px] text-muted-foreground">{t('bot.error')}</p> : (
        <>
          {b?.botId && b.actsAsOwner === false && (
            <p className="flex items-start gap-1.5 text-[12px] text-amber-600 dark:text-amber-400"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />{t('bot.warnActs')}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t('bot.tasks')}</p>
            {list.length ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {list.map((k) => (
                  <li key={k.id} className="flex items-center gap-2 text-[12px]">
                    <Badge variant={k.status === 'error' ? 'destructive' : k.status === 'done' ? 'default' : 'secondary'}>{t(`task.${k.status}` as 'task.sent')}</Badge>
                    <span className="text-muted-foreground">{new Date(k.createdAt).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' })}</span>
                    {k.thread && <Link to={chatHref(k)} className="ml-auto inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3" />{t('bot.openChat')}</Link>}
                  </li>
                ))}
              </ul>
            ) : <p className="text-[12px] text-muted-foreground">{t('bot.noTasks')}</p>}
          </div>
        </>
      )}
    </Card>
  )
}
