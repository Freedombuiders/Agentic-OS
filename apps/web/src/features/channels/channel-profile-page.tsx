import { revealChannel } from './channel-motion'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, CalendarDays, ChevronDown, ChartNoAxesCombined, Clapperboard, ExternalLink, Settings2, X } from 'lucide-react'
import { CHANNEL_ASPECTS, CHANNEL_MARKETS, CHANNEL_MODES, KANE_VIDEO_MODES, KANE_VIDEO_MODE_LABELS, type ChannelMode, type ChannelProfile, type ChannelSlot } from '@aios/shared'
import { Page } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { channelsI18n } from '@/i18n/channels'
import { useRole } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { useMarketingWorkspace } from '@/features/marketing/workspace/workspace-api'
import { channelsApi, useChannel, useChannels, useSaveChannelProfile } from './channels-api'
import { ChannelCollection } from './channel-feed'
import { ChannelIdentity } from './channel-overview'
import { ChannelSparkline } from './channel-trend'
import { useLocale } from '@/lib/i18n'
import { fmtNum } from './channel-ui'

const NONE = '__none'
const DAYS = [1, 2, 3, 4, 5, 6, 0]
const DAY_NAMES: Record<number, string> = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' }

function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label className="text-xs">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Pick({ value, onChange, options, none, disabled }: { value: string | null; onChange: (v: string | null) => void; options: Array<{ id: string; name: string }>; none: string; disabled?: boolean }) {
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)} disabled={disabled}>
      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{none}</SelectItem>
        {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

function Section({ title, children, initial = false }: { title: string; children: React.ReactNode; initial?: boolean }) {
  return <details open={initial} className="group/section rounded-2xl border bg-card text-sm">
    <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-semibold">
      {title}<ChevronDown className="size-4 text-muted-foreground group-open/section:rotate-180" />
    </summary>
    <div className="flex flex-col gap-4 px-4 pb-4">{children}</div>
  </details>
}

export function ChannelProfilePage() {
  const t = channelsI18n.useT()
  const { id = '' } = useParams()
  const isAdmin = useRole() === 'admin'
  const { data: c, isLoading } = useChannel(id)
  const { data: list } = useChannels()
  const ws = useMarketingWorkspace()
  const save = useSaveChannelProfile(id)
  const [tab, setTab] = useState('feed')
  const vi = useLocale() === 'vi'
  const [form, setForm] = useState<ChannelProfile | null>(null)
  const [brandId, setBrandId] = useState<string | null>(null)
  const [pillar, setPillar] = useState('')

  useEffect(() => { if (c) { setForm(c.profile); setBrandId(c.brandId) } }, [c])
  const ask = useMutation({
    mutationFn: () => channelsApi.askIdeas(id, 5),
    onSuccess: () => toast.success(t('cp.asked')),
    onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
  })

  if (isLoading || (c && !form)) return <Page><Skeleton className="h-96 w-full" /></Page>
  if (!c || !form) return <Page><Link to="/channels" className="text-sm text-primary hover:underline">{t('cp.back')}</Link><p className="text-sm text-muted-foreground">{t('cp.notFound')}</p></Page>

  const set = <K extends keyof ChannelProfile>(k: K, v: ChannelProfile[K]) => setForm((f) => (f ? { ...f, [k]: v } : f))
  const brands = list?.brands ?? []
  const people = list?.people ?? []
  const personas = ws.data?.workspace.catalog.personas ?? []
  const persona = personas.find((p) => p.id === form.personaId)
  const setSlots = (dow: number, times: string[]) =>
    set('slots', [...form.slots.filter((s) => s.dow !== dow), ...times.map((time): ChannelSlot => ({ dow, time }))])
  const addPillar = () => {
    const v = pillar.trim()
    if (v && !form.pillars.includes(v)) set('pillars', [...form.pillars, v])
    setPillar('')
  }
  const onSave = () => {
    const { ...profile } = form
    save.mutate({ ...profile, ...(isAdmin && brandId !== c.brandId ? { brandId } : {}) }, {
      onSuccess: () => toast.success(t('cp.saved')),
      onError: (e) => toast.error(`${t('cp.saveFail')}: ${e instanceof Error ? e.message : String(e)}`),
    })
  }
  const enc = encodeURIComponent(id)
  const r = c.runway

  return (
    <Page className="@container">
      <h1 className="sr-only">{c.channel.name}</h1>
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/channels" className="mr-auto inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />{t('ch.title')}</Link>
        {([['queue', 'production', Clapperboard], ['calendar', 'calendar', CalendarDays], ['results', 'results', ChartNoAxesCombined]] as const).map(([key, to, Icon]) =>
          <Button key={key} asChild variant="ghost" size="sm"><Link to={`/content/${to}?channel=${enc}`}><Icon />{t(`cp.tab.${key}`)}</Link></Button>)}
      </div>
      <Card ref={revealChannel} className="grid items-stretch gap-0 rounded-2xl py-0 @4xl:grid-cols-[minmax(260px,1fr)_1.4fr] @6xl:grid-cols-[1fr_1.4fr_1fr]">
        <ChannelIdentity c={c} />
        <dl className="grid grid-cols-3 items-center gap-2 p-4 @4xl:px-6">
          {([['followers', c.stats.followers], ['reach7d', c.stats.reach7d], ['posts30d', c.stats.posts30d]] as const).map(([key, value]) =>
            <div key={key}><dt className="text-xs text-muted-foreground">{t(`ch.metric.${key}`)}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{fmtNum(value)}</dd></div>)}
        </dl>
        {c.stats.trend && <div className="border-t px-5 py-3 @4xl:col-span-2 @6xl:col-span-1 @6xl:border-t-0 @6xl:border-l"><ChannelSparkline trend={c.stats.trend} platform={c.channel.platform} /></div>}
      </Card>
      <div className="flex flex-wrap items-center gap-3 border-b pb-3">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="feed">{vi ? 'Nội dung' : 'Content'}</TabsTrigger>
            <TabsTrigger value="profile"><Settings2 className="size-4" />{vi ? 'Cài đặt kênh' : 'Channel settings'}</TabsTrigger>
          </TabsList>
        </Tabs>
        <span className="text-xs text-muted-foreground">{[c.brandName, c.ownerName].filter(Boolean).join(' · ')}</span>
        {c.channel.url && /^https?:\/\//i.test(c.channel.url) && <Button asChild variant="outline" size="sm" className="ml-auto"><a href={c.channel.url} target="_blank" rel="noreferrer">{vi ? 'Mở kênh' : 'Open channel'}<ExternalLink /></a></Button>}
      </div>
      {tab === 'feed' && <ChannelCollection key={id} channel={id} />}
      {tab === 'profile' && (
        <div className="grid items-start gap-4 @5xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-4">
            <Section initial title={t('cp.s1')}>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t('cp.brand')} hint={isAdmin ? undefined : t('cp.brandHint')}>
                  <Pick value={brandId} onChange={setBrandId} options={brands} none={t('cp.noBrand')} disabled={!isAdmin} />
                </Field>
                <Field label={t('cp.topic')}><Input value={form.topic} onChange={(e) => set('topic', e.target.value)} /></Field>
                <Field label={t('cp.goal')}><Input value={form.goal} onChange={(e) => set('goal', e.target.value)} /></Field>
                <Field label={t('cp.language')}>
                  <Select value={form.language} onValueChange={(v) => set('language', v as 'vi' | 'en')}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="vi">Tiếng Việt</SelectItem><SelectItem value="en">English</SelectItem></SelectContent>
                  </Select>
                </Field>
                <Field label={t('cp.market')} hint={t('cp.marketHint')}>
                  <Select value={form.market} onValueChange={(v) => set('market', v as ChannelProfile['market'])}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{CHANNEL_MARKETS.map((m) => <SelectItem key={m} value={m}>{m === 'GLOBAL' ? t('cp.marketGlobal') : m}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label={t('cp.audience')}><Textarea rows={2} value={form.audience} onChange={(e) => set('audience', e.target.value)} /></Field>
              <Field label={t('cp.pillars')}>
                <div className="flex flex-wrap items-center gap-1.5">
                  {form.pillars.map((p) => (
                    <span key={p} className="inline-flex items-center gap-1 rounded-full bg-tint px-2.5 py-0.5 text-xs text-tint-foreground">
                      {p}<button type="button" aria-label="Remove" onClick={() => set('pillars', form.pillars.filter((x) => x !== p))}><X className="size-3" /></button>
                    </span>
                  ))}
                  <Input className="h-7 w-56" placeholder={t('cp.pillarsAdd')} value={pillar} onChange={(e) => setPillar(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPillar() } }} onBlur={addPillar} />
                </div>
              </Field>
            </Section>

            <Section title={t('cp.s2')}>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label={t('cp.persona')}>
                  <Pick value={form.personaId} onChange={(v) => setForm({ ...form, personaId: v, lookId: null, voiceId: null })} options={personas} none={t('cp.byBrand')} />
                </Field>
                <Field label={t('cp.look')}><Pick value={form.lookId} onChange={(v) => set('lookId', v)} options={persona?.looks ?? []} none={t('cp.byBrand')} disabled={!persona} /></Field>
                <Field label={t('cp.voice')}><Pick value={form.voiceId} onChange={(v) => set('voiceId', v)} options={persona?.voices ?? []} none={t('cp.byBrand')} disabled={!persona} /></Field>
                <Field label={t('cp.videoMode')}>
                  <Select value={form.videoMode ?? NONE} onValueChange={(v) => set('videoMode', v === NONE ? null : (v as ChannelProfile['videoMode']))}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{t('cp.byKane')}</SelectItem>
                      {KANE_VIDEO_MODES.map((m) => <SelectItem key={m} value={m}>{KANE_VIDEO_MODE_LABELS[m]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t('cp.templateRef')} hint={t('cp.templateHint')}>
                  <Input value={form.templateRef ?? ''} onChange={(e) => set('templateRef', e.target.value.trim() ? e.target.value : null)} />
                </Field>
                <Field label={t('cp.aspect')}>
                  <Select value={form.aspect} onValueChange={(v) => set('aspect', v as ChannelProfile['aspect'])}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{CHANNEL_ASPECTS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
            </Section>

            <Section title={t('cp.s3')}>
              <div className="flex flex-col gap-2">
                {DAYS.map((d) => {
                  const times = form.slots.filter((s) => s.dow === d).map((s) => s.time).sort()
                  return (
                    <div key={d} className="flex flex-wrap items-center gap-2">
                      <span className="w-10 text-xs font-medium text-muted-foreground">{DAY_NAMES[d]}</span>
                      {times.length === 0 && <span className="text-xs text-muted-foreground">{t('cp.noTimes')}</span>}
                      {times.map((tm, i) => (
                        <span key={i} className="inline-flex items-center gap-1">
                          <Input type="time" className="h-7 w-28" value={tm} onChange={(e) => e.target.value && setSlots(d, times.map((x, j) => (j === i ? e.target.value : x)))} />
                          <button type="button" aria-label="Remove" className="text-muted-foreground hover:text-foreground" onClick={() => setSlots(d, times.filter((_, j) => j !== i))}><X className="size-3.5" /></button>
                        </span>
                      ))}
                      <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSlots(d, [...times, '09:00'])}>+ {t('cp.addTime')}</Button>
                    </div>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">{t('cp.slotsHint', { n: form.slots.length })}</p>
            </Section>

            <Section title={t('cp.s4')}>
              <div className="grid gap-2 md:grid-cols-3">
                {CHANNEL_MODES.map((m: ChannelMode) => (
                  <button key={m} type="button" onClick={() => set('mode', m)}
                    className={cn('rounded-lg border p-3 text-left transition-colors', form.mode === m ? 'border-primary bg-tint' : 'hover:bg-muted/50')}>
                    <div className="text-sm font-medium">{t(`cp.mode.${m}`)}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{t(`cp.mode.${m}Body`)}</div>
                  </button>
                ))}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t('cp.owner')}><Pick value={form.ownerId} onChange={(v) => set('ownerId', v)} options={people} none={t('cp.nobody')} /></Field>
                <Field label={t('cp.reviewer')}><Pick value={form.reviewerId} onChange={(v) => set('reviewerId', v)} options={people} none={t('cp.nobody')} /></Field>
              </div>
              <Field label={t('cp.notes')}><Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
            </Section>
            <div className="sticky bottom-2 z-10 self-end rounded-lg shadow-md"><Button onClick={onSave} disabled={save.isPending}>{t('cp.save')}</Button></div>
          </div>

          <div className="flex min-w-0 flex-col gap-4 @5xl:sticky @5xl:top-3">
            <Card className="gap-3 p-4">
              <h2 className="text-sm font-semibold">{t('cp.health.title')}</h2>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">{t('cp.health.baseline')}</dt><dd className="tabular-nums">{c.stats.baseline != null ? fmtNum(c.stats.baseline) : t('cp.enough')}</dd>
                <dt className="text-muted-foreground">{t('cp.health.runway')}</dt><dd className="tabular-nums">{r.slots ? `${r.filled}/${r.slots}` : '-'}</dd>
                <dt className="text-muted-foreground">{t('cp.health.win')}</dt><dd className="tabular-nums">{c.stats.winRate != null ? `${Math.round(c.stats.winRate * 100)}%` : t('cp.enough')}</dd>
                <dt className="text-muted-foreground">{t('cp.health.api')}</dt><dd>{c.canPublishApi ? t('cp.yes') : t('cp.no')}</dd>
              </dl>
              {c.healthNote && <p className="text-xs text-warn-foreground">{c.healthNote}</p>}
              <Button variant="outline" size="sm" disabled={ask.isPending} onClick={() => ask.mutate()}>{t('cp.ask')}</Button>
            </Card>
          </div>
        </div>
      )}
    </Page>
  )
}
