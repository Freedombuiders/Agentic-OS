import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { BotSelect } from '@/features/care/bot-select'
import { useGenbotBots } from '@/features/genbot/bots-api'
import { dreamI18n } from '@/i18n/dream'
import { studioApi } from './dream-api'

/** Nút "Bot AI" ở đầu trang Dream 100: chọn bot GenBot làm mọi việc AI (phân tích, hook, kịch bản). */
export function DreamBotPicker() {
  const t = dreamI18n.useT()
  const qc = useQueryClient()
  const bot = useQuery({ queryKey: ['dream', 'bot'], queryFn: studioApi.bot })
  const bots = useGenbotBots()
  const save = useMutation({
    mutationFn: studioApi.saveBot,
    onSuccess: (id) => qc.setQueryData(['dream', 'bot'], id),
    onError: (e) => toast.error(e instanceof Error ? e.message : t('bot.saveError')),
  })
  const name = bot.data ? bots.data?.find((b) => b.linkedId === bot.data)?.name : null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label={t('bot.triggerAria')}>
          <Bot />
          {bot.data ? t('bot.selected', { name: name ?? '…' }) : t('bot.choose')}
          {!bot.data ? <span className="size-2 rounded-full bg-amber-500" aria-hidden /> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div className="space-y-1">
          <p className="text-sm font-medium">{t('bot.title')}</p>
          <p className="text-xs text-muted-foreground">{t('bot.desc')}</p>
        </div>
        <BotSelect id="dream-bot" value={bot.data ?? null} onChange={(v) => save.mutate(v)} noneLabel={t('bot.noneLabel')} />
      </PopoverContent>
    </Popover>
  )
}
