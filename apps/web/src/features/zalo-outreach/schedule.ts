import type { ZgGroupBroadcast } from '@aios/shared'
import { DOW } from './shared-ui'

/** "Hằng ngày 08:00, 20:00" · "Thứ 2, 4, 6 lúc 09:00" · "Một lần 14:30 03/12" · "Gửi ngay". */
export function scheduleSummary(b: Pick<ZgGroupBroadcast, 'scheduleKind' | 'runAt' | 'timesOfDay' | 'daysOfWeek'>): string {
  if (b.scheduleKind === 'now') return 'Gửi ngay'
  if (b.scheduleKind === 'once') {
    if (!b.runAt) return 'Một lần'
    const d = new Date(b.runAt)
    const p = (n: number) => String(n).padStart(2, '0')
    return `Một lần ${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`
  }
  const times = b.timesOfDay.join(', ')
  if (b.scheduleKind === 'daily') return `Hằng ngày ${times}`
  const days = [...b.daysOfWeek].sort((a, c) => (a || 7) - (c || 7)).map((d) => (d === 0 ? 'CN' : String(d + 1))).join(', ')
  return `${b.daysOfWeek.length === 1 && b.daysOfWeek[0] === 0 ? '' : 'Thứ '}${days} lúc ${times}`
}

export const dowLabel = (d: number) => DOW[d]

/** ISO → giá trị cho <input type="datetime-local">. */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
