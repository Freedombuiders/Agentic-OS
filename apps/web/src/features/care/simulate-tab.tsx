import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertTriangle, Ban, BatteryFull, ChevronLeft, FlaskConical, Hand, Menu, Phone, RotateCcw, SendHorizontal, Signal, Sparkles, Store, UserRound, Video, Wifi } from 'lucide-react'
import type { CareBotImage, CareSimulateBody, CareSimulateResult, CareThreadDetail } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { BotSelect } from './bot-select'
import { useGenbotBots } from '@/features/genbot/bots-api'
import { useCareAgentInfo, useCareAgents, useThreads } from './care-api'
import { EmojiPicker } from './emoji-picker'
import { ZaloAvatar } from './zalo-avatar'

type Engine = 'sdk' | 'genbot'
type Msg = { kind: 'msg'; id: number; sender: 'customer' | 'shop'; text: string; name?: string; mentionsMe?: boolean; fromBot?: string; images?: CareBotImage[] }
type LogRow = { source: string; id: number; input: string; ms: number; result: CareSimulateResult }

const ACTION_KEY = {
  reply: 'sim.action.reply',
  handoff: 'sim.action.handoff',
  skip: 'sim.action.skip',
  error: 'sim.action.error',
} as const satisfies Record<CareSimulateResult['action'], keyof typeof careI18n.messages>
const LOG_BADGE: Record<CareSimulateResult['action'], string> = {
  reply: 'bg-zalo-soft text-zalo',
  handoff: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  skip: 'bg-muted text-muted-foreground',
  error: 'bg-red-500/15 text-red-700 dark:text-red-300',
}
type Note = { source: string; kind: 'note'; id: number; result: CareSimulateResult }
type Item = Msg | Note

let seq = 0
const nextId = () => ++seq

const NOTE_STYLE: Record<CareSimulateResult['action'], { icon: typeof Hand; cls: string; titleKey: 'sim.note.handoff' | 'sim.note.skip' | 'sim.note.error' | null }> = {
  reply: { icon: Sparkles, cls: '', titleKey: null },
  handoff: { icon: Hand, cls: 'border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100', titleKey: 'sim.note.handoff' },
  skip: { icon: Ban, cls: 'border-border bg-background/80 text-muted-foreground', titleKey: 'sim.note.skip' },
  error: { icon: AlertTriangle, cls: 'border-red-500/40 bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200', titleKey: 'sim.note.error' },
}

