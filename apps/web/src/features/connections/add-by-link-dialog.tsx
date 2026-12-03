import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, CircleHelp, Loader2, LockKeyhole, Plus, ShieldAlert, Terminal, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { HEADER_SUGGESTIONS, parsePaste, type ConnectionPerm, type PasteDraft, type ProbeResult } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { connectionsI18n } from '@/i18n/connections'
import { useCatalog, useSignin, useCreateConnection, useProbe } from './api'
import { PermPicker, SecretInput, Waiting } from './bits'
import { useSignInPopup } from './use-sign-in-popup'

interface Row { k: string; v: string }
const toRows = (o: Record<string, string>): Row[] => Object.entries(o).map(([k, v]) => ({ k, v }))
const fromRows = (r: Row[]) => Object.fromEntries(r.filter((x) => x.k.trim()).map((x) => [x.k.trim(), x.v]))
const isHttp = (s: string) => /^https?:\/\//i.test(s.trim())

export function AddByLinkDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? <Inner onClose={() => onOpenChange(false)} /> : null}
    </Dialog>
  )
}

function Inner({ onClose }: { onClose: () => void }) {
  const t = connectionsI18n.useT()
  const probe = useProbe()
  const create = useCreateConnection()
  const signin = useSignin()
  const catalog = useCatalog()
  // Đã tạo kết nối chờ đăng nhập trong lần bấm trước: bấm lại thì chỉ mở lại trang đăng nhập, không tạo kết nối mới.
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<PasteDraft | null>(null)
  const [touched, setTouched] = useState(false) // đã gõ xong ít nhất một lần (để hiện "chưa nhận ra")
  const [verdict, setVerdict] = useState<ProbeResult | null>(null)
  const [probing, setProbing] = useState(false)
  const [name, setName] = useState('')
  const nameEdited = useRef(false)
  const [apiKey, setApiKey] = useState('')
  const [perm, setPerm] = useState<ConnectionPerm>('readonly')
  const [confirmed, setConfirmed] = useState(false)
  const [transport, setTransport] = useState<'http' | 'stdio'>('http')
  const [url, setUrl] = useState('')
  const [command, setCommand] = useState('')
  const [argsText, setArgsText] = useState('')
  const [headers, setHeaders] = useState<Row[]>([])
  const [env, setEnv] = useState<Row[]>([])
  const [error, setError] = useState<string | null>(null)
  const popup = useSignInPopup(() => { toast.success(t('toast.connected')); onClose() })
  const seq = useRef(0)
  useEffect(() => () => popup.reset(), []) // eslint-disable-line react-hooks/exhaustive-deps

  // Dán/gõ → đọc (debounce 500ms) → dò link.
  useEffect(() => {
    const t = setTimeout(() => {
      const d = parsePaste(text)
      setDraft(d)
      setTouched(text.trim().length > 0)
      setVerdict(null)
      setApiKey('')
      setPendingId(null)
      if (!d) return
      setTransport(d.transport); setUrl(d.url); setCommand(d.command); setArgsText(d.args.join(' '))
      setHeaders(toRows(d.headers)); setEnv(toRows(d.env))
      // Link trùng dịch vụ có sẵn: lấy tên trong danh mục (máy chủ cũng tự dùng mẫu đó).
      const known = d.transport === 'http' ? catalog.data?.connectors.find((c) => c.url && c.auth.type !== 'apikey' && c.url.replace(/\/+$/, '').toLowerCase() === d.url.replace(/\/+$/, '').toLowerCase()) : undefined
      if (!nameEdited.current) setName(known?.name ?? d.name)
      if (d.transport === 'http' && isHttp(d.url)) {
        const my = ++seq.current
        setProbing(true)
        probe.mutate({ url: d.url }, {
          onSuccess: (r) => { if (my === seq.current) { setVerdict(r); if (!nameEdited.current && r.name && !known) setName(r.name) } },
          onError: (e) => { if (my === seq.current) setVerdict({ ok: false, kind: 'unknown', name: '', status: 0, error: e.message }) },
          onSettled: () => { if (my === seq.current) setProbing(false) },
        })
      }
    }, 500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  const stdio = transport === 'stdio'
  const needKey = verdict?.kind === 'key'
  const ready = !!draft && (stdio ? !!command.trim() : isHttp(url)) && !(needKey && !apiKey.trim()) && !(perm === 'full' && !confirmed)
  const waiting = popup.state === 'waiting'

  function submit() {
    setError(null)
    if (pendingId) {
      signin.mutate(pendingId, { onSuccess: (r) => popup.start(pendingId, r.url), onError: (e) => setError(e.message) })
      return
    }
    const hdr = fromRows(headers)
    create.mutate(
      {
        name: name.trim() || undefined,
        perm,
        transport,
        ...(stdio
          ? { command: command.trim(), args: argsText.trim() ? argsText.trim().split(/\s+/) : [], env: fromRows(env) }
          : { url: url.trim(), headers: hdr, ...(needKey && apiKey.trim() ? { apiKey: apiKey.trim() } : {}) }),
      },
      {
        onSuccess: (r) => {
          if (r.signInUrl) { setPendingId(r.connection.id); popup.start(r.connection.id, r.signInUrl) }
          else { toast.success(r.message); onClose() }
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <DialogContent className="max-h-[90dvh] gap-4 overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{t('link.title')}</DialogTitle>
        <DialogDescription>{t('link.desc')}</DialogDescription>
      </DialogHeader>

      <div className="space-y-1.5">
        <Label htmlFor="paste">{t('link.pasteLabel')}</Label>
        <Textarea
          id="paste" value={text} onChange={(e) => setText(e.target.value)} rows={4} spellCheck={false} autoComplete="off"
          className="font-mono text-xs" placeholder={'https://mcp.example.com/mcp\n{"mcpServers": …}\nnpx -y …'}
        />
      </div>

      {touched && !draft ? (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <CircleHelp className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('link.notRecognised')}
        </p>
      ) : null}

      {draft ? (
        <div className="space-y-4">
          {stdio ? (
            <Alert>
              <Terminal aria-hidden />
              <AlertDescription>
                <span>{t('link.stdioRuns')} <code className="break-all">{[command, argsText].filter(Boolean).join(' ')}</code></span>
                <span className="block text-muted-foreground">{t('link.stdioTrust')}</span>
              </AlertDescription>
            </Alert>
          ) : probing ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden />{t('link.probing')}</p>
          ) : verdict ? (
            <Verdict v={verdict} />
          ) : null}

          {needKey ? (
            <div className="space-y-1.5">
              <Label htmlFor="apikey">{t('link.apiKey')}</Label>
              <SecretInput id="apikey" value={apiKey} onChange={setApiKey} />
              <p className="text-xs text-muted-foreground">{t('link.bearerHint')}</p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="cname">{t('sheet.name')}</Label>
            <Input id="cname" value={name} onChange={(e) => { nameEdited.current = true; setName(e.target.value) }} />
          </div>

          <div className="space-y-1.5">
            <Label>{t('connect.botPerm')}</Label>
            <PermPicker value={perm} onChange={setPerm} confirmed={confirmed} onConfirmedChange={setConfirmed} />
          </div>

          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">{t('link.advanced')}</summary>
            <div className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="tr">{t('link.connType')}</Label>
                <select
                  id="tr" value={transport} onChange={(e) => setTransport(e.target.value as 'http' | 'stdio')}
                  className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
                >
                  <option value="http">{t('link.typeHttp')}</option>
                  <option value="stdio">{t('link.typeStdio')}</option>
                </select>
              </div>
              {stdio ? (
                <>
                  <div className="space-y-1.5"><Label htmlFor="cmd">{t('link.command')}</Label><Input id="cmd" value={command} onChange={(e) => setCommand(e.target.value)} spellCheck={false} /></div>
                  <div className="space-y-1.5"><Label htmlFor="args">{t('link.args')}</Label><Input id="args" value={argsText} onChange={(e) => setArgsText(e.target.value)} spellCheck={false} /></div>
                  <Rows label={t('link.envVars')} rows={env} onChange={setEnv} nameLabel={t('link.varName')} />
                </>
              ) : (
                <>
                  <div className="space-y-1.5"><Label htmlFor="url">{t('link.url')}</Label><Input id="url" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} /></div>
                  <Rows label={t('link.header')} rows={headers} onChange={setHeaders} nameLabel={t('link.headerName')} suggest />
                </>
              )}
            </div>
          </details>
        </div>
      ) : null}

      {error ? <Alert variant="destructive"><TriangleAlert aria-hidden /><AlertDescription>{error}</AlertDescription></Alert> : null}
      {popup.state === 'waiting' || popup.state === 'failed' ? (
        <Waiting blockedUrl={popup.blockedUrl} failed={popup.state === 'failed'} onRetry={popup.reset} />
      ) : null}

      <Button className="w-full" disabled={!ready || create.isPending || waiting || probing} onClick={submit}>
        {create.isPending ? <><Loader2 className="animate-spin" aria-hidden />{t('connect.checking')}</> : t('connect.connect')}
      </Button>
    </DialogContent>
  )
}

function Verdict({ v }: { v: ProbeResult }) {
  const t = connectionsI18n.useT()
  if (v.kind === 'open') return <Line icon={<CheckCircle2 className="text-emerald-600" />} text={t('link.verdictOpen')} />
  if (v.kind === 'oauth') return <Line icon={<LockKeyhole className="text-primary" />} text={t('link.verdictOauth')} />
  if (v.kind === 'key') return <Line icon={<ShieldAlert className="text-amber-600" />} text={t('link.verdictKey')} />
  return <Line muted icon={<CircleHelp />} text={v.error ? t('link.verdictUnknownErr', { error: v.error }) : t('link.verdictUnknown')} />
}

function Line({ icon, text, muted }: { icon: React.ReactNode; text: string; muted?: boolean }) {
  return (
    <p className={`flex items-start gap-2 text-sm ${muted ? 'text-muted-foreground' : ''}`}>
      <span className="mt-0.5 shrink-0 [&>svg]:size-4" aria-hidden>{icon}</span>{text}
    </p>
  )
}

function Rows({ label, rows, onChange, nameLabel, suggest }: { label: string; rows: Row[]; onChange: (r: Row[]) => void; nameLabel: string; suggest?: boolean }) {
  const t = connectionsI18n.useT()
  const listId = useId()
  const set = (i: number, p: Partial<Row>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {suggest ? <datalist id={listId}>{HEADER_SUGGESTIONS.map((h) => <option key={h} value={h} />)}</datalist> : null}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input list={suggest ? listId : undefined} value={r.k} onChange={(e) => set(i, { k: e.target.value })} placeholder={nameLabel} className="min-w-0 flex-1" spellCheck={false} autoComplete="off" />
          <div className="min-w-0 flex-1"><SecretInput value={r.v} onChange={(v) => set(i, { v })} placeholder={t('link.value')} /></div>
          <Button type="button" variant="ghost" size="icon" aria-label={t('link.removeRow')} onClick={() => onChange(rows.filter((_, j) => j !== i))}><X aria-hidden /></Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { k: '', v: '' }])}><Plus aria-hidden />{t('link.addRow')}</Button>
    </div>
  )
}
