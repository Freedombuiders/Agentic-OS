// Định dạng số và thời gian cho lát cắt bán hàng.
// Tiền: 1.234.567đ (dấu chấm ngăn nghìn). Ngày: dd/MM/yyyy, giờ HH:mm.

/** Tiền VND đầy đủ. Luôn là số nguyên đồng nên không có phần thập phân. */
export function vnd(n: number | null | undefined): string {
  const v = Math.round(Number(n ?? 0))
  return `${new Intl.NumberFormat('vi-VN').format(v)}đ`
}

/** Rút gọn cho ô thống kê: 12,4 tr / 850 ng. */
export function vndShort(n: number | null | undefined): string {
  const v = Math.abs(Math.round(Number(n ?? 0)))
  const sign = Number(n ?? 0) < 0 ? '-' : ''
  if (v >= 1_000_000_000) return `${sign}${(v / 1_000_000_000).toFixed(1).replace('.', ',')} tỷ`
  if (v >= 1_000_000) return `${sign}${(v / 1_000_000).toFixed(1).replace('.', ',')} tr`
  if (v >= 1_000) return `${sign}${Math.round(v / 1_000)} ng`
  return `${sign}${v}đ`
}

const two = (n: number): string => String(n).padStart(2, '0')

export function dmy(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`
}

export function dmyHm(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${dmy(iso)} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** Đọc số người dùng gõ: bỏ dấu chấm/phẩy ngăn nghìn, trả số nguyên đồng. */
export function parseMoney(raw: string): number {
  const digits = raw.replace(/[^\d-]/g, '')
  const n = Number(digits)
  return Number.isFinite(n) ? Math.round(n) : 0
}

/** Đọc phần trăm: cho phép phần lẻ (3,5%). */
export function parsePercent(raw: string): number {
  const n = Number(raw.replace(',', '.').replace(/[^\d.]/g, ''))
  if (!Number.isFinite(n)) return 0
  return Math.min(100, Math.max(0, n))
}

/** Số ngày nợ → chuỗi ngắn để xếp cạnh số tiền. */
export function debtAgeLabel(days: number | null | undefined): string {
  if (days === null || days === undefined) return ''
  return `${days}`
}
