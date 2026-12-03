import { useEffect, useState } from 'react'
import { ExternalLink, Loader2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import type { ConnectionPerm, ConnectorTemplate } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { connectionsI18n } from '@/i18n/connections'
import { useSignin, useCreateConnection } from './api'
import { PermPicker, SecretInput, Waiting } from './bits'
import { ServiceLogo } from './service-logo'
import { useSignInPopup } from './use-sign-in-popup'

export function ConnectDialog({ template, onClose }: { template: ConnectorTemplate | null; onClose: () => void }) {
  return (
    <Dialog open={!!template} onOpenChange={(o) => { if (!o) onClose() }}>
      {template ? <Inner key={template.id} t={template} onClose={onClose} /> : null}
    </Dialog>
  )
}

function Inner({ t, onClose }: { t: ConnectorTemplate; onClose: () => void }) {
  const tr = connectionsI18n.useT()
  const create = useCreateConnection()
  const signin = useSignin()
  // Đã tạo kết nối chờ đăng nhập trong lần bấm trước: bấm lại thì chỉ mở lại trang đăng nhập, không tạo kết nối mới.
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [perm, setPerm] = useState<ConnectionPerm>(t.defaultPerm)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const popup = useSignInPopup(() => { toast.success(tr('toast.connected')); onClose() })
  useEffect(() => () => popup.reset(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const oauth = t.auth.type === 'oauth'
  const fieldList = t.auth.fields ?? []
  const missing = fieldList.some((f) => !f.optional && !(fields[f.key] ?? '').trim())
  const blocked = (perm === 'full' && !confirmed) || missing
  const waiting = popup.state === 'waiting'

  function submit() {
    setError(null)
    if (pendingId) {
      signin.mutate(pendingId, { onSuccess: (r) => popup.start(pendingId, r.url), onError: (e) => setError(e.message) })
      return
    }
    const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.trim()))
    create.mutate(
      { connectorId: t.id, fields: clean, perm },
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
        <div className="flex items-center gap-3">
          <ServiceLogo domain={t.domain} color={t.color} name={t.name} size={44} />
          <div className="min-w-0 text-left">
            <DialogTitle>{t.name}</DialogTitle>
            <DialogDescription>{t.description}</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      {t.steps?.length ? (
        <ol className="space-y-2">
          {t.steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">{i + 1}</span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p>{s.text}</p>
                {s.link ? (
                  <Button variant="outline" size="sm" asChild>
                    <a href={s.link} target="_blank" rel="noreferrer">{s.linkLabel ?? tr('connect.openPage')}<ExternalLink aria-hidden /></a>
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {t.requires ? <p className="text-xs text-muted-foreground">{tr('connect.needs', { req: t.requires })}</p> : null}

      {fieldList.length ? (
        <div className="space-y-3">
          {fieldList.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`f-${f.key}`}>{f.optional ? tr('connect.optional', { label: f.label }) : f.label}</Label>
              <SecretInput
                id={`f-${f.key}`} value={fields[f.key] ?? ''} placeholder={f.placeholder}
                secret={f.secret ?? t.auth.type === 'apikey'} onChange={(v) => setFields((p) => ({ ...p, [f.key]: v }))}
              />
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label>{tr('connect.botPerm')}</Label>
        <PermPicker value={perm} onChange={setPerm} risk={t.risk} confirmed={confirmed} onConfirmedChange={setConfirmed} />
      </div>

      {t.risk && perm !== 'full' ? (
        <Alert><TriangleAlert aria-hidden /><AlertDescription>{t.risk}</AlertDescription></Alert>
      ) : null}

      {oauth ? (
        <p className="text-xs text-muted-foreground">
          {tr('connect.oauthHint', { name: t.name })}
        </p>
      ) : null}

      {error ? <Alert variant="destructive"><TriangleAlert aria-hidden /><AlertDescription>{error}</AlertDescription></Alert> : null}
      {popup.state === 'waiting' || popup.state === 'failed' ? (
        <Waiting blockedUrl={popup.blockedUrl} failed={popup.state === 'failed'} onRetry={popup.reset} />
      ) : null}

      <Button size={oauth ? 'lg' : 'default'} className="w-full" disabled={blocked || create.isPending || waiting} onClick={submit}>
        {create.isPending ? <><Loader2 className="animate-spin" aria-hidden />{tr('connect.checking')}</> : oauth ? tr('connect.connectWith', { name: t.name }) : tr('connect.connect')}
      </Button>
    </DialogContent>
  )
}
