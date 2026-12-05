import { ArrowDown, ArrowRight, Bot, CheckCircle2, CircleAlert, Radio, Send, ShieldCheck } from 'lucide-react'
import type { PublishRequest, PublishTarget } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { marketingI18n } from '@/i18n/marketing'

/** Sơ đồ luồng đăng: Bot → Founder OS MCP (kiểm brand, kênh, duyệt) → Rocket AI / Composio → kênh. Bot không đăng thẳng. */
export function PublishFlow({ compact = false }: { compact?: boolean }) {
  const t = marketingI18n.useT()
  const steps = [
    { icon: Bot, title: t('pub.flow.bot'), desc: t('pub.flow.botDesc') },
    { icon: ShieldCheck, title: t('pub.flow.os'), desc: t('pub.flow.osDesc'), strong: true },
    { icon: Send, title: t('pub.flow.provider'), desc: t('pub.flow.providerDesc') },
    { icon: Radio, title: t('pub.flow.channel'), desc: t('pub.flow.channelDesc') },
  ]
  return <section aria-label={t('pub.flow.aria')} className="space-y-2 rounded-[14px] border bg-card p-4 shadow-xs">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-sm font-semibold">{t('pub.flow.title')}</h3>
      {!compact && <p className="text-xs text-muted-foreground">{t('pub.flow.rule')}</p>}
    </div>
    <ol className="flex flex-col gap-1 md:flex-row md:items-stretch">
      {steps.map((s, i) => <li key={s.title} className="flex flex-col items-stretch gap-1 md:flex-1 md:flex-row md:items-center">
        <div className={`flex flex-1 items-start gap-2.5 rounded-lg border p-2.5 ${s.strong ? 'border-tint-border bg-tint text-tint-foreground' : 'bg-muted/40'}`}>
          <s.icon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0"><span className="block text-[13px] font-semibold leading-tight">{s.title}</span>{!compact && <span className="block text-xs leading-snug text-muted-foreground">{s.desc}</span>}</span>
        </div>
        {i < steps.length - 1 && <span aria-hidden className="grid place-items-center text-muted-foreground"><ArrowDown className="size-3.5 md:hidden" /><ArrowRight className="hidden size-3.5 md:block" /></span>}
      </li>)}
    </ol>
  </section>
}

/** Nhãn đường đăng của một kênh. */
export function RouteBadge({ target }: { target: PublishTarget | undefined }) {
  const t = marketingI18n.useT()
  if (!target) return null
  if (target.ready) return <Badge variant="secondary" className="gap-1" title={t('pub.route.readyTitle')}><CheckCircle2 aria-hidden className="size-3" />{t(target.route === 'rocket' ? 'pub.route.rocket' : 'pub.route.composio')}</Badge>
  return <Badge variant="outline" className="gap-1 border-warn-border bg-warn text-warn-foreground" title={target.reason ?? undefined}><CircleAlert aria-hidden className="size-3" />{t('pub.route.none')}</Badge>
}

const STATUS_KEY = { sending: 'pub.status.sending', scheduled: 'pub.status.scheduled', processing: 'pub.status.processing', posted: 'pub.status.posted', failed: 'pub.status.failed' } as const

/** Nhật ký đăng qua cổng brand: bài nào, kênh nào, đường nào, ai gửi. */
export function PublishLog({ items }: { items: PublishRequest[] }) {
  const t = marketingI18n.useT()
  if (!items.length) return <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">{t('pub.log.empty')}</p>
  return <ul className="divide-y rounded-md border text-sm">
    {items.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-2.5">
      <Badge variant={r.status === 'failed' ? 'destructive' : r.status === 'posted' ? 'secondary' : 'outline'}>{t(STATUS_KEY[r.status])}</Badge>
      <span className="font-medium">{r.channelName ?? r.channelId}</span>
      <span className="text-xs text-muted-foreground">{t(r.route === 'rocket' ? 'pub.route.rocket' : 'pub.route.composio')} · {r.by === 'bot' ? t('pub.log.byBot') : t('pub.log.byOwner')} · {new Date(r.createdAt).toLocaleString()}</span>
      {r.kaneJobId && <code className="text-xs text-muted-foreground">{r.kaneJobId}</code>}
      {r.permalink && <a href={r.permalink} target="_blank" rel="noreferrer" className="text-xs text-primary underline-offset-2 hover:underline">{t('pub.log.open')}</a>}
      {r.error && <span className="w-full text-xs text-destructive">{r.error}</span>}
      {r.text && <span className="w-full truncate text-xs text-muted-foreground">{r.text}</span>}
    </li>)}
  </ul>
}
