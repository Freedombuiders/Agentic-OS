import type { DreamVideoFull } from '@aios/shared'
import { dreamI18n } from '@/i18n/dream'
import { getLocale, type Locale } from '@/lib/i18n'

export const isVertical = (v: DreamVideoFull) =>
  v.platform === 'tiktok' || v.platform === 'instagram' || v.platform === 'douyin' || /\/(shorts|reels?)\//i.test(v.url)

const intlLocale = (locale?: Locale) => ((locale ?? getLocale()) === 'en' ? 'en-US' : 'vi-VN')

export function timeAgo(iso: string | null, locale?: Locale): string {
  if (!iso) return dreamI18n.t('time.unknown', undefined, locale)
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime())
  const h = Math.floor(diffMs / 3_600_000)
  if (h < 1) return dreamI18n.t('time.today', undefined, locale)
  if (h < 24) return dreamI18n.t('time.hoursAgo', { n: h }, locale)
  const d = Math.floor(diffMs / 86_400_000)
  if (d < 30) return dreamI18n.t('time.daysAgo', { n: d }, locale)
  if (d < 365) return dreamI18n.t('time.monthsAgo', { n: Math.floor(d / 30) }, locale)
  return dreamI18n.t('time.yearsAgo', { n: Math.floor(d / 365) }, locale)
}

/** Video đăng trong vòng N ngày gần nhất (mặc định 3 ngày) được gắn nhãn Mới. */
export function isRecent(iso: string | null, maxDays = 3): boolean {
  if (!iso) return false
  const ms = new Date(iso).getTime()
  if (!Number.isFinite(ms)) return false
  const diff = Date.now() - ms
  return diff >= -3_600_000 && diff <= maxDays * 86_400_000
}

/** Ngày đăng ngắn gọn để hiển thị trên thẻ (vd. 04/12 hoặc Dec 4). */
export function fmtPostedDate(iso: string | null, locale?: Locale): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: '2-digit',
    month: (locale ?? getLocale()) === 'en' ? 'short' : '2-digit',
    ...(sameYear ? {} : { year: '2-digit' }),
  }).format(d)
}

/** Ngày đăng đầy đủ cho tooltip khi rê chuột. */
export function fmtFullDate(iso: string | null, locale?: Locale): string | undefined {
  if (!iso) return undefined
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return undefined
  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short' }).format(d)
}

/** Định dạng chuỗi YYYY-MM-DD gọn cho nút lọc ngày trên thanh công cụ. */
export function fmtShortYmd(ymd: string, locale?: Locale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return ymd
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: '2-digit',
    month: (locale ?? getLocale()) === 'en' ? 'short' : '2-digit',
    ...(sameYear ? {} : { year: '2-digit' }),
  }).format(d)
}

/** Ngày hôm nay dạng YYYY-MM-DD theo múi giờ máy người dùng. */
export function todayYmd(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
