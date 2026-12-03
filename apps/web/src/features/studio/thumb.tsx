import { useState } from 'react'
import { Clapperboard } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Ảnh xem trước của mẫu; không có ảnh (preset Talking Head Editor, ảnh chưa cắt) thì hiện ô màu kèm tên. */
export function Thumb({ src, name, className, compact }: { src: string; name: string; className?: string; compact?: boolean }) {
  const [bad, setBad] = useState(false)
  if (bad) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-primary/25 via-primary/10 to-muted p-2 text-center', className)}>
        <Clapperboard className={cn('text-primary', compact ? 'size-4' : 'size-6')} />
        {compact ? null : <span className="line-clamp-2 text-xs font-medium text-foreground/80">{name}</span>}
      </div>
    )
  }
  return <img src={src} alt="" loading="lazy" onError={() => setBad(true)} className={cn('object-cover', className)} />
}

/**
 * Ảnh mẫu, có video demo thì phát câm, lặp khi `play` (rê chuột vào thẻ). Chỉ gắn <video> lúc phát để 143 thẻ
 * không cùng tải video; video lỗi (mất mạng, chưa tải demo) thì giữ ảnh.
 */
export function Preview({ src, video, name, play, className }: { src: string; video: string | null; name: string; play: boolean; className?: string }) {
  const [bad, setBad] = useState(false)
  return (
    <div className={cn('relative', className)}>
      <Thumb src={src} name={name} className="size-full" />
      {video && play && !bad ? (
        <video src={video} autoPlay muted loop playsInline preload="auto" onError={() => setBad(true)} className="absolute inset-0 size-full object-cover" />
      ) : null}
    </div>
  )
}
