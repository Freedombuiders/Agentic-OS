import type { ZgGroupBroadcast } from '@aios/shared'
import { zaloOutreachI18n } from '@/i18n/zalo-outreach'
import type { Locale } from '@/lib/i18n'
import { DOW_KEYS } from './shared-ui'

/** "Hằng ngày 08:00, 20:00" · "T2, T4, T6 lúc 09:00" · "Một lần 14:30 03/12" · "Gửi ngay". */
export function scheduleSummary(b: Pick<ZgGroupBroadcast, 'scheduleKind' | 'runAt' | 'timesOfDay' | 'daysOfWeek'>, locale?: Locale): string {
  if (b.scheduleKind === 'now') return zaloOutreachI18n.t('schedule.now', undefined, locale)
  if (b.scheduleKind === 'once') {
    if (!b.runAt) return zaloOutreachI18n.t('schedule.once', undefined, locale)
    const d = new Date(b.runAt)
    const p = (n: number) => String(n).padStart(2, '0')
    return zaloOutreachI18n.t('schedule.onceAt', {
      time: `${p(d.getHours())}:${p(d.getMinutes())}`,
      date: `${p(d.getDate())}/${p(d.getMonth() + 1)}`,
    }, locale)
  }
  const times = b.timesOfDay.join(', ')
  if (b.scheduleKind === 'daily') return zaloOutreachI18n.t('schedule.dailyAt', { times }, locale)
  const days = [...b.daysOfWeek].sort((a, c) => (a || 7) - (c || 7)).map((d) => dowLabel(d, locale)).join(', ')
  return zaloOutreachI18n.t('schedule.weeklyAt', { days, times }, locale)
}

export const dowLabel = (d: number, locale?: Locale) => {
  const k = DOW_KEYS[d]
  return k ? zaloOutreachI18n.t(k, undefined, locale) : String(d)
}

/** ISO → giá trị cho <input type="datetime-local">. */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
