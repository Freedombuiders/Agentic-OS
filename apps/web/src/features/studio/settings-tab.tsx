import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { Check, ExternalLink, Loader2, Minus, X } from 'lucide-react'
import { toast } from 'sonner'
import type { GhostStatus, StudioKind } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { BotSelect } from '@/features/care/bot-select'
import { useConnections } from '@/features/connections/api'
import { studioI18n } from '@/i18n/studio'
import { intlLocale, useLocale } from '@/lib/i18n'
import { chatLink, studioApi, useEngine, useFlowTemplates, useGhost, useStudioBots, useViralPrompts } from './studio-api'

const ROWS: { kind: StudioKind; key: 'settings.row.motion' | 'settings.row.edit' | 'settings.row.ghost' | 'settings.row.flow' | 'settings.row.viral' | 'settings.row.higgsfield' | 'settings.row.topview' }[] = [
  { kind: 'motion', key: 'settings.row.motion' },
  { kind: 'edit', key: 'settings.row.edit' },
  { kind: 'ghost', key: 'settings.row.ghost' },
  { kind: 'flow', key: 'settings.row.flow' },
  { kind: 'viral', key: 'settings.row.viral' },
  { kind: 'higgsfield', key: 'settings.row.higgsfield' },
  { kind: 'topview', key: 'settings.row.topview' },
]
const onErr = (e: unknown) => toast.error(e instanceof Error ? e.message : studioI18n.t('common.error'))

function BotCard() {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const bots = useStudioBots()
  const save = useMutation({
    mutationFn: ({ kind, id }: { kind: StudioKind; id: string | null }) => studioApi.setBot(kind, id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['studio', 'bots'] }); void qc.invalidateQueries({ queryKey: ['studio', 'ghost'] }) }, onError: onErr,
  })
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle>{t('settings.botTitle')}</CardTitle><CardDescription>{t('settings.botDesc')}</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {ROWS.map((r) => {
          const b = bots.data?.find((x) => x.kind === r.kind)
          return (
            <div key={r.kind} className="space-y-1.5">
              <Label htmlFor={`bot-${r.kind}`}>{t(r.key)}</Label>
              <BotSelect id={`bot-${r.kind}`} value={b?.botId ?? null} onChange={(id) => save.mutate({ kind: r.kind, id })} noneLabel={t('settings.noBotSelected')} />
              {b?.botId && b.actsAsOwner === false ? <p className="text-xs text-destructive">{t('settings.actsAsOwnerWarn')}</p> : null}
            </div>
          )
        })}
        {bots.isError ? <p className="text-xs text-muted-foreground">{t('settings.botLoadError', { msg: bots.error instanceof Error ? bots.error.message : '' })}</p> : null}
      </CardContent>
    </Card>
  )
}

function EngineCard() {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const q = useEngine()
  const set = (s: unknown) => qc.setQueryData(['studio', 'engine'], s)
  const restart = useMutation({ mutationFn: studioApi.restart, onSuccess: (s) => { set(s); toast.success(t('settings.engineRestarted')) }, onError: onErr })
  const link = useMutation({ mutationFn: studioApi.link, onSuccess: (s) => { set(s); toast.success(t('settings.engineLinked')) }, onError: onErr })
  const e = q.data
  const mcp = e?.genbotMcp
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle className="flex items-center gap-2">{t('settings.engineTitle')}
        {e ? <Badge variant={e.running ? 'default' : 'destructive'}>{e.running ? t('settings.engineRunning') : t('settings.engineStopped')}</Badge> : null}</CardTitle>
      <CardDescription>{t('settings.engineDesc')}</CardDescription></CardHeader>
      <CardContent className="space-y-4 text-sm">
        {q.isError ? <Alert variant="destructive"><AlertDescription>{q.error instanceof Error ? q.error.message : t('settings.engineReadError')}</AlertDescription></Alert> : null}
        {e ? (
          <>
            <p className="text-muted-foreground">{e.url}{e.version ? ` · v${e.version}` : ''}{e.upstreamCommit ? ` (${e.upstreamCommit.slice(0, 7)})` : ''}</p>
            {e.error ? <p className="text-destructive">{e.error}</p> : null}
            <ul className="space-y-1.5">
              {e.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  {c.ok === 'off' ? <Minus className="mt-0.5 size-4 text-muted-foreground" aria-label={t('settings.checkOff')} /> : c.ok ? <Check className="mt-0.5 size-4 text-green-600" aria-label={t('settings.checkOk')} /> : <X className="mt-0.5 size-4 text-destructive" aria-label={t('settings.checkError')} />}
                  <span><span className="font-medium">{c.label}</span>{c.detail ? <span className="text-muted-foreground"> · {c.detail}</span> : null}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-md border p-3">
              <p className="font-medium">{t('settings.editStatus', { state: e.editReady ? t('settings.editReady') : t('settings.editNotInstalled') })}</p>
              {e.editNote ? <p className="text-muted-foreground">{e.editNote}</p> : null}
              {!e.editReady ? <p className="mt-1 text-xs text-muted-foreground">{t('settings.editInstallBefore')} <code className="rounded bg-muted px-1">node edit/setup.mjs</code> {t('settings.editInstallAfter')}</p> : null}
            </div>
            {e.vieneuUrl ? <p className="text-muted-foreground">{t('settings.localVoice', { url: e.vieneuUrl })}</p> : null}
            <p className="text-muted-foreground">
              {t('settings.genbotLink', { status: mcp?.registered ? t('settings.registered') : t('settings.notRegistered') })}{mcp?.enabled === false ? t('settings.disabledSuffix') : ''}{mcp?.error ? ` · ${mcp.error}` : ''}
            </p>
          </>
        ) : !q.isError ? <p className="text-muted-foreground">{t('common.checking')}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => restart.mutate()} disabled={restart.isPending}>{restart.isPending ? <Loader2 className="animate-spin" /> : null} {t('settings.restart')}</Button>
          <Button variant="outline" onClick={() => link.mutate()} disabled={link.isPending}>{link.isPending ? <Loader2 className="animate-spin" /> : null} {t('settings.registerAgain')}</Button>
        </div>
      </CardContent>
    </Card>
  )
}

