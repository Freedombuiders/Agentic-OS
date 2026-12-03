import { useState } from 'react'
import { cn } from '@/lib/utils'

export function ServiceLogo({ domain, color, name, size = 40, className }: { domain?: string; color?: string; name: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  const showImg = !!domain && !failed
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white font-semibold text-white', className)}
      style={{ width: size, height: size, fontSize: size * 0.42, ...(showImg ? {} : { background: color || '#64748b', borderColor: 'transparent' }) }}
      aria-hidden
    >
      {showImg ? (
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain!)}&sz=64`}
          alt=""
          width={size * 0.64}
          height={size * 0.64}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        (name.trim()[0] ?? '?').toUpperCase()
      )}
    </span>
  )
}
