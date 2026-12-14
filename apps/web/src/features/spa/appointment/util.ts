// Tiện ích thời gian cho màn Lịch hẹn. Server luôn trả ISO 8601 có offset +07:00
// nên cắt chuỗi là đọc đúng giờ Việt Nam, không phụ thuộc múi giờ của máy người dùng.

/** `2026-12-08T09:30:00+07:00` → `09:30`. */
export const hhmm = (iso: string): string => iso.slice(11, 16)

/** `2026-12-08T09:30:00+07:00` → `2026-12-08`. */
export const dayOf = (iso: string): string => iso.slice(0, 10)

/** `2026-12-08` → `08/12/2026`. */
export const ddmmyyyy = (date: string): string => {
  const [y, m, d] = date.split('-')
  return y && m && d ? `${d}/${m}/${y}` : date
}

/** Phút tính từ 00:00 của một mốc ISO. */
export const minuteOfDay = (iso: string): number => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16))

/** 540 → `09:00`. */
export const fromMinute = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function todayVn(): string {
  const now = new Date()
  const vn = new Date(now.getTime() + (7 * 60 + now.getTimezoneOffset()) * 60_000)
  return `${vn.getFullYear()}-${String(vn.getMonth() + 1).padStart(2, '0')}-${String(vn.getDate()).padStart(2, '0')}`
}

/** Cộng/trừ ngày trên chuỗi YYYY-MM-DD, không đụng tới múi giờ. */
export function shiftDay(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1))
  t.setUTCDate(t.getUTCDate() + days)
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

/** Ghép ngày + giờ của ô nhập thành ISO +07:00 để gửi lên server. */
export const toIsoVn = (date: string, time: string): string => `${date}T${time.length === 5 ? `${time}:00` : time}+07:00`

/** Tên khách để hiện trên thẻ lịch: hồ sơ → khách lẻ → gạch ngang. */
export function displayName(a: { customer_name?: string | null; walkin_name?: string | null }, fallback: string): string {
  return a.customer_name || a.walkin_name || fallback
}
