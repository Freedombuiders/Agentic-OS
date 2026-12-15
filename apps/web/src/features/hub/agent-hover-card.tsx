import { useQuery } from '@tanstack/react-query'
import { MessageCircle, Plug, Sparkles } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { hubI18n } from '@/i18n/hub'
import type { DiagramAgent } from './architecture-data'
import { pickVi } from './os-template'
import { Logo, logoLabel } from './brand-logos'

interface BotProfile {
  id: string
  name: string
  title: string | null
  description: string
  model: string | null
  skills: { enabled: number; total: number; items: { name: string; description: string }[] }
  mcp: { name: string; type: string }[]
}

export type HoverAgent = Exclude<DiagramAgent, { kind: 'more' }>

const W = 330
const LABEL = 'mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.06em] text-muted-foreground uppercase'

/** Thẻ nổi khi rê chuột vào một agent trên sơ đồ: làm gì, skills, kết nối. Bot thật lấy hồ sơ từ GenBot. */
export function AgentHoverCard({ agent, rect }: { agent: HoverAgent; rect: DOMRect }) {
  const locale = useLocale()
  const t = hubI18n.useT()
  const real = agent.kind === 'real'
  const q = useQuery({
    queryKey: ['genbot', 'profile', real ? agent.id : ''],
    queryFn: () => api<BotProfile>(`/genbot/bots/${encodeURIComponent(real ? agent.id : '')}/profile`),
    enabled: real,
    staleTime: 60_000,
    retry: false,
  })
  // Đặt bên phải dòng agent; hết chỗ thì sang trái. Giữ trong màn hình theo chiều dọc.
  const left = rect.right + 10 + W < window.innerWidth ? rect.right + 10 : Math.max(8, rect.left - 10 - W)
  const top = Math.min(Math.max(8, rect.top - 12), window.innerHeight - 420)
  const displayName = real ? agent.name : pickVi(locale, agent.name, agent.nameVi)
  const displayDesc = real ? q.data?.description || agent.desc : pickVi(locale, agent.desc, agent.descVi)

  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[60] flex flex-col gap-3 rounded-[14px] border bg-popover p-3.5 text-popover-foreground shadow-lg"
      style={{ left, top, width: W }}
    >
      <div className="flex items-start gap-2.5">
        {real ? (
          <span className="flex size-8 flex-none items-center justify-center rounded-[8px] text-[13px] font-bold text-white" style={{ background: agent.color || '#8E5060' }}>
            {agent.name.charAt(0).toUpperCase()}
          </span>
        ) : (
          <span className="flex flex-none -space-x-1.5"><Logo k={agent.icons[0]} size={26} /><Logo k={agent.icons[1]} size={26} /></span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold">{displayName}</span>
            {real ? (
              <span className={cn('flex-none rounded-full px-1.5 py-px text-[9.5px] font-semibold uppercase', agent.linked ? 'bg-ok text-ok-foreground' : 'bg-muted text-muted-foreground')}>
                {agent.linked ? t('arch.linked') : t('arch.statusNotLinked')}
              </span>
            ) : (
              <span className="flex-none rounded-full bg-muted px-1.5 py-px text-[9.5px] font-semibold text-muted-foreground uppercase">{t('hover.sample')}</span>
            )}
          </div>
          <div className="truncate text-[12px] text-muted-foreground">
            {real ? q.data?.title || agent.title || t('hover.genbotAgent') : t('hover.templateSample')}
          </div>
          {real && agent.manager && (
            <div className="text-[12px] text-muted-foreground">
              {t('arch.reportsTo', { name: agent.manager === 'Chủ doanh nghiệp' ? t('arch.owner') : agent.manager })}
            </div>
          )}
        </div>
      </div>

      <section>
        <div className={LABEL}>{t('hover.whatItDoes')}</div>
        <p className="text-[12.5px] leading-relaxed">{displayDesc || t('hover.noDesc')}</p>
      </section>

      <section>
        <div className={LABEL}>
          <Sparkles className="size-3" />
          {t('hover.skills')}
          {real && q.data ? ` ${t('hover.skillsOn', { n: q.data.skills.enabled })}` : ''}
        </div>
        {!real ? (
          <p className="text-[12px] text-muted-foreground">{t('hover.noSkillsTemplate')}</p>
        ) : q.isLoading ? (
          <div className="flex flex-wrap gap-1">{[70, 90, 60, 80].map((w) => <span key={w} className="h-5 animate-pulse rounded-full bg-muted" style={{ width: w }} />)}</div>
        ) : q.isError || !q.data ? (
          <p className="text-[12px] text-muted-foreground">{t('hover.skillsError')}</p>
        ) : q.data.skills.enabled === 0 ? (
          <p className="text-[12px] text-muted-foreground">{t('hover.noSkillsOn')}</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {q.data.skills.items.slice(0, 10).map((s) => (
              <span key={s.name} className="rounded-full border border-tint-border bg-tint px-2 py-0.5 font-mono text-[10.5px] text-tint-foreground">{s.name}</span>
            ))}
            {q.data.skills.enabled > 10 && <span className="px-1 py-0.5 text-[11px] text-muted-foreground">{t('hover.moreSkills', { n: q.data.skills.enabled - 10 })}</span>}
          </div>
        )}
      </section>

      <section>
        <div className={LABEL}><Plug className="size-3" />{t('hover.connections')}</div>
        {real ? (
          q.data ? (
            <div className="flex flex-wrap gap-1">
              {q.data.mcp.map((m) => (
                <span key={m.name} className="inline-flex items-center gap-1 rounded-full border bg-inner px-2 py-0.5 text-[11px]">
                  <span className="size-1.5 rounded-full bg-emerald-500" />{m.name}<span className="text-muted-foreground">MCP</span>
                </span>
              ))}
              {q.data.model && <span className="rounded-full border bg-inner px-2 py-0.5 text-[11px] text-muted-foreground">{t('hover.model', { model: q.data.model })}</span>}
            </div>
          ) : (
            <p className="text-[12px] text-muted-foreground">{q.isLoading ? t('hover.loading') : '—'}</p>
          )
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {agent.icons.map((k) => {
              const name = logoLabel(k)
              return name ? (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full border bg-inner py-0.5 pr-2 pl-0.5 text-[11px]"><Logo k={k} size={16} />{name}</span>
              ) : null
            })}
            {agent.icons.every((k) => !logoLabel(k)) && <span className="text-[12px] text-muted-foreground">{t('hover.noOutsideApp')}</span>}
          </div>
        )}
      </section>

      {real && (
        <div className="flex items-center gap-1.5 border-t pt-2.5 text-[11.5px] text-primary dark:text-tint-foreground">
          <MessageCircle className="size-3.5" />{t('hover.clickToChat', { name: displayName })}
        </div>
      )}
    </div>
  )
}
