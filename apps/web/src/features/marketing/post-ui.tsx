import { useMemo } from 'react'
import type { MktPost } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Play } from 'lucide-react'
import { siFacebook, siInstagram, siThreads, siTiktok, siYoutube, siZalo } from 'simple-icons'
import linkedinLogo from '@/features/hub/logos/linkedin.svg'
import type { Locale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { platformName, postStatusLabel, useChannels } from './marketing-api'

export const STATUS_CLASS: Record<string, string> = {
  published: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  scheduled: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  publishing: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  partial: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  failed: 'bg-destructive/15 text-destructive',
  missed: 'bg-destructive/15 text-destructive',
  draft: 'bg-muted text-muted-foreground',
  cancelled: 'bg-muted text-muted-foreground',
}

export const postTime = (p: MktPost) => p.scheduledAt ?? p.publishedAt

export function StatusPill({ status }: { status: string }) {
  marketingI18n.useT()
  return <Badge className={STATUS_CLASS[status] ?? ''}>{postStatusLabel(status)}</Badge>
}

// Mỗi kênh một màu cố định (theo thứ tự id) để nhìn lịch biết ngay bài của Page nào.
export const CH_COLORS = [
  { bar: 'border-l-blue-500', dot: 'bg-blue-500', tint: 'bg-blue-500/10' },
  { bar: 'border-l-orange-500', dot: 'bg-orange-500', tint: 'bg-orange-500/10' },
  { bar: 'border-l-emerald-500', dot: 'bg-emerald-500', tint: 'bg-emerald-500/10' },
  { bar: 'border-l-fuchsia-500', dot: 'bg-fuchsia-500', tint: 'bg-fuchsia-500/10' },
  { bar: 'border-l-amber-500', dot: 'bg-amber-500', tint: 'bg-amber-500/10' },
  { bar: 'border-l-cyan-500', dot: 'bg-cyan-500', tint: 'bg-cyan-500/10' },
  { bar: 'border-l-rose-500', dot: 'bg-rose-500', tint: 'bg-rose-500/10' },
  { bar: 'border-l-violet-500', dot: 'bg-violet-500', tint: 'bg-violet-500/10' },
]
const PLATFORM_ICON: Record<string, { path: string; fill?: string }> = {
  facebook: { path: siFacebook.path, fill: `#${siFacebook.hex}` },
  instagram: { path: siInstagram.path, fill: `#${siInstagram.hex}` },
  youtube: { path: siYoutube.path, fill: `#${siYoutube.hex}` },
  tiktok: { path: siTiktok.path },
  threads: { path: siThreads.path },
  zalo: { path: siZalo.path, fill: `#${siZalo.hex}` },
}

export interface ChMeta { name: string; avatarUrl: string | null; color: (typeof CH_COLORS)[number] }
export type ChMap = (p: MktPost) => ChMeta
export interface ChEntry { id: string; platform: string; meta: ChMeta }

export function useChMap(): { meta: ChMap; list: ChEntry[] } {
  const channels = useChannels()
  return useMemo(() => {
    const all = [...(channels.data ?? [])].sort((a, b) => a.id.localeCompare(b.id))
    const byId = new Map<string, ChEntry>()
    all.forEach((c, i) => byId.set(c.id, { id: c.id, platform: c.platform, meta: { name: c.label || c.name, avatarUrl: c.avatarUrl ?? null, color: CH_COLORS[i % CH_COLORS.length] } }))
    return {
      meta: (p) => byId.get(p.channelId)?.meta ?? { name: p.channelName, avatarUrl: null, color: CH_COLORS[0] },
      list: all.filter((c) => c.enabled).map((c) => byId.get(c.id)!),
    }
  }, [channels.data])
}

export function PlatformBadge({ platform }: { platform: string }) {
  marketingI18n.useT()
  const name = platformName(platform)
  const icon = PLATFORM_ICON[platform]
  if (icon) {
    return (
      <span title={name} aria-label={name} className="inline-flex size-4 shrink-0 items-center justify-center">
        <svg viewBox="0 0 24 24" className="size-3.5 text-foreground" aria-hidden>
          <path d={icon.path} fill={icon.fill ?? 'currentColor'} />
        </svg>
      </span>
    )
  }
  if (platform === 'linkedin') {
    return (
      <span title={name} aria-label={name} className="inline-flex size-4 shrink-0 items-center justify-center">
        <img src={linkedinLogo} alt="" aria-hidden className="size-3.5 object-contain" />
      </span>
    )
  }
  return <span title={name} className="shrink-0 rounded bg-muted px-1 text-[9px] font-semibold leading-4 text-muted-foreground">{name.slice(0, 2).toUpperCase()}</span>
}

export function postTitle(text: string, locale?: Locale): string {
  const line = text.split('\n').map((l) => l.trim()).find(Boolean)
  return line || marketingI18n.t('common.noContent', undefined, locale)
}
export function postBody(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  return lines.slice(1).join(' ')
}
export const displayTitle = (p: MktPost, locale?: Locale) => p.title?.trim() || postTitle(p.text, locale)

export const POST_TYPE_LABEL: Record<string, string> = {
  video: 'Video', reel: 'Reel', photo: 'Photo', text: 'Text', carousel: 'Carousel', post: 'Post',
}
const POST_TYPE_KEYS = new Set(['video', 'reel', 'photo', 'text', 'carousel', 'post', 'link', 'album'])
export const postTypeLabel = (type: string, locale?: Locale) =>
  POST_TYPE_KEYS.has(type)
    ? marketingI18n.t(`postType.${type}` as `postType.video`, undefined, locale)
    : type
export const isVideoPost = (p: MktPost) =>
  isVerticalPost(p) || p.postType === 'video' || /\/(reel|reels|videos?|watch)\b/.test(p.permalink ?? '')

/** Link công khai của bài để nhúng (Facebook). Bài Page cũ có dạng <pageId>_<postId>. */
export function fbHref(p: MktPost): string | null {
  if (p.platform !== 'facebook' || !p.permalink) return null
  const m = p.permalink.match(/^https:\/\/www\.facebook\.com\/(\d+)_(\d+)\/?$/)
  return m ? `https://www.facebook.com/${m[1]}/posts/${m[2]}` : p.permalink
}
export function fbEmbedSrc(p: MktPost, width: number): string | null {
  const href = fbHref(p)
  if (!href) return null
  const e = encodeURIComponent(href)
  return isVideoPost(p)
    ? `https://www.facebook.com/plugins/video.php?href=${e}&show_text=false&width=${width}&height=${Math.round(width * (isVerticalPost(p) ? 16 / 9 : 9 / 16))}`
    : `https://www.facebook.com/plugins/post.php?href=${e}&show_text=true&width=${width}`
}

/** Video dọc (9:16): server báo isVertical, hoặc là Reel. */
export const isVerticalPost = (p: MktPost) => p.isVertical || p.postType === 'reel' || /\/(reels?|shorts)\//i.test(p.permalink ?? '')

export const GRADE_CLASS: Record<string, string> = {
  A: 'bg-emerald-600 text-white',
  B: 'bg-zinc-600/85 text-white',
  C: 'bg-red-600 text-white',
}
export function GradeBadge({ grade, className = '' }: { grade: 'A' | 'B' | 'C' | null | undefined; className?: string }) {
  const t = marketingI18n.useT()
  if (!grade) return null
  return <span title={t('grade.title', { grade })} className={`rounded px-1.5 text-[11px] font-bold leading-5 ${GRADE_CLASS[grade]} ${className}`}>{grade}</span>
}

export const VERDICT_LABEL: Record<string, string> = { dat: 'Passed', 'can-sua': 'Needs fixes', 'chua-kiem': 'Not checked' }
const VERDICT_KEYS = new Set(['dat', 'can-sua', 'chua-kiem'])
export const verdictLabel = (verdict: string, locale?: Locale) =>
  VERDICT_KEYS.has(verdict)
    ? marketingI18n.t(`verdict.${verdict}` as `verdict.dat`, undefined, locale)
    : verdict
export const VERDICT_CLASS: Record<string, string> = {
  dat: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  'can-sua': 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  'chua-kiem': 'bg-muted text-muted-foreground',
}
export const VERDICT_DOT: Record<string, string> = { dat: 'bg-emerald-500', 'can-sua': 'bg-amber-500', 'chua-kiem': 'bg-zinc-400' }
export const verdictOf = (p: MktPost) => p.analysis?.verdict ?? 'chua-kiem'
export function VerdictBadge({ verdict }: { verdict: string }) {
  marketingI18n.useT()
  return <Badge className={VERDICT_CLASS[verdict] ?? ''}>{verdictLabel(verdict)}</Badge>
}

/** Ảnh bìa nhỏ có kích thước cố định (dùng ở lịch và Kiểm duyệt). Không có ảnh thì ô màu theo Page. */
export function MiniThumb({ p, tint, className = 'w-12' }: { p: MktPost; tint: string; className?: string }) {
  const v = isVerticalPost(p)
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-[8px] ${v ? 'aspect-[9/16]' : isVideoPost(p) ? 'aspect-video' : 'aspect-[4/5]'} ${p.thumbnailUrl ? 'bg-black' : tint} ${className}`}>
      {p.thumbnailUrl ? <img src={p.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" /> : null}
      {isVideoPost(p) && !p.thumbnailUrl ? <Play className="absolute inset-0 m-auto size-4 fill-current text-foreground/40" /> : null}
    </span>
  )
}
