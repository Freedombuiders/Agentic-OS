// Kết nối: tài khoản Flow (đăng nhập, dự án, credit), liên kết MCP "flow" với GenBot, tiến trình flow-mcp trên máy.
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, FolderPlus, Loader2, Plug, RefreshCw, RotateCw, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { studioI18n } from '@/i18n/studio'
import { FLOW_KEYS, errText, flowApi, useFlowSession, useFlowStatus } from '../flow-api'
import { Block, PanelHead } from '../ui'

function Row({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  const t = studioI18n.useT()
  return (
    <li className="flex items-start gap-2 text-sm">
      {ok === null ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-muted-foreground/40" />
        : ok ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label={t('flow.connect.yes')} /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-label={t('flow.connect.no')} />}
      <span>{children}</span>
    </li>
  )
}

function Account() {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const [asked, setAsked] = useState(false)
  const [title, setTitle] = useState('')
  const s = useFlowSession(asked)
  const f = s.data
  const check = () => { if (!asked) setAsked(true); else void qc.invalidateQueries({ queryKey: FLOW_KEYS.session }) }
  const make = useMutation({
    mutationFn: () => flowApi.call('new_project', title.trim() ? { title: title.trim() } : {}),
    onSuccess: () => { toast.success(t('flow.connect.projectCreated')); setTitle(''); void qc.invalidateQueries({ queryKey: ['flow'] }) },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Block title={t('flow.connect.accountTitle')} aside={
      <Button size="sm" variant="outline" onClick={check} disabled={s.isFetching}>
        {s.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />} {asked ? t('flow.connect.checkAgain') : t('flow.connect.check')}
      </Button>
    }>
      {s.isError ? <p className="text-sm text-destructive">{errText(s.error)}</p> : null}
      {f ? (
        <ul className="space-y-1.5">
          <Row ok={f.signedIn}>{f.signedIn ? t('flow.connect.signedIn') : t('flow.connect.notSignedIn')}</Row>
          {f.signedIn ? <Row ok={f.inProject}>{f.inProject ? t('flow.connect.inProject') : t('flow.connect.noProject')}</Row> : null}
          {f.credits_remaining !== undefined ? <Row ok={null}><b>{f.credits_remaining}</b> {t('flow.connect.creditsLeft')}</Row> : null}
        </ul>
      ) : !s.isFetching ? (
        <p className="text-sm text-muted-foreground">{t('flow.connect.checkHint')}</p>
      ) : null}
      <div className="space-y-1.5 border-t pt-3">
        <p className="text-xs font-medium text-muted-foreground">{t('flow.connect.newProjectLabel')}</p>
        <div className="flex gap-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('flow.connect.newProjectPlaceholder')} maxLength={80} aria-label={t('flow.connect.newProjectAria')} />
          <Button variant="outline" onClick={() => make.mutate()} disabled={make.isPending}>{make.isPending ? <Loader2 className="animate-spin" /> : <FolderPlus />} {t('flow.connect.create')}</Button>
        </div>
      </div>
    </Block>
  )
}

function Engine() {
  const t = studioI18n.useT()
  const qc = useQueryClient()
  const q = useFlowStatus()
  const set = (s: unknown) => qc.setQueryData(FLOW_KEYS.status, s)
  const restart = useMutation({ mutationFn: flowApi.restart, onSuccess: (s) => { set(s); toast.success(t('flow.connect.restarted')) }, onError: (e) => toast.error(errText(e)) })
  const link = useMutation({ mutationFn: flowApi.link, onSuccess: (s) => { set(s); toast.success(t('settings.engineLinked')) }, onError: (e) => toast.error(errText(e)) })
  const e = q.data
  const mcp = e?.genbotMcp
  return (
    <>
      <Block title={t('flow.connect.botTitle')} aside={
        <Button size="sm" variant="outline" onClick={() => link.mutate()} disabled={link.isPending}>{link.isPending ? <Loader2 className="animate-spin" /> : <RotateCw />} {t('flow.connect.registerAgain')}</Button>
      }>
        <ul className="space-y-1.5">
          <Row ok={mcp ? mcp.registered && mcp.enabled !== false : null}>
            {!mcp ? t('common.checking') : mcp.registered ? (mcp.enabled === false ? t('flow.connect.mcpOff') : t('flow.connect.mcpReady')) : (mcp.error ? t('flow.connect.mcpNotLinkedErr', { error: mcp.error }) : t('flow.connect.mcpNotLinked'))}
          </Row>
          <Row ok={null}>{t('flow.connect.actsAsOwnerNote')}</Row>
        </ul>
      </Block>
      <Block title={t('flow.connect.engineTitle')} aside={
        <Button size="sm" variant="outline" onClick={() => restart.mutate()} disabled={restart.isPending}>{restart.isPending ? <Loader2 className="animate-spin" /> : <RotateCw />} {t('settings.restart')}</Button>
      }>
        {q.isError ? <p className="text-sm text-destructive">{errText(q.error)}</p> : null}
        {e ? (
          <ul className="space-y-1.5">
            <Row ok={e.running}>{e.running ? `${t('settings.engineRunning')}${e.version ? ` · v${e.version}${e.upstreamCommit ? ` (${e.upstreamCommit.slice(0, 7)})` : ''}` : ''}` : (e.error ?? t('flow.connect.notRunning'))}</Row>
            {!e.installed ? <Row ok={false}>{t('flow.connect.installOnce')} <a className="font-medium text-primary underline" href="https://github.com/Freedombuiders/Agentic-OS#cài-google-flow-mcp" target="_blank" rel="noreferrer">README.md</a></Row> : null}
            <Row ok={null}>{t('flow.connect.outputDirPrefix')} <code className="break-all rounded bg-muted px-1 text-xs">{e.outputDir}</code></Row>
          </ul>
        ) : <p className="text-sm text-muted-foreground">{t('common.checking')}</p>}
        <p className="text-xs text-muted-foreground">{t('flow.connect.keepAwake')}</p>
      </Block>
    </>
  )
}

export function ConnectPanel() {
  const t = studioI18n.useT()
  return (
    <div className="space-y-4">
      <PanelHead icon={<Plug />} title={t('flow.connect.title')} desc={t('flow.connect.desc')} />
      <Account />
      <Engine />
    </div>
  )
}
