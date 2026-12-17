import { Link, useSearchParams } from 'react-router'
import { Building2, ArrowLeft, ArrowRight, CircleCheck, CircleAlert, Clock3, Activity, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Page } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemSummary } from '@/lib/system-summary'
import { hubI18n } from '@/i18n/hub'
import { ArchitectureCard } from './architecture-card'
import { FOUNDER } from './architecture-data'
import { OS_TEMPLATES, findTemplate } from './templates'
import { TemplateGallery, TemplateSelect } from './templates-page'

function Metric({ n, label, to, icon: Icon, alert }: { n: number; label: string; to: string; icon: LucideIcon; alert?: boolean }) {
  return (
    <Link data-metric to={to} className="flex min-w-0 items-center gap-2 rounded-2xl border bg-card px-3 py-3 transition-colors focus-visible:outline-offset-[-2px] lg:px-4">
      <span className={cn('grid size-8 shrink-0 place-items-center rounded-[10px] bg-current/10',
        alert ? 'text-destructive' : Icon === CircleCheck ? 'text-green-600' : 'text-[var(--section-ink)]')}>
        <Icon className="size-4" />
      </span>
      <span className="text-xs font-medium text-muted-foreground lg:text-[13px]">{label}</span>
      <span className={cn('ml-auto text-lg font-semibold tabular-nums', alert && 'text-destructive')}>{n}</span>
    </Link>
  )
}

export function HubPage() {
  const t = hubI18n.useT()
  const sys = useSystemSummary()
  const tasks = sys.tasks
  // Hub có 2 tab: "Your OS" (sơ đồ Founder hoặc template đang xem qua ?os=) và "Templates" (lưới blueprint theo ngành).
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'templates' ? 'templates' : 'os'
  const tpl = findTemplate(params.get('os') ?? undefined) ?? FOUNDER
  const go = (next: Record<string, string>) => setParams(next)
  return (
    <Page className={tab === 'os' ? 'md:min-h-full md:pb-4' : undefined}>
      <div data-workspace-title className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">{t('hub.welcome')}</h1>
        <div className="order-last flex w-full gap-5 border-b text-[13px] lg:order-none lg:w-auto lg:gap-4 lg:border-0 lg:pl-3">
          {([
            ['os', t('hub.tab.yourOs')],
            ['templates', t('hub.tab.templates', { count: OS_TEMPLATES.length - 1 })],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => go(id === 'templates' ? { tab: 'templates' } : {})}
              className={cn('h-9 border-b-2 border-transparent font-medium transition-colors', tab === id ? 'border-nav-accent text-nav-accent' : 'text-muted-foreground hover:text-foreground')}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'os' && !tpl.live && (
          <Button variant="ghost" size="sm" className="h-9" onClick={() => go({ tab: 'templates' })}><ArrowLeft />{t('hub.allTemplates')}</Button>
        )}
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <Button variant="outline" size="sm" asChild className="h-9">
            <Link to="/bot-city"><Building2 />{t('hub.botCity')}</Link>
          </Button>
          <Button size="sm" asChild className="h-9">
            <Link to="/skills">{t('hub.openLibrary')} <ArrowRight aria-hidden /></Link>
          </Button>
        </div>
      </div>
      {tab === 'templates' ? (
        <TemplateGallery />
      ) : (
        <>
          {tpl.live && (
            sys.loading ? <Skeleton className="h-24 rounded-xl lg:h-14" /> : (
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <Metric n={tasks.needsApproval} label={t('hub.tile.waitingOnYou')} to="/approvals" icon={Clock3} alert={tasks.needsApproval > 0} />
                <Metric n={tasks.failed} label={t('hub.tile.failed')} to="/runs?status=error" icon={CircleAlert} alert={tasks.failed > 0} />
                <Metric n={tasks.running} label={t('hub.tile.running')} to="/runs?status=sent" icon={Activity} />
                <Metric n={tasks.doneToday} label={t('hub.tile.doneToday')} to="/runs?status=done" icon={CircleCheck} />
              </div>
            )
          )}
          <ArchitectureCard
            key={tpl.id}
            template={tpl}
            actions={<TemplateSelect value={tpl.id} onChange={(id) => go(id === FOUNDER.id ? {} : { os: id })} />}
          />
        </>
      )}
    </Page>
  )
}
