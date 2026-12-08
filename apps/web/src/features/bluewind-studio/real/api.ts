// [BW] Dữ liệu thật cho Thư viện video, Radar đối thủ, KOL AI (server: apps/server/src/bluewind/showcase.ts).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export interface LibraryItem {
  id: string
  title: string
  concept?: string
  date?: string
  batch?: string
  conceptGroup?: string
  product?: string
  color?: string
  durationS?: number
  hook?: string
  source?: { title?: string; url?: string; channel?: string; views?: number | null; platform?: string } | null
  credits?: number | null
  kol?: string | null
  qc?: string
  team?: string[]
  tags?: string[]
  status?: 'cho-duyet' | 'da-duyet' | 'da-dang'
  folder: string
  file: string
  fileNosub: string | null
  srt: string | null
  poster: string | null
}

export interface KolImage { file: string; label: string; desc?: string }
export interface Kol {
  id: string
  name: string
  nickname?: string
  tagline?: string
  age?: number
  height?: string
  city?: string
  job?: string
  zodiac?: string
  bio?: string
  personality?: string[]
  style?: string
  voice?: string
  catchphrases?: string[]
  contentPillars?: string[]
  do?: string[]
  dont?: string[]
  palette?: string[]
  appearanceLock?: string
  portrait?: string
  angles?: KolImage[]
  outfits?: KolImage[]
  scenes?: KolImage[]
  poses?: KolImage[]
  videos?: string[]
  status?: 'nhap' | 'san-sang'
  createdAt?: string
  folder?: string
  planned?: { angles: KolImage[]; outfits: KolImage[]; scenes: KolImage[]; poses: KolImage[] }
}

export type RemakeStatus = 'de-xuat' | 'da-duyet' | 'dang-san-xuat' | 'xong' | 'bo'
export interface Remake {
  id: string
  createdAt: string
  updatedAt: string
  status: RemakeStatus
  source: { videoId?: string; url: string; title: string; channel: string; platform?: string; views?: number | null; ratio?: number | null; thumbnail?: string | null }
  whyWin: string
  concept: string
  hook: string
  script: string
  kol?: string | null
  durationS?: number | null
  scores?: { viral?: number; conversion?: number } | null
  libraryId?: string | null
  note?: string
  by?: string
}

export interface RadarChannel { id: string; platform: string; handle: string; name: string; url: string; group: string | null; followers: number | null; medianViews: number | null; lastScanAt: string | null; lastError: string | null; videos: number; outliers: number; bestRatio: number | null }
export interface RadarVideo { id: string; channelId: string; channelName: string; group: string | null; platform: string; title: string; url: string; thumb: string | null; postedAt: string | null; views: number | null; likes: number | null; comments: number | null; ratio: number | null; median: number | null; remakeId: string | null; remakeStatus: RemakeStatus | null }
export interface RadarData {
  channels: RadarChannel[]
  videos: RadarVideo[]
  lastRun: { id: number; trigger: string; startedAt: string; finishedAt: string | null; status: string } | null
  schedule: { enabled: boolean; time: string }
  counts: { channels: number; videos: number; winners: number; remakes: number; approved: number; produced: number }
}

export const media = (p?: string | null) => (p ? `/api/bluewind/showcase/media?p=${encodeURIComponent(p)}` : undefined)

export const useLibrary = () => useQuery({ queryKey: ['bw-library'], queryFn: () => api<{ items: LibraryItem[] }>('/bluewind/showcase/library'), refetchInterval: 60_000 })
export const useKols = () => useQuery({ queryKey: ['bw-kols'], queryFn: () => api<{ kols: Kol[] }>('/bluewind/showcase/kols'), refetchInterval: 30_000 })
export const useRadar = () => useQuery({ queryKey: ['bw-radar'], queryFn: () => api<RadarData>('/bluewind/showcase/radar'), refetchInterval: 20_000 })
export const useRemakes = () => useQuery({ queryKey: ['bw-remakes'], queryFn: () => api<{ remakes: Remake[]; routines: { research?: string | null; produce?: string | null } }>('/bluewind/showcase/remakes'), refetchInterval: 20_000 })

export function useRemakeStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; status: RemakeStatus }) => api<{ remake: Remake; started: boolean }>(`/bluewind/showcase/remakes/${v.id}`, { method: 'PATCH', body: JSON.stringify({ status: v.status }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bw-remakes'] }); qc.invalidateQueries({ queryKey: ['bw-radar'] }) },
  })
}

export function useScanNow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ runId: number; alreadyRunning: boolean }>('/dream/scan', { method: 'POST', body: '{}' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bw-radar'] }),
  })
}

export const GROUP_ORDER = ['Thương hiệu giày VN', 'TikTok Shop & KOC', 'Quốc tế retro']
export const GROUP_EN: Record<string, string> = { 'Thương hiệu giày VN': 'Vietnamese shoe brands', 'TikTok Shop & KOC': 'TikTok Shop & creators', 'Quốc tế retro': 'International retro' }
export const GROUP_COLOR: Record<string, string> = { 'Thương hiệu giày VN': '#C7808E', 'TikTok Shop & KOC': '#C2862A', 'Quốc tế retro': '#3F8A59' }
