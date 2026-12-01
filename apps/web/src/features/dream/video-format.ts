import type { DreamVideoFull } from '@aios/shared'

export const isVertical = (v: DreamVideoFull) =>
  v.platform === 'tiktok' || v.platform === 'instagram' || v.platform === 'douyin' || /\/shorts\//.test(v.url)

export function timeAgo(iso: string | null): string {
  if (!iso) return 'chưa rõ ngày'
  const d = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000))
  if (d < 1) return 'hôm nay'
  if (d < 30) return `${d} ngày trước`
  if (d < 365) return `${Math.floor(d / 30)} tháng trước`
  return `${Math.floor(d / 365)} năm trước`
}
