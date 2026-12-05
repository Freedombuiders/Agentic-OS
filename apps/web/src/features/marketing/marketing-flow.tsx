import { Link, useLocation } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { marketingI18n } from '@/i18n/marketing'

const STEPS = [
  { to: '/brands', labelKey: 'flow.brandSetup', matches: ['/brands', '/marketing/setup', '/marketing/channels', '/channels'] },
  { to: '/dream', labelKey: 'flow.researchIdeas', matches: ['/dream', '/experts'] },
  { to: '/marketing/video', labelKey: 'flow.videoPrep', matches: ['/marketing/video'] },
  { to: '/content', labelKey: 'flow.content', matches: ['/content'] },
  { to: '/social', labelKey: 'flow.publishMeasure', matches: ['/social', '/marketing/ads'] },
  { to: '/marketing/learn', labelKey: 'flow.learn', matches: ['/marketing/learn'] },
] as const

export function MarketingFlow() {
  const t = marketingI18n.useT()
  const { pathname } = useLocation()
  if (!STEPS.some((s) => (s.matches as readonly string[]).includes(pathname))) return null
  return <nav aria-label={t('flow.navAria')} className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-1 border-b bg-card/60 px-3 py-1 lg:px-5">
    {STEPS.map((s, i) => <div className="flex items-center gap-1" key={s.to}>{i > 0 && <ArrowRight aria-hidden className="size-3 text-muted-foreground" />}<Link to={s.to} aria-current={(s.matches as readonly string[]).includes(pathname) ? 'step' : undefined} className={`flex min-h-7 items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring ${(s.matches as readonly string[]).includes(pathname) ? 'bg-tint font-semibold text-tint-foreground' : 'text-muted-foreground'}`}><span className="tabular-nums opacity-70">{i + 1}</span>{t(s.labelKey)}</Link></div>)}
  </nav>
}
