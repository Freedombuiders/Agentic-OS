import { Link } from 'react-router'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { type KtRisk } from '@aios/shared'
import { keToanI18n } from '@/i18n/ke-toan'
import { useKtLabels } from './labels'
import { Chip, Panel } from './parts'
import { RISK_STYLE } from './format'

export function RiskRadar({ risks }: { risks: KtRisk[] }) {
  const t = keToanI18n.useT()
  const labels = useKtLabels()
  return (
    <Panel title={t('risk.title')} hint={risks.length ? t('risk.toWatch', { count: risks.length }) : undefined}>
      {!risks.length ? (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="size-4" /> {t('risk.none')}
        </div>
      ) : (
        <ul className="space-y-2">
          {risks.map((r) => {
            const st = RISK_STYLE[r.level]
            const body = (
              <div className="flex gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40">
                <span className={`w-1 shrink-0 rounded-full ${st.bar}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{r.title}</p>
                    <Chip className={st.chip}>{labels.riskLevel[r.level]}</Chip>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{r.detail}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground/80">{t('risk.source', { source: r.source })}</p>
                </div>
                {r.to ? <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
              </div>
            )
            return <li key={r.id}>{r.to ? <Link to={r.to} aria-label={t('risk.resolveAria', { title: r.title })}>{body}</Link> : body}</li>
          })}
        </ul>
      )}
    </Panel>
  )
}
