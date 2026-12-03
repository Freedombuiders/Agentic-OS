// Định dạng số/tiền/ngày — port từ plugin 10X Tony Business Growth OS (ze, Fe, Nt, Ri, De, rt, Ot, Ne, _i…).
import { getLocale, intlLocale, type Locale } from '@/lib/i18n'
import { crmI18n } from '@/i18n/crm'

export const NOT_ENOUGH = 'Not enough data'

/** 1.234.567 ₫ (VI) / 1,234,567 ₫ (EN) */
export function money(v: number | null | undefined, empty?: string, locale: Locale = getLocale()): string {
  if (v == null || !Number.isFinite(v)) return empty ?? crmI18n.t('common.notEnoughData', undefined, locale)
  return `${Math.round(v).toLocaleString(intlLocale(locale))} ₫`
}

export function num(v: number | null | undefined, digits = 0, empty?: string, locale: Locale = getLocale()): string {
  if (v == null || !Number.isFinite(v)) return empty ?? crmI18n.t('common.notEnoughData', undefined, locale)
  return v.toLocaleString(intlLocale(locale), { minimumFractionDigits: 0, maximumFractionDigits: digits })
}

/** 0.125 → 12,5% (VI) / 12.5% (EN) */
export function pct(v: number | null | undefined, digits = 1, empty?: string, locale: Locale = getLocale()): string {
  if (v == null || !Number.isFinite(v)) return empty ?? crmI18n.t('common.notEnoughData', undefined, locale)
  return `${(v * 100).toLocaleString(intlLocale(locale), { maximumFractionDigits: digits })}%`
}

/** Đọc số tiền gõ tay: "3 tỷ", "150tr", "2.500.000", "1,5 triệu", "500k". null = trống, NaN = không hiểu. */
export function parseMoney(v: string | number | null | undefined): number | null {
  if (v == null) return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  let t = v.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[₫đ]|vnd|vnđ/g, '').trim()
  if (!t) return null
  let mul = 1
  const unit = /(tỷ|ty|tỉ|triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k)$/.exec(t)
  if (unit) {
    const u = unit[1]!
    mul = u.startsWith('t') && (u.includes('ỷ') || u === 'ty' || u === 'tỉ') ? 1e9 : /^(triệu|trieu|tr)$/.test(u) ? 1e6 : 1e3
    t = t.slice(0, unit.index).trim()
  }
  t = t.replace(/\s/g, '')
  const neg = t.startsWith('-')
  if (neg) t = t.slice(1)
  if (!/^[\d.,]+$/.test(t)) return NaN
  const dots = (t.match(/\./g) ?? []).length
  const commas = (t.match(/,/g) ?? []).length
  let s: string
  if (dots && commas) s = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if (commas) s = commas > 1 || /^\d{1,3},\d{3}$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.')
  else if (dots) s = dots > 1 || /^\d{1,3}\.\d{3}$/.test(t) ? t.replace(/\./g, '') : t
  else s = t
  const n = Number(s)
  return Number.isFinite(n) ? (neg ? -n : n) * mul : NaN
}

/** Hôm nay dạng YYYY-MM-DD (giờ máy). */
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const nowIso = () => new Date().toISOString()

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00`)
  d.setDate(d.getDate() + n)
  return today(d)
}

/** Ngày nằm trong [from, to] (chuỗi YYYY-MM-DD; trống = không giới hạn). */
export function inRange(v: string | null | undefined, from?: string, to?: string): boolean {
  if (!v) return false
  const d = v.slice(0, 10)
  return (!from || d >= from) && (!to || d <= to)
}

/** 2026-11-26 → 26/11/2026 (VI) / Nov 26, 2026 (EN) */
export function dateVi(v: string | null | undefined, locale: Locale = getLocale()): string {
  if (!v) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v)
  if (!m) return v
  if (locale === 'vi') return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString(intlLocale(locale), { month: 'short', day: 'numeric', year: 'numeric' })
}

export function dateTimeVi(v: string | null | undefined, locale: Locale = getLocale()): string {
  if (!v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return v
  return locale === 'vi'
    ? d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
    : d.toLocaleString(intlLocale(locale), { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** 75 → 01:15 */
export function mmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** Bỏ dấu, chữ thường, gộp khoảng trắng — để so khớp/tìm kiếm. */
export function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim()
}

/** Chuẩn hoá SĐT VN: chỉ số, 84… → 0… */
export function normPhone(s: string): string {
  let t = s.replace(/\D/g, '')
  if (t.startsWith('84') && t.length >= 11) t = '0' + t.slice(2)
  return t
}

/** Mã ngẫu nhiên cho phần tử con (milestone, quote…). */
export function uid(prefix = 'x'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Tên tệp an toàn. */
export function safeName(s: string, fallback = 'khong-ten'): string {
  return s.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80) || fallback
}

/** Giá trị nhiều lựa chọn lưu dạng chuỗi nối " + " (giống plugin). */
export const MULTI_SEP = ' + '
export function splitMulti(v: string | null | undefined): string[] {
  return (v ?? '').split(/\s*\+\s*/).map((x) => x.trim()).filter(Boolean)
}
export function joinMulti(items: string[]): string {
  return items.filter(Boolean).join(MULTI_SEP)
}

/** Tuổi từ năm sinh. */
export function ageOf(birthYear: number | null | undefined): number | null {
  return birthYear ? new Date().getFullYear() - birthYear : null
}