function Mark({ ok }: { ok: boolean | 'opt' | null }) {
  const t = studioI18n.useT()
  if (ok === true) return <Check className="mt-0.5 size-4 shrink-0 text-green-600" aria-label={t('settings.checkOk')} />
  if (ok === false) return <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-label={t('settings.checkMissing')} />
  return <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label={t('settings.checkOptional')} />
}

/** Talking Head Editor: liên kết skill, skill trên bot, kết quả doctor.sh, giao bot cài phần còn thiếu. */
function GhostCard() {
  const t = studioI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const q = useGhost()
  const [all, setAll] = useState(false)
  const set = (s: GhostStatus) => qc.setQueryData(['studio', 'ghost'], s)
  const doctor = useMutation({ mutationFn: studioApi.ghostDoctor, onSuccess: set, onError: onErr })
  const setup = useMutation({
    mutationFn: studioApi.ghostSetup,
    onSuccess: (task) => {
      toast.success(t('settings.ghostSetupSent'))
      const link = chatLink(task)
      if (link) navigate(link)
    },
    onError: onErr,
  })
  const g = q.data
  const d = g?.doctor
  const shown = d ? (all ? d.checks : d.checks.filter((c) => c.ok === false)) : []
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{t('settings.ghostTitle')}
          {d ? <Badge variant={d.missing ? 'destructive' : 'default'}>{d.missing ? t('settings.ghostMissing', { n: d.missing }) : t('settings.ghostReady')}</Badge> : g ? <Badge variant="secondary">{t('settings.ghostUnchecked')}</Badge> : null}
        </CardTitle>
        <CardDescription>{t('settings.ghostDesc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {q.isError ? <Alert variant="destructive"><AlertDescription>{q.error instanceof Error ? q.error.message : t('common.error')}</AlertDescription></Alert> : null}
        {g ? (
          <>
            <p className="break-all text-muted-foreground">{t('settings.ghostVendor', { dir: g.dir })}{g.upstreamCommit ? ` (${g.upstreamCommit.slice(0, 7)})` : ''}</p>
            <ul className="space-y-1.5">
              <li className="flex items-start gap-2"><Mark ok={g.skill.linked} /><span><span className="font-medium">{t('settings.ghostSkill')}</span><span className="break-all text-muted-foreground"> · {g.skill.note ?? g.skill.path}</span></span></li>
              <li className="flex items-start gap-2"><Mark ok={g.botSkillEnabled} /><span><span className="font-medium">{t('settings.ghostBotSkill')}</span>{g.botSkillEnabled === null ? <span className="text-muted-foreground"> · {t('settings.ghostBotSkillUnknown')}</span> : null}</span></li>
            </ul>
            {d ? (
              <div className="space-y-1.5 rounded-md border p-3">
                <p className="font-medium">{t('settings.ghostChecks', { at: new Date(d.at).toLocaleString(intlLocale(locale)) })}</p>
                <ul className="space-y-1">
                  {shown.map((c) => (
                    <li key={c.id} className="flex items-start gap-2">
                      <Mark ok={c.ok} />
                      <span><span>{c.label}</span>{c.detail ? <code className="ml-1 break-all rounded bg-muted px-1 text-xs">{c.detail}</code> : null}</span>
                    </li>
                  ))}
                </ul>
                {!all && d.checks.length > shown.length ? <button type="button" className="text-xs text-primary underline" onClick={() => setAll(true)}>{t('settings.ghostShowAll', { n: d.checks.length })}</button> : null}
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">{t('settings.ghostSetupHint')}</p>
          </>
        ) : !q.isError ? <p className="text-muted-foreground">{t('common.checking')}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => doctor.mutate()} disabled={doctor.isPending}>{doctor.isPending ? <Loader2 className="animate-spin" /> : null} {t('settings.ghostCheck')}</Button>
          <Button onClick={() => setup.mutate()} disabled={setup.isPending || !g?.installed}>{setup.isPending ? <Loader2 className="animate-spin" /> : null} {t('settings.ghostSetup')}</Button>
          {doctor.isPending ? <span className="text-xs text-muted-foreground">{t('settings.ghostChecking')}</span> : null}
        </div>
      </CardContent>
    </Card>
  )
}

/** Thư viện mẫu Google Flow trên máy (data/flow-templates, chép từ Freedom OS). */
function FlowTemplatesCard() {
  const t = studioI18n.useT()
  const q = useFlowTemplates()
  const d = q.data
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle className="flex items-center gap-2">{t('settings.flowTitle')}
        {d ? <Badge variant={d.templates ? 'default' : 'destructive'}>{d.templates}</Badge> : null}</CardTitle>
      <CardDescription>{t('settings.flowDesc')}</CardDescription></CardHeader>
      {d ? (
        <CardContent className="space-y-1 text-sm">
          <p>{t('settings.flowCount', { n: d.templates, m: d.withMedia })}</p>
          <p className="break-all font-mono text-xs text-muted-foreground">{d.dir}{d.files.length ? ` · ${d.files.join(', ')}` : ''}</p>
        </CardContent>
      ) : null}
    </Card>
  )
}

/** Thư viện mẫu Viral Shorts trên máy (data/viral-prompts, nhập từ bộ Kho Chatbot). */
function ViralPromptsCard() {
  const t = studioI18n.useT()
  const locale = useLocale()
  const q = useViralPrompts()
  const d = q.data
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle className="flex items-center gap-2">{t('settings.viralTitle')}
        {d ? <Badge variant={d.templates ? 'default' : 'destructive'}>{d.templates}</Badge> : null}</CardTitle>
      <CardDescription>{t('settings.viralDesc')}</CardDescription></CardHeader>
      {d ? (
        <CardContent className="space-y-1 text-sm">
          <p>{t('settings.viralCount', { n: d.templates, m: d.withCover })}</p>
          {d.importedAt ? <p className="text-muted-foreground">{t('settings.viralImported', { at: new Date(d.importedAt).toLocaleString(intlLocale(locale)) })}</p> : null}
          {d.source ? <p className="break-all text-xs text-muted-foreground">{t('settings.viralSource', { src: d.source })}</p> : null}
          <p className="break-all font-mono text-xs text-muted-foreground">{d.dir}</p>
          {!d.templates ? <code className="inline-block rounded bg-muted px-1.5 py-0.5 text-xs">npm run viral:prompts</code> : null}
        </CardContent>
      ) : null}
    </Card>
  )
}

/** Nền tảng AI Video nối qua OAuth MCP (Higgsfield AI & TopView AI). */
function CloudAiEnginesCard() {
  const t = studioI18n.useT()
  const q = useConnections()
  const items = [
    { id: 'higgsfield', name: 'Higgsfield AI', prefix: 'higgsfield__*', desc: t('settings.cloudHiggsfieldDesc') },
    { id: 'topview', name: 'TopView AI', prefix: 'topview__*', desc: t('settings.cloudTopviewDesc') },
  ] as const
  const list = q.data?.connections ?? []
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader>
        <CardTitle>{t('settings.cloudTitle')}</CardTitle>
        <CardDescription>{t('settings.cloudDesc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => {
            const conn = list.find((c) => c.connectorId === item.id)
            const ready = conn?.status === 'ok' && conn.enabled
            const pending = conn?.status === 'needs_signin'
            return (
              <div key={item.id} className="flex flex-col justify-between gap-2 rounded-lg border p-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{item.name}</span>
                    <Badge variant={ready ? 'default' : pending ? 'secondary' : 'outline'}>
                      {ready ? t('settings.cloudConnected') : pending ? t('settings.cloudPending') : t('settings.cloudDisconnected')}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {item.prefix}
                    {conn ? ` · ${t('settings.cloudTools', { n: conn.toolCount })}` : ''}
                  </p>
                  {conn?.lastError ? <p className="text-xs text-destructive">{conn.lastError}</p> : null}
                </div>
              </div>
            )
          })}
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link to="/connections">
            <ExternalLink className="size-3.5" /> {t('settings.cloudManageBtn')}
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

export function SettingsTab() {
  return <div className="grid w-full gap-4"><BotCard /><CloudAiEnginesCard /><GhostCard /><FlowTemplatesCard /><ViralPromptsCard /><EngineCard /></div>
}
