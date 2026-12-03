import { useState, type CSSProperties } from 'react'
import { Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'

// Màu nền khi không có ảnh: cùng tên → cùng màu (như Zalo Web).
const COLORS = [
  'from-sky-400 to-blue-600',
  'from-orange-400 to-red-600',
  'from-fuchsia-400 to-purple-600',
  'from-teal-300 to-emerald-600',
  'from-amber-300 to-orange-500',
  'from-pink-400 to-rose-600',
  'from-indigo-400 to-violet-600',
] as const

function colorOf(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0
  return COLORS[Math.abs(h) % COLORS.length]
}

/** "Nguyễn Văn An" → "VA" (2 chữ cuối, như Zalo); nhóm → 2 ký tự đầu. */
function initialsOf(name: string, isGroup = false): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (isGroup) return parts[0].slice(0, 2).toUpperCase()
  const last = parts.at(-1)![0]
  const prev = parts.length > 1 ? parts.at(-2)![0] : ''
  return (prev + last).toUpperCase()
}

/** Avatar tròn kiểu Zalo: ảnh thật nếu có, không thì chữ cái trên nền màu; nhóm có huy hiệu. */
export function ZaloAvatar({
  src,
  name,
  size = 48,
  isGroup = false,
  online,
  collage,
  memberCount,
  className,
}: {
  src?: string | null
  name: string
  size?: number
  isGroup?: boolean
  online?: boolean
  /** Nhóm không đặt ảnh: ghép ảnh thành viên như Zalo. */
  collage?: string[]
  memberCount?: number | null
  className?: string
}) {
  const t = careI18n.useT()
  const [failed, setFailed] = useState<string | null>(null)
  const showImg = !!src && failed !== src
  const badge = Math.max(14, Math.round(size * 0.36))
  const pics = (collage ?? []).filter(Boolean).slice(0, 4)
  if (!showImg && isGroup && pics.length >= 2) return <Collage pics={pics} size={size} name={name} memberCount={memberCount} className={className} />
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: size, height: size }} title={name}>
      {showImg ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full rounded-full object-cover ring-1 ring-black/5"
          onError={() => setFailed(src)}
        />
      ) : (
        <span
          className={cn('flex size-full items-center justify-center rounded-full bg-linear-135 font-semibold text-white select-none', colorOf(name))}
          style={{ fontSize: Math.round(size * 0.36) }}
        >
          {initialsOf(name, isGroup)}
        </span>
      )}
      {isGroup ? (
        <span
          className="absolute -right-0.5 -bottom-0.5 flex items-center justify-center rounded-full bg-zalo text-white ring-2 ring-background"
          style={{ width: badge, height: badge }}
          aria-label={t('avatar.group')}
        >
          <Users style={{ width: badge * 0.6, height: badge * 0.6 }} strokeWidth={2.5} />
        </span>
      ) : online ? (
        <span className="absolute right-0 bottom-0 size-3 rounded-full bg-emerald-500 ring-2 ring-background" aria-label={t('avatar.active')} />
      ) : null}
    </span>
  )
}

function MiniPic({ src, px, style }: { src: string; px: number; style?: CSSProperties }) {
  const [bad, setBad] = useState(false)
  return bad ? (
    <span className="absolute rounded-full bg-muted ring-2 ring-background" style={{ width: px, height: px, ...style }} />
  ) : (
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBad(true)}
      className="absolute rounded-full object-cover ring-2 ring-background"
      style={{ width: px, height: px, ...style }}
    />
  )
}

/** Avatar nhóm ghép: 2 ảnh chéo nhau, 3–4 ảnh xếp ô; quá 4 người thì ô cuối là số thành viên. */
function Collage({ pics, size, name, memberCount, className }: { pics: string[]; size: number; name: string; memberCount?: number | null; className?: string }) {
  const showCount = (memberCount ?? 0) > 4 && pics.length >= 3
  const cells = showCount ? pics.slice(0, 3) : pics
  const two = cells.length === 2 && !showCount
  const px = Math.round(size * (two ? 0.62 : 0.5))
  const pos = two
    ? [{ left: 0, top: 0 }, { right: 0, bottom: 0 }]
    : [{ left: 0, top: 0 }, { right: 0, top: 0 }, { left: 0, bottom: 0 }, { right: 0, bottom: 0 }]
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: size, height: size }} title={name}>
      {cells.map((p, i) => <MiniPic key={i} src={p} px={px} style={pos[i]} />)}
      {showCount ? (
        <span
          className="absolute flex items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground ring-2 ring-background"
          style={{ width: px, height: px, right: 0, bottom: 0, fontSize: Math.max(8, Math.round(px * 0.38)) }}
        >
          {(memberCount ?? 0) > 99 ? '99+' : memberCount}
        </span>
      ) : null}
    </span>
  )
}
