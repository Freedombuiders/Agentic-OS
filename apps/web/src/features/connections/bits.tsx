import { useId, useState } from 'react'
import { Eye, EyeOff, KeyRound, Loader2, Plus, Terminal, TriangleAlert, Unlock, X, Zap } from 'lucide-react'
import {
  CONNECTION_PERMS, HEADER_SUGGESTIONS,
  type ConnectionPerm, type ConnectionStatus, type ConnectorTemplate,
} from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { connectionsI18n } from '@/i18n/connections'

export const PERM_LABELS: Record<ConnectionPerm, { label: string; hint: string }> = {
  readonly: { label: 'Read only', hint: 'Bots can only look at data. Anything that creates, edits, sends or deletes is blocked.' },
  draft: { label: 'Drafts', hint: 'Bots can create and edit ordinary data. Sending, posting, deleting and money stay blocked.' },
  full: { label: 'Full access', hint: 'Bots act for real: send, post, delete, pay. Turn on only if you understand the risk.' },
}
export const STATUS_LABELS: Record<ConnectionStatus, string> = {
  ok: 'Running', needs_signin: 'Needs sign-in', error: 'Error', unknown: 'Not checked', disabled: 'Off',
}
export const CATEGORY_LABELS_EN: Record<string, string> = {
  'ung-dung': 'App store', 'cong-viec': 'Work', 'van-phong': 'Office', marketing: 'Marketing', 'sang-tao': 'Creative',
  'ban-hang': 'Sales', 'du-lieu': 'Data collection', 'lap-trinh': 'Coding',
}

const DOT: Record<ConnectionStatus, string> = {
  ok: 'bg-emerald-500', needs_signin: 'bg-red-500', error: 'bg-amber-500', unknown: 'bg-zinc-400', disabled: 'bg-zinc-400',
}

export function StatusDot({ status }: { status: ConnectionStatus }) {
  const t = connectionsI18n.useT()
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn('size-2 rounded-full', DOT[status])} aria-hidden />
      {t(`status.${status}`)}
    </span>
  )
}

export function PermBadge({ perm }: { perm: ConnectionPerm }) {
  const t = connectionsI18n.useT()
  return (
    <Badge variant={perm === 'full' ? 'destructive' : 'secondary'}>
      {perm === 'full' ? <Unlock aria-hidden /> : null}
      {t(`perm.${perm}.label`)}
    </Badge>
  )
}

export function AuthBadge({ t: tpl }: { t: ConnectorTemplate }) {
  const tr = connectionsI18n.useT()
  if (tpl.id === 'smtp') return <Badge variant="outline"><KeyRound aria-hidden />{tr('auth.smtp')}</Badge>
  if (tpl.transport === 'stdio' && tpl.auth.type === 'apikey') return <Badge variant="outline"><KeyRound aria-hidden />{tr('auth.localKey')}</Badge>
  if (tpl.transport === 'stdio') return <Badge variant="outline"><Terminal aria-hidden />{tr('auth.local')}</Badge>
  if (tpl.auth.type === 'oauth') return <Badge variant="secondary"><Zap aria-hidden />{tr('auth.oauth')}</Badge>
  if (tpl.auth.type === 'apikey') return <Badge variant="outline"><KeyRound aria-hidden />{tr('auth.apikey')}</Badge>
  return <Badge variant="outline">{tr('auth.open')}</Badge>
}

