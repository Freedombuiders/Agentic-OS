import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { BotSelect } from '@/features/care/bot-select'
import { useGenbotBots } from '@/features/genbot/bots-api'
import { studioApi } from './dream-api'

/** Nút "Bot AI" ở đầu trang Dream 100: chọn bot GenBot làm mọi việc AI (phân tích, hook, kịch bản). */
export function DreamBotPicker() {
  const qc = useQueryClient()
  const bot = useQuery({ queryKey: ['dream', 'bot'], queryFn: studioApi.bot })
  const bots = useGenbotBots()
  const save = useMutation({
    mutationFn: studioApi.saveBot,
    onSuccess: (id) => qc.setQueryData(['dream', 'bot'], id),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Không lưu được bot.'),
  })
  const name = bot.data ? bots.data?.find((b) => b.linkedId === bot.data)?.name : null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Chọn bot AI cho Dream 100">
          <Bot />
          {bot.data ? `Bot AI: ${name ?? '…'}` : 'Chọn bot AI'}
          {!bot.data ? <span className="size-2 rounded-full bg-amber-500" aria-hidden /> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div className="space-y-1">
          <p className="text-sm font-medium">Bot AI cho Dream 100</p>
          <p className="text-xs text-muted-foreground">
            Bot GenBot này phân tích video, đề xuất góc khai thác, sinh hook và viết kịch bản. Nên chọn bot riêng cho nội dung, không dùng chung bot chăm sóc khách.
          </p>
        </div>
        <BotSelect id="dream-bot" value={bot.data ?? null} onChange={(v) => save.mutate(v)} noneLabel="Chưa chọn (dùng bot vai trò Nội dung nếu có)" />
      </PopoverContent>
    </Popover>
  )
}
