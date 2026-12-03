import { Lightbulb, TrendingDown, TrendingUp } from 'lucide-react'
import type { AuditExecutionItem, ContentAudit } from '@aios/shared'
import { auditI18n } from '@/i18n/audit'

const ICON = {
  keep: { Icon: TrendingUp, cls: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400' },
  drop: { Icon: TrendingDown, cls: 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400' },
  investigate: { Icon: Lightbulb, cls: 'bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400' },
} as const

function Item({ item, videos }: { item: AuditExecutionItem; videos: Map<string, ContentAudit['videos'][number]> }) {
  const t = auditI18n.useT()
  const { Icon, cls } = ICON[item.kind]
  const posts = item.postIds.map((id) => videos.get(id)).filter((v): v is NonNullable<typeof v> => !!v)
  return (
    <li className="flex gap-3">
      <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${cls}`} title={t(`exec.${item.kind}`)}><Icon className="size-4" aria-label={t(`exec.${item.kind}`)} /></span>
      <div className="min-w-0">
        <p className="text-sm">{item.text}</p>
        {posts.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{t('exec.video')}</span>
            {posts.map((v, i) => v.permalink
              ? <a key={v.postId} href={v.permalink} target="_blank" rel="noopener noreferrer" title={v.title} className="rounded-full border bg-inner px-2 py-0.5 text-[11px] font-medium hover:border-primary hover:text-primary">{i + 1}</a>
              : <span key={v.postId} title={v.title} className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">{i + 1}</span>)}
          </div>
        )}
      </div>
    </li>
  )
}

export function ExecutionCard({ audit }: { audit: ContentAudit }) {
  const t = auditI18n.useT()
  const videos = new Map(audit.videos.map((v) => [v.postId, v]))
  return (
    <div className="rounded-[14px] border bg-card p-4 shadow-xs">
      <h3 className="text-base font-bold">{t('exec.title')}</h3>
      <p className="mt-0.5 mb-3 text-sm text-muted-foreground">{t('exec.since')}</p>
      {audit.execution.length === 0 ? <p className="text-sm text-muted-foreground">{t('exec.none')}</p> : (
        <ul className="space-y-3">{audit.execution.map((it, i) => <Item key={i} item={it} videos={videos} />)}</ul>
      )}
    </div>
  )
}
