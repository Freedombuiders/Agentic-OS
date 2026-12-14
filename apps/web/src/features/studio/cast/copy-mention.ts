import { toast } from 'sonner'
import type { studioI18n } from '@/i18n/studio'

/** Chép mã @ để dán vào chat bot GenBot (bot gọi ref_resolve để lấy đúng thứ đã lưu). */
export async function copyMention(mention: string, t: ReturnType<typeof studioI18n.useT>) {
  try { await navigator.clipboard.writeText(mention); toast.success(t('refs.copied', { m: mention })) } catch { toast.error(t('cast.copyFailed')) }
}
