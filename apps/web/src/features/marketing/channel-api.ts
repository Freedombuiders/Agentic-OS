// Số liệu kênh: bảng điều khiển, bảng bài theo mốc, đường cong của bài, Analyst.
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ChannelCurve, ChannelDashboard, ChannelInsight, ChannelPosts } from '@aios/shared'
import { api } from '@/lib/api'
import type { Locale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { useChannels } from './marketing-api'

export type Milestone = '24h' | '7d' | '28d' | 'latest'
export const MILESTONES: Array<[Milestone, string]> = [['24h', '24 hours'], ['7d', '7 days'], ['28d', '28 days'], ['latest', 'Latest']]
export const milestoneLabel = (m: Milestone, locale?: Locale) => marketingI18n.t(`milestone.${m}`, undefined, locale)

/** Nút 7/30/90 của trang -> số ngày của API kênh (7, 28, 90). */
export const dashDays = (d: number): 7 | 28 | 90 => (d <= 7 ? 7 : d >= 90 ? 90 : 28)
export const dayLabel = (d: number, locale?: Locale) => marketingI18n.t('common.daysCount', { n: dashDays(d) }, locale)

const qs = (p: Record<string, string | number>) => new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString()

export const useChannelDashboard = (channelId: string | undefined, days: number) =>
  useQuery({
    queryKey: ['mkt', 'chan-dash', channelId, dashDays(days)],
    queryFn: () => api<ChannelDashboard>(`/marketing/channel/dashboard?${qs({ channelId: channelId!, days: dashDays(days) })}`),
    enabled: !!channelId,
  })

export const useChannelPosts = (channelId: string | undefined, days: number, milestone: Milestone) =>
  useQuery({
    queryKey: ['mkt', 'chan-posts', channelId, dashDays(days), milestone],
    queryFn: () => api<ChannelPosts>(`/marketing/channel/posts?${qs({ channelId: channelId!, days: dashDays(days), milestone })}`),
    enabled: !!channelId,
  })

export const postsCsvUrl = (channelId: string, days: number, milestone: Milestone) =>
  `/api/marketing/channel/posts.csv?${qs({ channelId, days: dashDays(days), milestone })}`

export const usePostCurve = (postId: string | undefined) =>
  useQuery({
    queryKey: ['mkt', 'chan-curve', postId],
    queryFn: () => api<ChannelCurve>(`/marketing/channel/posts/${encodeURIComponent(postId!)}/curve`),
    enabled: !!postId,
    retry: false,
  })

export function useRunAnalyst(channelId: string, days: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<ChannelInsight>('/marketing/channel/analyst', { method: 'POST', body: JSON.stringify({ channelId, days: dashDays(days) }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['mkt', 'chan-dash', channelId] }),
  })
}

/** Kênh đang bật + số theo dõi/số bài đã đo (lấy từ dashboard 28 ngày) cho dải kênh và để chọn kênh mặc định. */
export function useChannelStrip() {
  const channels = useChannels()
  const list = (channels.data ?? []).filter((c) => c.enabled)
  const dash = useQueries({
    queries: list.map((c) => ({
      queryKey: ['mkt', 'chan-dash', c.id, 28],
      queryFn: () => api<ChannelDashboard>(`/marketing/channel/dashboard?${qs({ channelId: c.id, days: 28 })}`),
      staleTime: 60_000,
    })),
  })
  const items = list.map((c, i) => {
    const d = dash[i]?.data ?? null
    return { channel: c, followers: d?.page.followers ?? null, measured: d?.coverage.measuredPosts ?? 0, posts: d?.posts ?? 0, loading: dash[i]?.isPending ?? false }
  })
  const loading = channels.isPending || items.some((x) => x.loading)
  const best = [...items].sort((a, b) => b.measured - a.measured || b.posts - a.posts)[0]?.channel.id ?? ''
  return { items, loading, best }
}
