// Định dạng số và ngày cho màn thẻ liệu trình. Tiền: 1.234.567đ. Ngày: dd/MM/yyyy.
const VN = 'vi-VN'

/** Tiền VND, luôn số nguyên. */
export function money(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return `${Math.round(v).toLocaleString(VN)}đ`
}

/** Tiền rút gọn cho con số chủ đạo: 6,0 tr / 1,2 tỷ. */
export function moneyShort(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  const n = Math.round(v)
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toLocaleString(VN, { maximumFractionDigits: 1 })} tỷ`
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toLocaleString(VN, { maximumFractionDigits: 1 })} tr`
  return money(n)
}

function parse(v: string | null | undefined): Date | null {
  if (!v) return null
  const s = /\d{4}-\d{2}-\d{2} \d{2}:/.test(v) ? `${v.replace(' ', 'T')}Z` : v
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

export function dateVi(v: string | null | undefined): string {
  const d = parse(v)
  if (!d) return '—'
  return d.toLocaleDateString(VN, { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function dateTimeVi(v: string | null | undefined): string {
  const d = parse(v)
  if (!d) return '—'
  return `${dateVi(v)} ${d.toLocaleTimeString(VN, { hour: '2-digit', minute: '2-digit' })}`
}

/** Số ngày từ mốc tới hôm nay, âm nghĩa là còn ở tương lai. */
export function daysSince(v: string | null | undefined): number | null {
  const d = parse(v)
  if (!d) return null
  return Math.floor((Date.now() - d.getTime()) / 86_400_000)
}

export const num = (v: number | null | undefined): string =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : v.toLocaleString(VN)