/** Tab "Giả lập": đóng vai khách nhắn tin để xem bot chăm thế nào. Không gửi ra kênh thật. Agent SDK ghi nhật ký giả lập. */
export function SimulateTab() {
  const tr = careI18n.useT()
  const [botId, setBotId] = useState<string | null>(null)
  const [engine, setEngine] = useState<Engine>('sdk')
  const [params] = useSearchParams()
  const [selected, setSelected] = useState<Partial<Record<Engine, string>>>({ sdk: params.get('agent') || undefined })
  const agents = useCareAgents()
  const info = useCareAgentInfo()
  const genbots = useGenbotBots()
  const runner = info.data?.runner
  const choices = agents.data ?? []
  const platforms: Engine[] = ['sdk', 'genbot']
  const platformName = (e: Engine) => e === 'sdk' ? 'Vercel AI SDK' : 'GenBot'
  const agent = engine === 'genbot' ? undefined : selected[engine]
    ? choices.find(a => a.id === selected[engine]) : choices.find(a => a.enabled && a.webhookUrl)
  const ready = engine === 'genbot' || (!!agent?.enabled && !!agent.webhookUrl &&
    !!(runner?.up && runner.models.length))
  const sdkHint = info.isError ? tr('sim.noAccess') : !runner ? tr('sim.checking')
    : !runner.up ? tr('sim.runnerDown') : !runner.models.length ? tr('sim.noModel') : runner.models.join(' → ')
  const [kind, setKind] = useState<'dm' | 'group'>('dm')
  const [role, setRole] = useState<'customer' | 'shop'>('customer')
  const [customName, setCustomName] = useState<string | null>(null)
  const name = customName ?? tr('sim.defaultCustomer')
  const [mention, setMention] = useState(true)
  const [items, setItems] = useState<Item[]>([])
  const [log, setLog] = useState<LogRow[]>([])
  const [text, setText] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const threads = useThreads('reply', '', false)
  const sim = useMutation({ mutationFn: (b: CareSimulateBody) => api<CareSimulateResult>('/care/simulate', { method: 'POST', body: JSON.stringify(b) }) })

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [items.length, sim.isPending])

  const msgs = (list: Item[]) => list.filter((x): x is Msg => x.kind === 'msg')

  const ask = (list: Item[]) => {
    if (!ready || sim.isPending) return
    const body: CareSimulateBody = {
      botId: engine === 'genbot' ? botId : null,
      ...(agent ? { agentId: agent.id, accountId: agent.accountIds[0] } : {}),
      kind,
      messages: msgs(list).slice(-60).map((m) => ({ sender: m.sender, text: m.text, name: m.name, mentionsMe: m.mentionsMe })),
    }
    const started = performance.now()
    const input = msgs(list).at(-1)?.text ?? ''
    sim.mutate(body, {
      onSuccess: (r) => {
        const configured = engine === 'genbot' && r.botName
          ? genbots.data?.find(b => botId ? b.linkedId === botId : b.linked && b.name === r.botName)?.model : null
        const source = [platformName(engine), r.botName ?? agent?.name, r.model || (configured ? tr('sim.configured', { model: configured }) : null)].filter(Boolean).join(' · ')
        setLog((cur) => [...cur, { source, id: nextId(), input, ms: performance.now() - started, result: r }])
        setItems((cur) => {
          const next: Item[] = [...cur]
          if (r.action === 'reply' && r.text) next.push({ kind: 'msg', id: nextId(), sender: 'shop', text: r.text, fromBot: source, images: r.images })
          next.push({ kind: 'note', source, id: nextId(), result: r })
          return next
        })
      },
      onError: (e) => toast.error(e.message),
    })
  }

  const send = () => {
    const t = text.trim()
    if (!t || sim.isPending || (role === 'customer' && !ready)) return
    const m: Msg = { kind: 'msg', id: nextId(), sender: role, text: t, name: role === 'customer' && kind === 'group' ? name.trim() || tr('sim.defaultMember') : undefined, mentionsMe: role === 'customer' && kind === 'group' ? mention : undefined }
    const list = [...items, m]
    setItems(list)
    setText('')
    if (role === 'customer') ask(list)
  }

  // Copy from a real conversation: chép tin gần nhất vào khung giả lập (chỉ đọc, không đụng hội thoại thật).
  const loadSample = async (id: string) => {
    try {
      const d = await api<CareThreadDetail>(`/care/threads/${id}`)
      if (engine === 'sdk' && d.thread.kind === 'group') return toast.error(tr('sim.dmOnly'))
      setKind(d.thread.kind)
      const list: Item[] = d.messages
        .filter((m) => !m.recalled && m.text.trim())
        .slice(-30)
        .map((m) => ({ kind: 'msg', id: nextId(), sender: m.sender === 'customer' ? 'customer' : 'shop', text: m.text, name: m.senderName || undefined, mentionsMe: false }))
      setItems(list)
      toast.success(tr('sim.copiedToast', { count: list.length, name: d.thread.name }))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr('sim.loadError'))
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[19rem_auto_1fr] lg:grid-cols-[19rem_1fr]">
      <Card className="self-start">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FlaskConical className="size-4" />{tr('sim.title')}</CardTitle>
          <CardDescription>{tr('sim.desc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>{tr('sim.engine')}</Label>
            <div role="group" aria-label={tr('sim.engine')} className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
              {platforms.map(e => (
                <button key={e} type="button" aria-pressed={e === engine} disabled={sim.isPending}
                  onClick={() => { setEngine(e); if (e === 'sdk') setKind('dm') }}
                  className={cn('grow rounded-md px-2 py-2 text-sm font-medium disabled:opacity-60', e === engine ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                  {platformName(e)}
                </button>
              ))}
            </div>
          </div>
          {engine === 'genbot' ? (
            <div className="space-y-1.5">
              <Label>GenBot</Label>
              <BotSelect value={botId} onChange={setBotId} noneLabel={tr('bots.defaultSupportBot')} />
              <p className="text-xs text-muted-foreground">{tr('sim.genbotCost')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {choices.length > 0 && (
                <>
                  <Label>{tr('sim.agent')}</Label>
                  <Select value={agent?.id ?? ''} disabled={sim.isPending} onValueChange={id => setSelected(prev => ({ ...prev, [engine]: id }))}>
                    <SelectTrigger className="w-full"><SelectValue placeholder={tr('sim.pickAgent')} /></SelectTrigger>
                    <SelectContent>
                      {choices.map(a => <SelectItem key={a.id} value={a.id} disabled={!a.enabled || !a.webhookUrl}>{a.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </>
              )}
              {engine === 'sdk' && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {agent && <Button variant="outline" size="sm" asChild><Link to={'/care/agents/' + agent.id}>{tr('sim.profile')}</Link></Button>}
                    <Button variant={agent ? 'outline' : 'default'} size="sm" asChild><Link to="/care/agents/new">{tr('sim.addSdk')}</Link></Button>
                  </div>
                  <div role="status" className={cn('rounded-lg border p-2.5 text-xs leading-relaxed break-words', runner?.up && runner.models.length ? 'bg-muted/40' : 'border-amber-500/40 bg-amber-500/5')}>
                    {sdkHint}
                  </div>
                  <p className="text-xs text-muted-foreground">{tr('sim.dmOnly')}</p>
                  <Link className="inline-flex text-xs font-medium text-primary underline-offset-4 hover:underline" to="/care?tab=bots">{tr('sim.manage')}</Link>
                </>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <Label>{tr('sim.chatType')}</Label>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              {(['dm', 'group'] as const).map((k) => (
                <button key={k} type="button" disabled={sim.isPending || (engine === 'sdk' && k === 'group')} onClick={() => setKind(k)} className={cn('rounded-md py-1.5 text-sm transition-colors disabled:opacity-40', kind === k ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground')}>
                  {k === 'dm' ? tr('sim.directChat') : tr('common.group')}
                </button>
              ))}
            </div>
          </div>
          {kind === 'group' ? (
            <div className="space-y-3 rounded-lg border p-3">
              <div className="space-y-1.5">
                <Label htmlFor="sim-name">{tr('sim.senderNameInGroup')}</Label>
                <Input id="sim-name" value={name} onChange={(e) => setCustomName(e.target.value)} />
              </div>
              <label className="flex items-center justify-between gap-2 text-sm">
                {tr('sim.mentionSwitch')}
                <Switch checked={mention} onCheckedChange={setMention} aria-label={tr('sim.mentionSwitch')} />
              </label>
              <p className="text-xs text-muted-foreground">{tr('sim.groupHint')}</p>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label>{tr('sim.copyFromReal')}</Label>
            <Select disabled={sim.isPending} onValueChange={(v) => void loadSample(v)}>
              <SelectTrigger className="w-full"><SelectValue placeholder={tr('sim.chooseConversation')} /></SelectTrigger>
              <SelectContent>
                {(threads.data?.threads ?? []).filter(t => engine !== 'sdk' || t.kind === 'dm').slice(0, 40).map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    <ZaloAvatar src={t.avatar} name={t.name} isGroup={t.kind === 'group'} collage={t.memberAvatars} memberCount={t.memberCount} size={18} />
                    <span className="truncate">{t.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{tr('sim.copyHint')}</p>
          </div>
          <Button variant="outline" className="w-full" onClick={() => { setItems([]); setLog([]) }} disabled={sim.isPending || items.length === 0}><RotateCcw />{tr('sim.startOver')}</Button>
        </CardContent>
      </Card>

      <div className="flex min-w-0 justify-center xl:w-[380px] xl:max-w-full">
        {/* Khung điện thoại: xem bot chăm khách giống trên Zalo điện thoại */}
        <div className="relative h-[min(780px,calc(100svh-13rem))] min-h-[560px] w-full max-w-[380px] min-w-0 rounded-[3rem] border-[10px] border-neutral-900 bg-neutral-900 shadow-2xl ring-1 ring-black/10 dark:border-neutral-700">
          <div className="absolute top-2 left-1/2 z-20 h-6 w-28 -translate-x-1/2 rounded-full bg-neutral-900 dark:bg-neutral-700" />
          <div className="flex h-full flex-col overflow-hidden rounded-[2.3rem] bg-background">
            <div className="flex h-9 shrink-0 items-end justify-between bg-zalo px-6 pb-1 text-[12px] font-semibold text-white">
              <span>9:41</span>
              <span className="flex items-center gap-1"><Signal className="size-3.5" /><Wifi className="size-3.5" /><BatteryFull className="size-4" /></span>
            </div>
            <header className="flex h-12 shrink-0 items-center gap-2 bg-zalo px-2 text-white">
              <ChevronLeft className="size-6" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{kind === 'group' ? tr('sim.testGroup') : name || tr('sim.defaultCustomer')}</div>
                <div className="text-[11px] text-white/80">{kind === 'group' ? tr('sim.threeMembers') : tr('sim.activeJustNow')}</div>
              </div>
              <Phone className="size-5" />
              <Video className="ml-3 size-5" />
              <Menu className="mr-1 ml-3 size-5" />
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto bg-zalo-chat px-2.5 py-3">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-[13px] text-muted-foreground">
                  <FlaskConical className="size-8 text-zalo" />
                  <p>{ready ? tr('sim.emptyPrompt') : tr('sim.setup')}</p>
                  <p className="text-xs">{tr('sim.emptySub')}</p>
                </div>
              ) : null}
              <div className="flex flex-col gap-1">
                {items.map((it) => {
                  if (it.kind === 'note') {
                    const r = it.result
                    if (r.action === 'reply') return null
                    const st = NOTE_STYLE[r.action]
                    const Icon = st.icon
                    return (
                      <div key={it.id} className={cn('mx-auto my-1 flex max-w-[92%] items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]', st.cls)}>
                        <Icon className="mt-0.5 size-3 shrink-0" />
                        <span><span className="block font-medium">{it.source}</span><span className="font-medium">{st.titleKey ? tr(st.titleKey) : ''}</span>: {r.reason || '—'}</span>
                      </div>
                    )
                  }
                  const mine = it.sender === 'shop'
                  return (
                    <div key={it.id} className={cn('flex items-end gap-1.5', mine ? 'justify-end' : 'justify-start')}>
                      {!mine ? <ZaloAvatar name={it.name || name || tr('common.customer')} size={26} /> : null}
                      <div className={cn('flex max-w-[78%] flex-col gap-1', mine ? 'items-end' : 'items-start')}>
                        <div
                          className={cn(
                            'rounded-2xl border px-3 py-2 text-[14px] leading-[1.35] whitespace-pre-wrap break-words',
                            mine ? (it.fromBot ? 'border-dashed border-zalo/60 bg-zalo-mine' : 'border-zalo-mine-border bg-zalo-mine') : 'border-transparent bg-zalo-other',
                          )}
                        >
                          {!mine && kind === 'group' && it.name ? <div className="mb-0.5 text-[11px] font-medium text-muted-foreground">{it.name}{it.mentionsMe ? tr('sim.mentionTag') : ''}</div> : null}
                          {it.fromBot ? <div className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-zalo"><Sparkles className="size-3" />{it.fromBot}</div> : null}
                          {it.text}
                        </div>
                        {it.images?.map((im) => (
                          <img key={im.slug} src={im.url} alt={im.name} title={im.name} referrerPolicy="no-referrer" className="max-h-48 w-48 rounded-2xl border border-dashed border-zalo/60 object-cover" />
                        ))}
                      </div>
                    </div>
                  )
                })}
                {sim.isPending ? (
                  <div className="flex items-center gap-1 self-end rounded-2xl bg-background/80 px-3 py-2">
                    {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-zalo" style={{ animationDelay: `${i * 120}ms` }} />)}
                  </div>
                ) : null}
                <div ref={endRef} />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 border-t bg-background px-2 py-1.5">
              <button type="button" onClick={() => setRole(role === 'customer' ? 'shop' : 'customer')} title={tr('sim.switchRoleTitle')} className={cn('flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium', role === 'customer' ? 'bg-zalo-soft text-zalo' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300')}>
                {role === 'customer' ? <UserRound className="size-3" /> : <Store className="size-3" />}
                {role === 'customer' ? tr('sim.roleCustomer') : tr('sim.roleShop')}
              </button>
              <textarea
                rows={1}
                value={text}
                placeholder={role === 'customer' ? tr('sim.msgPlaceholder') : tr('sim.shopMsgPlaceholder')}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); send() }
                }}
                className="max-h-24 min-h-8 flex-1 resize-none bg-transparent py-1.5 text-[14px] leading-5 outline-none field-sizing-content placeholder:text-muted-foreground"
              />
              <EmojiPicker onPick={(e) => setText((v) => v + e)} />
              <button type="button" aria-label={tr('common.send')} disabled={!text.trim() || sim.isPending || (role === 'customer' && !ready)} onClick={send} className="flex size-8 shrink-0 items-center justify-center rounded-full text-zalo disabled:opacity-40">
                <SendHorizontal className="size-5" />
              </button>
            </div>
            <div className="flex h-5 shrink-0 items-center justify-center bg-background"><span className="h-1 w-28 rounded-full bg-foreground/30" /></div>
          </div>
        </div>
      </div>

      <Card className="self-start">
        <CardHeader>
          <CardTitle className="text-base">{tr('sim.resultsTitle')}</CardTitle>
          <CardDescription>{tr('sim.resultsDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {role === 'customer' && msgs(items).at(-1)?.sender === 'customer' && !sim.isPending ? (
            <Button size="sm" variant="outline" className="w-full" disabled={!ready} onClick={() => ask(items)}><Sparkles />{tr('sim.replayLast')}</Button>
          ) : null}
          {log.length === 0 ? <p className="text-sm text-muted-foreground">{tr('sim.noTurns')}</p> : null}
          <ol className="max-h-[30rem] space-y-2 overflow-y-auto">
            {[...log].reverse().map((l) => (
              <li key={l.id} className="rounded-lg border p-2.5 text-xs">
                <div className="mb-1 break-words font-medium text-primary">{l.source}</div>
                <div className="mb-1 flex items-center gap-1.5">
                  <span className={cn('rounded-full px-1.5 py-px font-medium', LOG_BADGE[l.result.action])}>{tr(ACTION_KEY[l.result.action])}</span>
                  <span className="text-muted-foreground">{l.result.stage === 'filter' ? tr('sim.stageFilter') : l.result.stage === 'bot' ? tr('sim.stageBot') : tr('sim.stageError')}</span>
                  <span className="ml-auto tabular-nums text-muted-foreground">{(l.ms / 1000).toFixed(1)}s</span>
                </div>
                <p className="line-clamp-2 text-muted-foreground">{tr('sim.customerQuote', { input: l.input })}</p>
                {l.result.reason ? <p className="mt-0.5">{l.result.reason}</p> : null}
                {l.result.images.length ? <p className="mt-0.5 text-zalo">{tr('sim.withImages', { count: l.result.images.length, names: l.result.images.map((i) => i.name).join(', ') })}</p> : null}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  )
}
