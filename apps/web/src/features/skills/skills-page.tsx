import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Search } from 'lucide-react'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { workspaceI18n } from '@/i18n/workspace'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { SKILLS, SKILL_GROUPS, type Skill, type SkillGroup } from './catalog'

export function skillHref(id: string, to?: string) {
  return to ?? `/skills/${id}`
}

export function SkillsPage() {
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<SkillGroup | 'All'>('All')

  const skillName = (s: Skill) => (locale === 'vi' && s.nameVi ? s.nameVi : s.name)
  const skillSummary = (s: Skill) => (locale === 'vi' && s.summaryVi ? s.summaryVi : s.summary)
  const skillBot = (s: Skill) => (locale === 'vi' && s.botVi ? s.botVi : s.bot)
  const groupLabel = (g: SkillGroup) => t(`skills.group.${g}`)

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return SKILL_GROUPS.filter((g) => group === 'All' || group === g)
      .map((g) => ({
        name: g,
        skills: SKILLS.filter(
          (s) =>
            s.group === g &&
            (!needle ||
              `${s.name} ${s.nameVi ?? ''} ${s.summary} ${s.summaryVi ?? ''} ${s.bot} ${s.botVi ?? ''}`.toLowerCase().includes(needle)),
        ),
      }))
      .filter((g) => g.skills.length > 0)
  }, [q, group])
  const shown = groups.reduce((n, g) => n + g.skills.length, 0)

  return (
    <Page>
      <PageTitle title={t('skills.title')} description={t('skills.description', { count: SKILLS.length })} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('skills.searchPlaceholder')} className="h-8 bg-card pl-8 text-[13px]" />
        </div>
        <div className="flex flex-wrap gap-0.5 rounded-[9px] border bg-muted p-[2px]">
          {(['All', ...SKILL_GROUPS] as const).map((g) => (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={cn('h-7 rounded-[6px] px-2.5 text-[12px] font-medium text-muted-foreground', group === g && 'bg-card text-foreground shadow-xs')}
            >
              {g === 'All' ? t('skills.allCategories') : groupLabel(g)}
            </button>
          ))}
        </div>
      </div>

      {shown === 0 ? (
        <div className="rounded-[14px] border bg-card p-10 text-center text-sm text-muted-foreground shadow-xs">{t('skills.noMatch')}</div>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.name}>
              <div className="mb-2.5 flex items-baseline gap-2">
                <h2 className="text-[15px] font-semibold">{groupLabel(g.name)}</h2>
                <span className="text-xs text-muted-foreground">
                  {g.skills.length === 1 ? t('skills.countOne', { n: g.skills.length }) : t('skills.countMany', { n: g.skills.length })}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {g.skills.map((s) => (
                  <div key={s.id} className="flex flex-col gap-3 rounded-[14px] border bg-card p-4 shadow-xs">
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-tint text-tint-foreground"><s.icon className="size-[18px]" /></span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">{skillName(s)}</div>
                        <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{skillSummary(s)}</p>
                      </div>
                    </div>
                    <div className="mt-auto flex flex-wrap items-center gap-2">
                      <span className="rounded-full border bg-inner px-2 py-0.5 text-[11.5px] text-muted-foreground">{skillBot(s)}</span>
                      {s.needsOk ? <span className="rounded-full border border-warn-border bg-warn px-2 py-0.5 text-[11.5px] font-medium text-warn-foreground">{t('skills.needsOk')}</span> : null}
                      <Button asChild size="sm" className="ml-auto h-8">
                        <Link to={skillHref(s.id, s.to)}>{t('skills.run')}</Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}
