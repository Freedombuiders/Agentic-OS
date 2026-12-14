// API /api/kols (trang hồ sơ KOL) và các hàm tính thuần cho tab Growth.
import { useQuery } from '@tanstack/react-query'
import type { KolGrowthDto } from '@aios/shared'
import { api } from '@/lib/api'

export const kolGrowthKey = (id: string, days: number) => ['kol-growth', id, days] as const

export const useKolGrowth = (id: string | undefined, days: number, live: boolean) =>
  useQuery({
    queryKey: kolGrowthKey(id ?? '', days),
    queryFn: () => api<KolGrowthDto>(`/kols/${encodeURIComponent(id!)}/growth?days=${days}`),
    enabled: !!id,
    refetchInterval: live ? 60_000 : false,
    placeholderData: (prev) => prev,
  })

export const kolImageUrl = (id: string) => `/api/cast/${encodeURIComponent(id)}/image`

/** Thay đổi tương đối: 0.25 = +25%. Null khi không có gì để so. */
export function pctChange(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (cur == null || prev == null || prev === 0) return null
  return (cur - prev) / Math.abs(prev)
}

/** Người theo dõi đầu và cuối kỳ của một kênh. */
export function followerChange(series: { day: string; followers: number }[], current: number | null) {
  const start = series[0]?.followers ?? null
  const end = series.at(-1)?.followers ?? current
  const net = start !== null && end !== null ? end - start : null
  return { start, end, net, pct: start ? (net ?? 0) / start : null }
}

/** Tổng người theo dõi hiện tại và thay đổi trong kỳ, cộng mọi kênh. */
export function followerTotals(channels: KolGrowthDto['channels']) {
  let total = 0; let net = 0; let start = 0; let any = false; let anyNet = false
  for (const c of channels) {
    const ch = followerChange(c.series, c.followers)
    if (ch.end !== null) { total += ch.end; any = true }
    if (ch.net !== null && ch.start !== null) { net += ch.net; start += ch.start; anyNet = true }
  }
  return { total: any ? total : null, net: anyNet ? net : null, pct: anyNet && start > 0 ? net / start : null }
}

/** Tổng người theo dõi theo ngày (mỗi kênh giữ số gần nhất khi thiếu ngày). */
export function followerDailyTotal(channels: KolGrowthDto['channels']): number[] {
  const days = [...new Set(channels.flatMap((c) => c.series.map((p) => p.day)))].sort()
  const maps = channels.map((c) => new Map(c.series.map((p) => [p.day, p.followers])))
  const last: Array<number | null> = channels.map(() => null)
  return days.map((day) => maps.reduce((sum, m, i) => { const v = m.get(day); if (v !== undefined) last[i] = v; return sum + (last[i] ?? 0) }, 0))
}

/** N ngày cuối so với N ngày trước đó. */
export function momentum(values: number[], n = 7): number | null {
  if (values.length < n * 2) return null
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  return pctChange(sum(values.slice(-n)), sum(values.slice(-2 * n, -n)))
}

export type PostSortKey = 'views' | 'reach' | 'likes' | 'comments' | 'shares' | 'engagementRate'

/** Sắp xếp; giá trị thiếu luôn ở cuối. */
export function sortPosts<T extends Record<PostSortKey, number | null>>(posts: T[], key: PostSortKey, dir: 'asc' | 'desc'): T[] {
  const sign = dir === 'asc' ? 1 : -1
  return [...posts].sort((a, b) => {
    const av = a[key]; const bv = b[key]
    if (av === null && bv === null) return 0
    if (av === null) return 1
    if (bv === null) return -1
    return (av - bv) * sign
  })
}
