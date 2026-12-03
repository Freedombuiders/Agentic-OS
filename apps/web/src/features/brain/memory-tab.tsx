import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ChevronDown, ChevronRight, TriangleAlert, Undo2 } from 'lucide-react'
import {
  MEMORY_TYPES, type MemoryAction, type MemoryEvent, type MemoryItem, type MemoryType,
} from '@aios/shared'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { brainI18n } from '@/i18n/brain'
import { intlLocale, useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { errMsg, fmtDateTime } from './brain-api'
import {
  useAddMemory, useForgetMemory, useMemory, useMemorySettings, useUndoMemory, useUpdateMemory,
} from './memory-api'

const ACTION_KEYS: Record<MemoryAction, 'memory.action.add' | 'memory.action.update' | 'memory.action.forget' | 'memory.action.undo'> = {
  add: 'memory.action.add',
  update: 'memory.action.update',
  forget: 'memory.action.forget',
  undo: 'memory.action.undo',
}

const TYPE_KEYS: Record<MemoryType, {
  label: 'memory.type.ve-ban.label' | 'memory.type.so-thich.label' | 'memory.type.doanh-nghiep.label' | 'memory.type.quyet-dinh.label'
  hint: 'memory.type.ve-ban.hint' | 'memory.type.so-thich.hint' | 'memory.type.doanh-nghiep.hint' | 'memory.type.quyet-dinh.hint'
}> = {
  've-ban': { label: 'memory.type.ve-ban.label', hint: 'memory.type.ve-ban.hint' },
  'so-thich': { label: 'memory.type.so-thich.label', hint: 'memory.type.so-thich.hint' },
  'doanh-nghiep': { label: 'memory.type.doanh-nghiep.label', hint: 'memory.type.doanh-nghiep.hint' },
  'quyet-dinh': { label: 'memory.type.quyet-dinh.label', hint: 'memory.type.quyet-dinh.hint' },
}

export function MemoryTab() {
  const t = brainI18n.useT()
  const q = useMemory()
  const settings = useMemorySettings()
  if (q.isLoading) return <Skeleton className="h-64 w-full" />
  if (q.isError || !q.data) {
    return (
      <Alert variant="destructive"><TriangleAlert /><AlertTitle>{t('common.serverNotReady')}</AlertTitle><AlertDescription>{errMsg(q.error)}</AlertDescription></Alert>
    )
  }
  const d = q.data
  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="text-sm text-muted-foreground">{t('memory.intro')}</p>
        <label className="flex shrink-0 items-start gap-2">
          <Switch
            checked={d.learning}
            disabled={settings.isPending || !!d.error}
            onCheckedChange={(v) => settings.mutate(v, { onError: (e) => toast.error(errMsg(e)) })}
          />
          <span className="text-sm">
            {t('memory.learningLabel')}
            <span className="block text-xs text-muted-foreground">{t('memory.learningHint')}</span>
          </span>
        </label>
      </div>

      {d.error && (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertTitle>{t('memory.unavailableTitle')}</AlertTitle>
          <AlertDescription>
            {d.error} <Link className="underline" to="/brain?tab=folders">{t('memory.openFolders')}</Link>
          </AlertDescription>
        </Alert>
      )}

      <Receipts events={d.events} />
      {!d.error && <AddBox />}
      {!d.error && <Groups items={d.items} />}
      <IndexBlock text={d.indexText} />
    </div>
  )
}

