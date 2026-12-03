import { Link, useLocation } from 'react-router'
import { ArrowRight } from 'lucide-react'

const STEPS = [
  { to: '/marketing/setup', label: 'Thiết lập nguồn', matches: ['/marketing/setup', '/marketing/channels'] },
  { to: '/dream', label: 'Nghiên cứu & ý tưởng', matches: ['/dream', '/experts'] },
  { to: '/marketing/video', label: 'Chuẩn bị video', matches: ['/marketing/video'] },
  { to: '/content', label: 'Kho nội dung', matches: ['/content'] },
  { to: '/social', label: 'Đăng & đo lường', matches: ['/social', '/marketing/ads'] },
  { to: '/marketing/learn', label: 'Học lại', matches: ['/marketing/learn'] },
]
export function MarketingFlow() {
  const { pathname } = useLocation()
  if (!STEPS.some((s) => s.matches.includes(pathname))) return null
  return <nav aria-label="Luồng làm việc Marketing" className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-2 border-b bg-muted/20 px-4 py-2.5 lg:px-6">
    {STEPS.map((s, i) => <div className="flex items-center gap-1" key={s.to}>{i > 0 && <ArrowRight aria-hidden className="size-3 text-muted-foreground" />}<Link to={s.to} aria-current={s.matches.includes(pathname) ? 'step' : undefined} className={`flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring ${s.matches.includes(pathname) ? 'bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground'}`}><span className="tabular-nums opacity-70">{i + 1}</span>{s.label}</Link></div>)}
  </nav>
}
