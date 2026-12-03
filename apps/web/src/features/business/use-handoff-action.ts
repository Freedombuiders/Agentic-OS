import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { BmcHandoffBody } from '@aios/shared'
import { businessI18n } from '@/i18n/business'
import { ApiError } from '@/lib/api'
import { chatHref, useHandoff } from './business-api'

/** Giao việc cho bot BMC kèm thông báo; thành công thì có nút mở thẳng luồng chat. */
export function useHandoffAction() {
  const t = businessI18n.useT()
  const navigate = useNavigate()
  const m = useHandoff()
  async function run(body: BmcHandoffBody) {
    try {
      const task = await m.mutateAsync(body)
      toast.success(t('bot.sent', { bot: task.botName }), task.thread ? { action: { label: t('bot.sentOpen'), onClick: () => navigate(chatHref(task)) } } : undefined)
      return task
    } catch (err) {
      toast.error(err instanceof ApiError && err.status === 409 ? t('bot.noBotForHandoff') : err instanceof Error ? err.message : String(err))
      return null
    }
  }
  return { run, pending: m.isPending }
}