/** Chọn 3 mức quyền. Toàn quyền cần tick xác nhận (confirmed) — cha giữ trạng thái và chặn nút gửi. */
export function PermPicker({
  value, onChange, risk, confirmed, onConfirmedChange,
}: {
  value: ConnectionPerm
  onChange: (p: ConnectionPerm) => void
  risk?: string
  confirmed: boolean
  onConfirmedChange: (v: boolean) => void
}) {
  const t = connectionsI18n.useT()
  const id = useId()
  return (
    <div className="space-y-2">
      <ToggleGroup
        type="single" variant="outline" spacing={0} value={value} className="w-full sm:w-auto"
        onValueChange={(v) => { if (v) { onChange(v as ConnectionPerm); onConfirmedChange(false) } }}
      >
        {CONNECTION_PERMS.map((p) => (
          <ToggleGroupItem
            key={p} value={p}
            className={cn('flex-1 px-3 sm:flex-none', p === 'full' && 'data-[state=on]:bg-destructive/10 data-[state=on]:text-destructive')}
          >
            {t(`perm.${p}.label`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="text-xs text-muted-foreground">{t(`perm.${value}.hint`)}</p>
      {value === 'full' ? (
        <div className="space-y-2">
          {risk ? (
            <Alert variant="destructive"><TriangleAlert aria-hidden /><AlertDescription>{risk}</AlertDescription></Alert>
          ) : null}
          <div className="flex items-center gap-2">
            <Checkbox id={id} checked={confirmed} onCheckedChange={(c) => onConfirmedChange(c === true)} />
            <Label htmlFor={id} className="text-sm font-normal">{t('perm.understandRisk')}</Label>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function SecretInput({
  id, value, onChange, secret = true, placeholder,
}: { id?: string; value: string; onChange: (v: string) => void; secret?: boolean; placeholder?: string }) {
  const t = connectionsI18n.useT()
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        type={secret && !show ? 'password' : 'text'} autoComplete="off" spellCheck={false} className={secret ? 'pr-9' : undefined}
      />
      {secret ? (
        <button
          type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? t('secret.hide') : t('secret.show')}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      ) : null}
    </div>
  )
}

export interface KeyValueRow { k: string; v: string }
export const toKeyValueRows = (o: Record<string, string>): KeyValueRow[] => Object.entries(o).map(([k, v]) => ({ k, v }))
export const fromKeyValueRows = (r: KeyValueRow[]) => Object.fromEntries(r.filter((x) => x.k.trim()).map((x) => [x.k.trim(), x.v]))

export function KeyValueRows({
  label, rows, onChange, nameLabel, suggest, savedKeys,
}: {
  label: string
  rows: KeyValueRow[]
  onChange: (r: KeyValueRow[]) => void
  nameLabel: string
  suggest?: boolean
  savedKeys?: ReadonlySet<string>
}) {
  const t = connectionsI18n.useT()
  const listId = useId()
  const set = (i: number, p: Partial<KeyValueRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {suggest ? <datalist id={listId}>{HEADER_SUGGESTIONS.map((h) => <option key={h} value={h} />)}</datalist> : null}
      {rows.map((r, i) => {
        const isSaved = !!savedKeys?.has(r.k.trim())
        return (
          <div key={i} className="flex items-center gap-2">
            <Input
              list={suggest ? listId : undefined}
              value={r.k}
              onChange={(e) => set(i, { k: e.target.value })}
              placeholder={nameLabel}
              className="min-w-0 flex-1"
              spellCheck={false}
              autoComplete="off"
            />
            <div className="min-w-0 flex-1">
              <SecretInput
                value={r.v}
                onChange={(v) => set(i, { v })}
                placeholder={isSaved ? t('sheet.savedKeepPlaceholder') : t('link.value')}
              />
            </div>
            <Button
              type="button" variant="ghost" size="icon" aria-label={t('link.removeRow')}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
            >
              <X aria-hidden />
            </Button>
          </div>
        )
      })}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { k: '', v: '' }])}>
        <Plus aria-hidden />{t('link.addRow')}
      </Button>
    </div>
  )
}

export function Waiting({ blockedUrl, failed, onRetry }: { blockedUrl: string | null; failed: boolean; onRetry?: () => void }) {
  const t = connectionsI18n.useT()
  if (failed) {
    return (
      <Alert variant="destructive">
        <TriangleAlert aria-hidden />
        <AlertDescription>
          {t('wait.failed')} {onRetry ? <button type="button" className="underline" onClick={onRetry}>{t('wait.tryAgain')}</button> : null}
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <Alert>
      <Loader2 className="animate-spin" aria-hidden />
      <AlertDescription>
        <span>{t('wait.waiting')}</span>
        {blockedUrl ? (
          <span className="block">
            {t('wait.popupBlocked')}{' '}
            <a href={blockedUrl} target="_blank" rel="noreferrer" className="underline">{t('wait.openSignin')}</a>
          </span>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
