import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { AgentTask } from '@aios/shared'
import { Page } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { dreamApi, studioApi, thumbSrc } from '@/features/dream/dream-api'
import { workspaceI18n } from '@/i18n/workspace'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { findSkill, type Skill } from './catalog'

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[14px] border bg-card p-4 shadow-xs">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  )
}

function CloneForm({ onDone }: { onDone: (t: AgentTask) => void }) {
  const t = workspaceI18n.useT()
  const qc = useQueryClient()
  const [pick, setPick] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [search, setSearch] = useState('')
  const videos = useQuery({ queryKey: ['skills', 'dream-videos'], queryFn: () => dreamApi.videos({ outliersOnly: true, limit: 60 }) })
  const bot = useQuery({ queryKey: ['dream', 'clone-bot'], queryFn: studioApi.getCloneBot })
  const list = useMemo(() => {
    const n = search.trim().toLowerCase()
    return (videos.data ?? []).filter((v) => !n || `${v.title} ${v.channelName}`.toLowerCase().includes(n))
  }, [videos.data, search])
  const send = useMutation({
    mutationFn: () => studioApi.cloneVideo(pick as string, note.trim()),
    onSuccess: (task) => {
      void qc.invalidateQueries({ queryKey: ['dream', 'clone-tasks'] })
      void qc.invalidateQueries({ queryKey: ['agent-tasks'] })
      if (task.status === 'error') toast.error(task.error ?? t('skills.clone.error'))
      else onDone(task)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('skills.clone.error')),
  })

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label>{t('skills.clone.pickVideo')}</Label>
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('skills.clone.searchPlaceholder')} />
        <div className="max-h-[320px] space-y-1.5 overflow-y-auto rounded-[10px] border bg-inner p-2">
          {videos.isLoading ? <p className="p-3 text-sm text-muted-foreground">{t('skills.clone.loadingVideos')}</p> : null}
          {!videos.isLoading && list.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">
              {t('skills.clone.noVideosPrefix')}
              <Link to="/content/dream100" className="text-primary underline">Dream 100</Link>
              {t('skills.clone.noVideosSuffix')}
            </p>
          ) : null}
          {list.map((v) => (
            <button
              key={v.id}
              onClick={() => setPick(v.id)}
              className={cn('flex w-full items-center gap-3 rounded-[9px] border bg-card p-2 text-left', pick === v.id ? 'border-violet-500 bg-tint' : 'border-transparent hover:border-border')}
            >
              <span className="h-12 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                {v.thumbnail ? <img src={thumbSrc(v.thumbnail, v.id)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[13px] font-medium">{v.title}</span>
                <span className="text-xs text-muted-foreground">{v.channelName}</span>
              </span>
              {pick === v.id ? <Check className="size-4 text-violet-500" /> : null}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="skill-note">{t('skills.clone.whatChange')}</Label>
        <Textarea id="skill-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={t('skills.clone.notePlaceholder')} />
      </div>
      {bot.data && !bot.data.botId ? (
        <p className="rounded-[10px] border border-warn-border bg-warn p-3 text-[13px] text-warn-foreground">
          {t('skills.clone.noBotPrefix')}
          <Link to="/content/dream100" className="underline">Dream 100</Link>.
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button disabled={!pick || send.isPending} onClick={() => send.mutate()}>
          {send.isPending ? <Loader2 className="size-4 animate-spin" /> : null} {t('skills.clone.handToBot')}
        </Button>
        <span className="text-xs text-muted-foreground">{t('skills.clone.draftNote')}</span>
      </div>
    </div>
  )
}

function Done({ task }: { task: AgentTask }) {
  const t = workspaceI18n.useT()
  return (
    <div className="space-y-3 rounded-[10px] border border-border bg-ok p-4 text-ok-foreground">
      <p className="flex items-center gap-2 text-sm font-semibold"><Check className="size-4" /> {t('skills.clone.handedTo', { bot: task.botName })}</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm"><Link to={`/runs/${task.id}`}>{t('skills.clone.openRun')} <ArrowRight className="size-4" /></Link></Button>
        <Button asChild size="sm" variant="outline"><Link to={`/genbot?bot=${task.genbotBotId}${task.thread ? `&thread=${task.thread}` : ''}`}>{t('skills.clone.openChat')}</Link></Button>
      </div>
    </div>
  )
}

function Header({ s }: { s: Skill }) {
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const name = locale === 'vi' && s.nameVi ? s.nameVi : s.name
  const summary = locale === 'vi' && s.summaryVi ? s.summaryVi : s.summary
  return (
    <div className="mb-5">
      <Link to="/skills" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {t('skills.title')}</Link>
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-tint text-tint-foreground"><s.icon className="size-5" /></span>
        <div>
          <h1 className="text-[27px] font-semibold leading-tight">{name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-[11.5px]">
            <span className="rounded-full border bg-card px-2 py-0.5 text-muted-foreground">{t(`skills.group.${s.group}`)}</span>
            {s.needsOk ? <span className="rounded-full border border-warn-border bg-warn px-2 py-0.5 font-medium text-warn-foreground">{t('skills.needsOk')}</span> : null}
          </div>
        </div>
      </div>
    </div>
  )
}

export function RunSkillPage() {
  const { id } = useParams()
  const locale = useLocale()
  const t = workspaceI18n.useT()
  const skill = findSkill(id)
  const [task, setTask] = useState<AgentTask | null>(null)

  if (!skill) {
    return (
      <Page>
        <div className="rounded-[14px] border bg-card p-10 text-center shadow-xs">
          <h1 className="text-lg font-semibold">{t('skills.runPage.notFoundTitle')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('skills.runPage.notFoundDesc')}</p>
          <Button asChild className="mt-4"><Link to="/skills">{t('skills.runPage.backToLibrary')}</Link></Button>
        </div>
      </Page>
    )
  }

  const name = locale === 'vi' && skill.nameVi ? skill.nameVi : skill.name
  const botName = locale === 'vi' && skill.botVi ? skill.botVi : skill.bot
  const gets = locale === 'vi' && skill.getsVi ? skill.getsVi : skill.gets

  return (
    <Page>
      <Header s={skill} />
      <div className="flex flex-wrap gap-5">
        <div className="min-w-0 flex-[2_1_540px]">
          <Card title={t('skills.runPage.yourAnswers')}>
            {skill.run === 'dream-clone' ? (
              task ? <Done task={task} /> : <CloneForm onDone={setTask} />
            ) : (
              <div className="space-y-3 text-sm">
                <p className="text-muted-foreground">{t('skills.runPage.noQuickForm')}</p>
                {skill.to ? <Button asChild><Link to={skill.to}>{t('skills.runPage.openSkill', { name })} <ArrowRight className="size-4" /></Link></Button> : null}
              </div>
            )}
          </Card>
        </div>
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <Card title={t('skills.runPage.whereRuns')}>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between"><dt className="text-muted-foreground">{t('skills.runPage.engine')}</dt><dd className="flex items-center gap-1.5 font-medium"><span className="flex size-5 items-center justify-center rounded-[5px] bg-ink-tile text-[10px] font-extrabold text-white">G</span> {t('skills.runPage.genBotOnly')}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-muted-foreground">{t('skills.runPage.bot')}</dt><dd className="font-medium">{botName}</dd></div>
            </dl>
          </Card>
          <Card title={t('skills.runPage.whatYouGet')}>
            <ul className="space-y-2 text-[13px]">
              {gets.map((g) => (
                <li key={g} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-500" /> {g}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  )
}