function Receipts({ events }: { events: MemoryEvent[] }) {
  const t = brainI18n.useT()
  const locale = useLocale()
  const undo = useUndoMemory()
  const [all, setAll] = useState(false)
  const shown = all ? events : events.slice(0, 8)
  const who = (by: string) =>
    by === 'owner' ? t('memory.whoOwner') : by.startsWith('bot:') ? t('memory.whoBot', { name: by.slice(4) }) : by.replace(':', ' ')
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{t('memory.recentTitle')}</h3>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('memory.recentEmpty')}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {shown.map((ev) => (
            <li key={ev.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm', ev.undoneAt && 'text-muted-foreground')}>
              <span className="min-w-0 flex-1 break-words">
                {t(ACTION_KEYS[ev.action])}: <b className={cn('font-semibold', ev.undoneAt && 'font-normal')}>{ev.title}</b>
                <span className="text-muted-foreground"> · {who(ev.by)} · {fmtDateTime(ev.at, locale)}</span>
              </span>
              {ev.undoneAt ? (
                <span className="text-xs">{t('memory.revertedBadge')}</span>
              ) : ev.canUndo ? (
                <Button
                  size="sm" variant="ghost" disabled={undo.isPending}
                  onClick={() => undo.mutate(ev.id, { onSuccess: (r) => toast.success(r.message), onError: (e) => toast.error(errMsg(e)) })}
                >
                  <Undo2 /> {t('memory.revert')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {events.length > 8 && (
        <Button size="sm" variant="ghost" onClick={() => setAll((v) => !v)}>{all ? t('memory.showLess') : t('memory.showMore')}</Button>
      )}
    </section>
  )
}

function TypeSelect({ value, onChange }: { value: MemoryType; onChange: (t: MemoryType) => void }) {
  const t = brainI18n.useT()
  return (
    <Select value={value} onValueChange={(v) => onChange(v as MemoryType)}>
      <SelectTrigger className="w-full sm:w-64"><SelectValue /></SelectTrigger>
      <SelectContent>
        {MEMORY_TYPES.map((mt) => <SelectItem key={mt} value={mt}>{t(TYPE_KEYS[mt].label)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

function AddBox() {
  const t = brainI18n.useT()
  const add = useAddMemory()
  const [type, setType] = useState<MemoryType>('doanh-nghiep')
  const [text, setText] = useState('')
  const [title, setTitle] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = () => {
    setErr(null)
    add.mutate(
      { type, text: text.trim(), title: title.trim() || undefined },
      {
        onSuccess: (r) => {
          if (r.item) { toast.success(r.message); setText(''); setTitle('') } else setErr(r.message)
        },
        onError: (e) => setErr(errMsg(e)),
      },
    )
  }
  return (
    <section className="space-y-2 rounded-md border p-3">
      <h3 className="text-sm font-medium">{t('memory.addTitle')}</h3>
      <TypeSelect value={type} onChange={setType} />
      <p className="text-xs text-muted-foreground">{t(TYPE_KEYS[type].hint)}</p>
      <Textarea aria-label={t('memory.addTextAria')} placeholder={t('memory.addTextPlaceholder')} rows={3} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} />
      <Input aria-label={t('memory.titleAria')} placeholder={t('memory.titlePlaceholder')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      {err && <p className="text-sm text-destructive" role="alert">{err}</p>}
      <Button disabled={add.isPending || text.trim().length < 3} onClick={submit}>{t('memory.rememberBtn')}</Button>
    </section>
  )
}

function Groups({ items }: { items: MemoryItem[] }) {
  const t = brainI18n.useT()
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const filtered = useMemo(
    () => (items.length > 8 && needle ? items.filter((i) => `${i.title} ${i.text}`.toLowerCase().includes(needle)) : items),
    [items, needle],
  )
  return (
    <section className="space-y-4">
      {items.length > 8 && <Input aria-label={t('memory.searchAria')} placeholder={t('memory.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />}
      {MEMORY_TYPES.map((mt) => {
        const list = filtered.filter((i) => i.type === mt)
        return (
          <div key={mt} className="space-y-2">
            <div>
              <h3 className="text-sm font-medium">{t(TYPE_KEYS[mt].label)} <Badge variant="secondary">{list.length}</Badge></h3>
              <p className="text-xs text-muted-foreground">{t(TYPE_KEYS[mt].hint)}</p>
            </div>
            {list.length === 0 ? <p className="text-sm text-muted-foreground">{t('memory.emptyGroup')}</p> : (
              <div className="grid gap-2 lg:grid-cols-2">{list.map((i) => <MemoryCard key={i.path} item={i} />)}</div>
            )}
          </div>
        )
      })}
    </section>
  )
}

function MemoryCard({ item }: { item: MemoryItem }) {
  const t = brainI18n.useT()
  const locale = useLocale()
  const update = useUpdateMemory()
  const forget = useForgetMemory()
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [text, setText] = useState(item.text)
  const [title, setTitle] = useState(item.title)
  const [type, setType] = useState<MemoryType>(item.type)
  const [err, setErr] = useState<string | null>(null)

  const sourceLabel = (s: string) =>
    s === 'owner' ? t('memory.sourceOwner') : s.startsWith('bot:') ? t('memory.whoBot', { name: s.slice(4) }) : s.replace(':', ' ')

  const startEdit = () => { setText(item.text); setTitle(item.title); setType(item.type); setErr(null); setEditing(true) }
  const save = () =>
    update.mutate(
      { path: item.path, text: text.trim(), title: title.trim() || undefined, type },
      {
        onSuccess: (r) => { if (r.item) { toast.success(r.message); setEditing(false) } else setErr(r.message) },
        onError: (e) => setErr(errMsg(e)),
      },
    )

  if (editing) {
    return (
      <div className="space-y-2 rounded-md border p-3">
        <TypeSelect value={type} onChange={setType} />
        <Input aria-label={t('memory.titleAria')} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <Textarea aria-label={t('memory.contentAria')} rows={4} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} />
        {err && <p className="text-sm text-destructive" role="alert">{err}</p>}
        <div className="flex gap-2">
          <Button size="sm" disabled={update.isPending || text.trim().length < 3 || !title.trim()} onClick={save}>{t('common.save')}</Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="font-medium break-words">{item.title}</div>
      {/* Tiêu đề tự rút từ nội dung thì không in lại nội dung trùng. */}
      {!(item.text.replace(/\s+/g, ' ').trim() === item.title.trim()) && (
        <p className={cn('text-sm whitespace-pre-wrap break-words text-muted-foreground', !open && 'line-clamp-3')}>{item.text}</p>
      )}
      {(item.text.length > 160 || item.text.split('\n').length > 3) && (
        <button className="text-xs text-primary hover:underline" onClick={() => setOpen((v) => !v)}>{open ? t('memory.showLess') : t('memory.showFull')}</button>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">{sourceLabel(item.source)}</Badge>
        <span>{fmtDateTime(item.updatedAt, locale)}</span>
        <span className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" onClick={startEdit}>{t('common.edit')}</Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirm(true)}>{t('memory.forget')}</Button>
        </span>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('memory.forgetTitle', { title: item.title })}</AlertDialogTitle>
            <AlertDialogDescription>{t('memory.forgetDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('memory.keep')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => forget.mutate(item.path, { onSuccess: (r) => toast.success(r.message), onError: (e) => toast.error(errMsg(e)) })}
            >
              {t('memory.forget')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function IndexBlock({ text }: { text: string }) {
  const t = brainI18n.useT()
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const countStr = text.length.toLocaleString(intlLocale(locale))
  const charsLabel = text.length === 1 ? t('memory.charOne', { count: countStr }) : t('memory.charMany', { count: countStr })
  return (
    <section className="space-y-2">
      <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown /> : <ChevronRight />} {t('memory.indexTitle')}
        <span className="text-xs text-muted-foreground">{charsLabel}</span>
      </Button>
      {open && <pre className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap break-words">{text || t('memory.indexEmpty')}</pre>}
    </section>
  )
}
