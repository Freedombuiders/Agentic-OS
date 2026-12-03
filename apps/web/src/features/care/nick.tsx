import type { ZaloAccount } from '@aios/shared'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { nickName, useConnectionMeta } from './nick-utils'
import { ZaloAvatar } from './zalo-avatar'

/** Avatar nick có chấm trạng thái kết nối ở góc. */
export function NickAvatar({ a, size = 44 }: { a: ZaloAccount; size?: number }) {
  const st = useConnectionMeta(a.connection)
  const dot = Math.max(10, Math.round(size * 0.26))
  return (
    <span className="relative inline-flex shrink-0">
      <ZaloAvatar src={a.avatar} name={nickName(a)} size={size} />
      <span className={cn('absolute right-0 bottom-0 rounded-full ring-2 ring-background', st.dot)} style={{ width: dot, height: dot }} aria-label={st.text} />
    </span>
  )
}

/** Thanh tiến độ "đã gửi hôm nay / trần". */
export function SendMeter({ a }: { a: ZaloAccount }) {
  const t = careI18n.useT()
  const pct = a.dailyCap > 0 ? Math.min(100, Math.round((a.sentToday / a.dailyCap) * 100)) : 0
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>{t('nick.sentToday')}</span>
        <span className="tabular-nums">{a.sentToday}/{a.dailyCap}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-zalo')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
