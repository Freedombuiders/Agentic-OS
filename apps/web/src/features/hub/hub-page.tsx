import { Link, useSearchParams } from 'react-router'
import { ShieldCheck, Building2, ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Page } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemSummary } from '@/lib/system-summary'
import { hubI18n } from '@/i18n/hub'
import { ArchitectureCard } from './architecture-card'
import { FOUNDER } from './architecture-data'
import { BluewindToday } from './bluewind-today' // [BW]
import { OS_TEMPLATES, findTemplate } from './templates'
import { TemplateGallery, TemplateSelect } from './templates-page'

function Tile({ n, label, to, tone }: { n: number; label: string; to: string; tone?: 'warn' | 'link' }) {
  const t = hubI18n.useT()
  const warn = tone === 'warn'
  return (
    <Link
      to={to}
      className={
        'flex items-center gap-3 rounded-[14px] border p-4 shadow-xs transition-colors hover:border-tint-border ' +
        (warn ? 'border-warn-border bg-warn text-warn-foreground' : 'bg-card')
      }
    >
      <span className="text-[26px] font-semibold">{n}</span>
      <span className="flex flex-col text-[13px] leading-snug">
        <b className={warn ? 'font-semibold' : tone === 'link' ? 'font-medium text-primary dark:text-tint-foreground' : 'font-normal text-muted-foreground'}>{label}</b>
        {warn && <span>{t('hub.tile.review')}</span>}
      </span>
    </Link>
  )
}

/** [BW] Tab "Hôm nay" của Tổng quan: sản phẩm chủ lực, doanh thu, đơn, size, Zalo + 4 ô việc của bot. */
export function TodayPage() {
  const t = hubI18n.useT()
  const sys = useSystemSummary()
  const tasks = sys.tasks
  return (
    <Page className="gap-3 pt-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className="text-[18px] leading-tight font-semibold tracking-[-0.015em]">{t('hub.welcome')}</h1>
        <HeaderActions />
      </div>
      <BluewindToday />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <Tile n={tasks.needsApproval} label={t('hub.tile.waitingOnYou')} to="/approvals" tone="warn" />
        <Tile n={tasks.failed} label={t('hub.tile.failed')} to="/runs?status=error" />
        <Tile n={tasks.running} label={t('hub.tile.running')} to="/runs?status=sent" tone="link" />
        <Tile n={tasks.doneToday} label={t('hub.tile.doneToday')} to="/runs?status=done" />
      </div>
    </Page>
  )
}

function HeaderActions() {
  const [params] = useSearchParams()
  const team = params.get('team')
  const t = hubI18n.useT()
  const sys = useSystemSummary()
  const tasks = sys.tasks
  return (
    <div className="ml-auto flex flex-wrap items-center gap-2">
      {sys.loading ? (
        <Skeleton className="h-8 w-36 rounded-[9px]" />
      ) : tasks.needsApproval > 0 ? (
        <Button variant="outline" size="sm" asChild className="h-8">
          <Link to="/approvals">
            <ShieldCheck className="text-warn-foreground" />
            {tasks.needsApproval === 1
              ? t('hub.draftsOne', { n: tasks.needsApproval })
              : t('hub.draftsMany', { n: tasks.needsApproval })}
          </Link>
        </Button>
      ) : (
        <span className="px-1 text-[12.5px] text-muted-foreground">{t('hub.nothingWaits')}</span>
      )}
      <Button variant="outline" size="sm" asChild className="h-8">
        <Link to={team ? '/bot-city?team=' + encodeURIComponent(team) : '/bot-city'}><Building2 />{t('hub.botCity')}</Link>
      </Button>
      <Button size="sm" asChild className="h-8">
        <Link to="/skills">{t('hub.openLibrary')} <span aria-hidden>→</span></Link>
      </Button>
    </div>
  )
}

/** [BW] Tab "Cấu trúc" của Tổng quan: sơ đồ đội bot GenBot và các mẫu OS theo ngành. */
export function HubPage() {
  const t = hubI18n.useT()
  // 2 tab: "OS của bạn" (sơ đồ GenBot hoặc mẫu đang xem qua ?os=) và "Mẫu OS" (lưới blueprint theo ngành).
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'templates' ? 'templates' : 'os'
  const tpl = findTemplate(params.get('os') ?? undefined) ?? FOUNDER
  const go = (next: Record<string, string>) => setParams(next)
  return (
    <Page className="gap-2.5 pt-2.5">
      {/* Một hàng gọn: tiêu đề + tab + nút, để sơ đồ có nhiều chỗ hơn */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className="text-[18px] leading-tight font-semibold tracking-[-0.015em]">{t('hub.structureTitle')}</h1>
        <div className="flex items-center gap-0.5 rounded-[9px] border bg-muted p-[2px] text-[12px]">
          {([
            ['os', t('hub.tab.yourOs')],
            ['templates', t('hub.tab.templates', { count: OS_TEMPLATES.length - 1 })],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => go(id === 'templates' ? { tab: 'templates' } : {})}
              className={cn('h-[26px] rounded-[6px] px-2.5 font-medium', tab === id ? 'bg-card shadow-xs' : 'text-muted-foreground hover:text-foreground')}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'os' && !tpl.live && (
          <Button variant="ghost" size="sm" className="h-8" onClick={() => go({ tab: 'templates' })}><ArrowLeft />{t('hub.allTemplates')}</Button>
        )}
        <HeaderActions />
      </div>
      {tab === 'templates' ? (
        <TemplateGallery />
      ) : (
        <ArchitectureCard
          key={tpl.id}
          template={tpl}
          actions={<TemplateSelect value={tpl.id} onChange={(id) => go(id === FOUNDER.id ? {} : { os: id })} />}
        />
      )}
    </Page>
  )
}
