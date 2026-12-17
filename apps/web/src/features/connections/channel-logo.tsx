import { Globe } from 'lucide-react'
import { siFacebook, siInstagram, siMeta, siThreads, siTiktok, siX, siYoutube, siZalo } from 'simple-icons'
import linkedin from '@/features/hub/logos/linkedin.svg'
import flow from './flow.png'

const icons: Record<string, { path: string; hex: string }> = {
  zalo: siZalo, youtube: siYoutube, facebook: siFacebook, instagram: siInstagram,
  metaads: siMeta, tiktok: siTiktok, threads: siThreads, twitter: siX, x: siX,
}

function Mark({ channel }: { channel: string }) {
  if (channel === 'flow' || channel === 'linkedin') {
    return <img src={channel === 'flow' ? flow : linkedin} alt="" className={channel === 'flow' ? 'size-full' : 'size-5'} />
  }
  if (channel === 'gmail') {
    return (
      <svg viewBox="0 0 24 18" width="22">
        <path fill="#4285F4" d="M0 3h5v15H2a2 2 0 0 1-2-2Z" />
        <path fill="#34A853" d="M19 3h5v13a2 2 0 0 1-2 2h-3Z" />
        <path fill="#EA4335" d="M5 1.5 12 6.75 19 1.5v6.25L12 13 5 7.75Z" />
        <path fill="#C5221F" d="M0 4V2.75C0 .5 2.5-.75 4 .75l1 .75v6.25Z" />
        <path fill="#FBBC04" d="M24 4V2.75C24 .5 21.5-.75 20 .75l-1 .75v6.25Z" />
      </svg>
    )
  }
  if (channel === 'googleads') {
    return (
      <svg viewBox="0 0 24 24" width="22">
        <path d="M4 19 12 5" stroke="#FBBC04" strokeWidth="8" strokeLinecap="round" />
        <path d="M12 5 20 19" stroke="#4285F4" strokeWidth="8" strokeLinecap="round" />
        <circle cx="4" cy="19" r="4" fill="#34A853" />
      </svg>
    )
  }
  const icon = icons[channel]
  if (!icon?.path) return <Globe className="size-5 text-slate-500" />
  return <svg width="22" viewBox="0 0 24 24"><path fill={`#${icon.hex}`} d={icon.path} /></svg>
}

export function ChannelLogo({ id }: { id: string }) {
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border bg-white">
      <Mark channel={id.replace(/^composio:/, '')} />
    </span>
  )
}
