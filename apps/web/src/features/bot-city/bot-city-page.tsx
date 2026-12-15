import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { AgentTask } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { botCityI18n } from '@/i18n/bot-city'
import { useGenbotBots, type GenbotBot } from '@/features/genbot/bots-api'
import { useLocale } from '@/lib/i18n'
import { hubI18n } from '@/i18n/hub'
import { TeamFilter } from '@/features/hub/team-filter'
import { useBotTeam } from '@/features/hub/use-bot-team'
import { liveDepartments } from '@/features/hub/architecture-data'
import { pickVi } from '@/features/hub/os-template'
import { OfficeView } from './office-view'
import { BotPanel } from './bot-panel'
import { BoardView } from './board-view'
import { BotChatDock } from './bot-chat-sheet'
import { buildBotStates, type BotLive, type BotState } from './model'

export function BotCityPage() {
  const t = botCityI18n.useT()
  const tr = hubI18n.useT()
  const locale = useLocale()
  const bots = useGenbotBots(30_000)
  const team = useBotTeam(bots.data)
  const departments = useMemo(() => liveDepartments(team.bots), [team.bots])
  const tasksQ = useQuery({
    queryKey: ['agent-tasks', 'list', 200],
    queryFn: () => api<{ tasks: AgentTask[] }>('/agent-tasks?limit=200'),
    refetchInterval: 10_000,
  })
  const [view, setView] = useState<'office' | 'board'>('office')
  const [selected, setSelected] = useState<string | null>(null)
  const [chatId, setChatId] = useState<string | null>(null)
  // Bấm bot ở văn phòng / bảng → chọn bot và mở luôn khung chat với nó.
  const openBot = (id: string) => { setSelected(id); setChatId(id) }
  const closeChat = useCallback(() => setChatId(null), [])

  // Trạng thái thật từ GenBot (ai đang làm, ai chờ duyệt, việc gì), hỏi 2 giây một lần.
  const liveQ = useQuery({
    queryKey: ['genbot-activity'],
    queryFn: () => api<{ connected: boolean; bots: BotLive[] }>('/genbot/activity'),
    refetchInterval: 2_000,
  })
  const tasks = tasksQ.data?.tasks
  const liveData = liveQ.data
  const live = useMemo(() => (liveData?.connected ? new Map(liveData.bots.map((b) => [b.id, b])) : undefined), [liveData])
  // Giữ states ổn định giữa các lần render để bot 3D không bị tính lại đường đi.
  const states = useMemo(() => {
    const byId = new Map(buildBotStates(team.bots, tasks ?? [], live).map((s) => [s.bot.id, s]))
    return departments.flatMap((dept) => dept.members.map((member) => ({
      ...byId.get(member.id)!,
      department: pickVi(locale, dept.title, dept.vi),
      roleTitle: member.title,
      manager: member.manager === 'Chủ doanh nghiệp' ? hubI18n.t('arch.owner', undefined, locale) : member.manager,
    })))
  }, [team.bots, departments, tasks, live, locale])
  const count = (s: BotState['status']) => states.filter((b) => b.status === s).length
  const waiting = count('waiting')
  const working = count('working')
  const done = count('done')
  const sel = states.find((s) => s.bot.id === selected) ?? null
  const chat = states.find((s) => s.bot.id === chatId) ?? null

  return (
    // Trang + cột chat bên phải: văn phòng co lại, vẫn xem và bấm được khi đang chat.
    <div className="flex min-h-0 flex-1">
    <div className="flex min-w-0 flex-1 flex-col">
    <Page wide className="gap-2.5 pt-2.5">
      <PageTitle
        title={t('page.title')}
        description={t('page.desc')}
        actions={
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <Tile n={states.length} label={t('tile.bots')} />
              <Tile n={working} label={t('status.working')} tone="link" />
              <Tile n={waiting} label={t('status.waiting')} tone={waiting ? 'warn' : undefined} />
              <Tile n={done} label={t('status.done')} />
            </div>
            <span
              className="inline-flex items-center gap-1.5 px-1 text-[12px] text-muted-foreground"
              title={live ? t('live.titleOn') : t('live.titleOff')}
            >
              <span className={cn('size-[7px] rounded-full', live ? 'animate-pulse bg-emerald-500' : 'bg-slate-400')} />
              {live ? t('live.on') : t('live.off')}
            </span>
            <div className="flex gap-0.5 rounded-[9px] border bg-muted p-[2px]">
              {(['office', 'board'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={cn('h-[26px] rounded-[6px] px-2.5 text-[12px] font-medium text-muted-foreground', view === v && 'bg-card text-foreground shadow-xs')}
                >
                  {t(`view.${v}`)}
                </button>
              ))}
            </div>
            <Button asChild size="sm" variant="outline" className="h-8"><Link to="/genbot">{t('page.manageBots')}</Link></Button>
          </>
        }
      />

      {bots.data && (
        <div className="flex flex-wrap items-center gap-2">
          <TeamFilter team={team} onChange={() => { setSelected(null); closeChat() }} />
          <span className="text-xs text-muted-foreground">
            {tr('arch.badgeLive', { linked: team.bots.filter((b) => b.linked).length, total: states.length })}
          </span>
          <Link className="ml-auto text-xs font-medium text-primary hover:underline" to={team.selected ? '/structure?team=' + team.selected.id : '/structure'}>
            {tr('hub.structureTitle')} →
          </Link>
        </div>
      )}
      {bots.isLoading ? (
        <div className="rounded-[14px] border bg-card p-10 text-center text-sm text-muted-foreground">{t('state.loading')}</div>
      ) : bots.isError ? (
        <div className="rounded-[14px] border bg-card p-10 text-center text-sm text-muted-foreground">
          {t('state.errorPrefix')}<Link className="text-primary underline" to="/connections">{t('state.errorLink')}</Link>{t('state.errorSuffix')}
        </div>
      ) : !states.length && team.selected ? (
        <div className="rounded-[14px] border bg-card p-10 text-center text-sm text-muted-foreground">{tr('arch.noBots')}</div>
      ) : states.length === 0 ? (
        <div className="rounded-[14px] border bg-card p-10 text-center text-sm text-muted-foreground">
          {t('state.emptyPrefix')}<Link className="text-primary underline" to="/genbot">{t('state.emptyLink')}</Link>{t('state.emptySuffix')}
        </div>
      ) : (
        <div className="relative">
          {view === 'office' ? (
            <OfficeView key={team.selected?.id ?? 'all'} states={states} selected={selected} onSelect={openBot} working={working} />
          ) : (
            <BoardView states={states} onSelect={openBot} />
          )}
          {/* Chi tiết bot nổi trên board, không chiếm cột riêng */}
          {sel && sel.bot.id !== chatId && (
            <div className="absolute top-[64px] right-4 z-10 w-[min(360px,calc(100%-2rem))] shadow-lg">
              <BotPanel state={sel} onClose={() => setSelected(null)} onChat={() => setChatId(sel.bot.id)} />
            </div>
          )}
        </div>
      )}
    </Page>
    </div>
    <BotChatDock state={chat} onClose={closeChat} />
    </div>
  )
}

function Tile({ n, label, tone }: { n: number; label: string; tone?: 'warn' | 'link' }) {
  return (
    <div className={cn('inline-flex h-8 items-center gap-1.5 rounded-[8px] border bg-card px-2.5 shadow-2xs', tone === 'warn' && 'border-warn-border bg-warn')}>
      <b className="text-[13.5px] font-semibold tabular-nums">{n}</b>
      <span className={cn('text-[12px] text-muted-foreground', tone === 'warn' && 'font-semibold text-warn-foreground', tone === 'link' && 'font-semibold text-violet-600 dark:text-violet-400')}>{label}</span>
    </div>
  )
}

export function Avatar({ bot, size = 28 }: { bot: GenbotBot; size?: number }) {
  return (
    <span
      className="inline-flex flex-none items-center justify-center rounded-md font-bold text-white"
      style={{ width: size, height: size, background: bot.color || '#8E5060', fontSize: size * 0.4 }}
    >
      {initials(bot.name)}
    </span>
  )
}

function initials(name: string) {
  const p = name.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}
