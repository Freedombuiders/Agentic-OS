import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, ExternalLink, Loader2 } from 'lucide-react'
import { DEFAULT_JARVIS_VOICE, GEMINI_LIVE_VOICES, OPENAI_LIVE_VOICES, type JarvisStatus, type LiveProvider } from '@aios/shared'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { jarvisI18n } from '@/i18n/jarvis'
import { useJarvis } from './jarvis-context'

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : jarvisI18n.t('settings.errGeneric'))

const PROVIDERS: { id: LiveProvider; name: string; noteKey: 'settings.provider.geminiNote' | 'settings.provider.openaiNote'; link: string }[] = [
  { id: 'gemini', name: 'Gemini Live', noteKey: 'settings.provider.geminiNote', link: 'https://aistudio.google.com/apikey' },
  { id: 'openai', name: 'OpenAI GPT-Live', noteKey: 'settings.provider.openaiNote', link: 'https://platform.openai.com/api-keys' },
]

function Row({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-medium', ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400')}>{value}</span>
    </div>
  )
}

function KeyField({ provider, saved, last4 }: { provider: (typeof PROVIDERS)[number]; saved: boolean; last4: string | null }) {
  const t = jarvisI18n.useT()
  const { refetchStatus } = useJarvis()
  const [val, setVal] = useState('')
  const field = provider.id === 'gemini' ? 'geminiKey' : 'openaiKey'
  const m = useMutation({
    mutationFn: (key: string) => api<JarvisStatus>('/jarvis/live', { method: 'PUT', body: JSON.stringify({ [field]: key }) }),
    onSuccess: (_d, key) => {
      toast.success(key ? t('settings.keySaved') : t('settings.keyRemoved'))
      setVal('')
      refetchStatus()
    },
    onError: err,
  })
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium">{t('settings.keyLabel', { provider: provider.name.split(' ')[0] })}</span>
        <a href={provider.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
          {t('settings.getKey')} <ExternalLink className="size-3" />
        </a>
      </div>
      <div className="flex gap-2">
        <Input
          type="password"
          autoComplete="off"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={saved ? t('settings.keySavedPlaceholder', { last4: last4 ?? '' }) : t('settings.pasteKeyPlaceholder')}
        />
        <Button size="sm" disabled={!val.trim() || m.isPending} onClick={() => m.mutate(val.trim())}>
          {m.isPending ? <Loader2 className="animate-spin" /> : t('settings.save')}
        </Button>
      </div>
      {saved && (
        <button type="button" disabled={m.isPending} onClick={() => m.mutate('')} className="text-xs text-destructive hover:underline">
          {t('settings.removeKey')}
        </button>
      )}
    </div>
  )
}

function CeoPicker({ status, onDone }: { status: JarvisStatus | undefined; onDone: () => void }) {
  const t = jarvisI18n.useT()
  const bots = useQuery({
    queryKey: ['genbot-bots-lite'],
    queryFn: () => api<{ id: string; name: string; description: string }[]>('/genbot/bots'),
    staleTime: 60_000,
  })
  const pick = useMutation({
    mutationFn: (botId: string) => api<JarvisStatus>('/jarvis/ceo', { method: 'PUT', body: JSON.stringify({ botId }) }),
    onSuccess: () => {
      toast.success(t('settings.ceoUpdated'))
      onDone()
    },
    onError: err,
  })
  return (
    <div className="space-y-1.5">
      <div className="text-sm font-medium">{t('settings.chatTabTalksTo')}</div>
      <Select value={status?.ceo?.id ?? undefined} onValueChange={(v) => pick.mutate(v)}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={bots.isLoading ? t('settings.loadingBots') : t('settings.chooseBot')} />
        </SelectTrigger>
        <SelectContent>
          {(bots.data ?? []).map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{t('settings.ceoHint')}</p>
      {status?.ceo?.id && !status.ceo.soulOk ? (
        <div className="flex items-start justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2">
          <p className="text-xs text-muted-foreground">{t('settings.ceoScreenMissing')}</p>
          <Button size="sm" variant="outline" disabled={pick.isPending} onClick={() => pick.mutate(status.ceo.id!)}>
            {pick.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {t('settings.ceoScreenApply')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export function JarvisSettings({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = jarvisI18n.useT()
  const { status, refetchStatus } = useJarvis()
  const setup = useMutation({
    mutationFn: () => api<JarvisStatus>('/jarvis/setup', { method: 'POST' }),
    onSuccess: () => {
      toast.success(t('settings.botReady'))
      refetchStatus()
    },
    onError: err,
  })
  const live = useMutation({
    mutationFn: (body: { provider?: LiveProvider; voice?: string }) => api<JarvisStatus>('/jarvis/live', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: refetchStatus,
    onError: err,
  })
  const provider: LiveProvider | null = status?.live.provider === 'gemini' || status?.live.provider === 'openai' ? status.live.provider : null
  const voices = provider === 'openai' ? OPENAI_LIVE_VOICES : GEMINI_LIVE_VOICES
  const hasBot = !!status?.bot.exists
  const botText = !hasBot ? t('settings.botNotCreated') : status?.bot.soulOk ? t('settings.botCreated') : t('settings.botSoulUpdate')

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t('settings.title')}</SheetTitle>
          <SheetDescription>{t('settings.desc')}</SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          <div className="space-y-2 rounded-lg border p-3">
            <Row label="GenBot" value={status?.genbot.running ? t('settings.running') : t('settings.notRunning')} ok={!!status?.genbot.running} />
            <Row label={t('settings.botJarvis')} value={botText} ok={hasBot && !!status?.bot.soulOk} />
            {!(hasBot && status?.bot.soulOk) && (
              <Button size="sm" className="w-full" disabled={!status?.genbot.running || setup.isPending} onClick={() => setup.mutate()}>
                {setup.isPending && <Loader2 className="animate-spin" />}
                {hasBot ? t('settings.updateSoul') : t('settings.createJarvisBot')}
              </Button>
            )}
          </div>

          <CeoPicker status={status} onDone={refetchStatus} />

          <div className="space-y-2">
            <div className="text-sm font-medium">{t('settings.voiceProvider')}</div>
            <div className="grid gap-2">
              {PROVIDERS.map((p) => {
                const sel = provider === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => live.mutate({ provider: p.id, voice: DEFAULT_JARVIS_VOICE[p.id] })}
                    className={cn('flex items-start gap-3 rounded-lg border p-3 text-left transition-colors', sel ? 'border-primary bg-primary/5' : 'hover:bg-muted/50')}
                  >
                    <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border', sel && 'border-primary bg-primary text-primary-foreground')}>
                      {sel && <Check className="size-3" />}
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">{t(p.noteKey)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
            {status?.live.provider === 'other' && <p className="text-xs text-amber-600">{t('settings.otherProviderWarn')}</p>}
          </div>

          <div className="space-y-4">
            <KeyField provider={PROVIDERS[0]} saved={!!status?.live.geminiKey.configured} last4={status?.live.geminiKey.last4 ?? null} />
            <KeyField provider={PROVIDERS[1]} saved={!!status?.live.openaiKey.configured} last4={status?.live.openaiKey.last4 ?? null} />
          </div>

          {provider && (
            <div className="space-y-1.5">
              <div className="text-sm font-medium">{t('settings.voice')}</div>
              <Select value={status?.live.voice} onValueChange={(v) => live.mutate({ voice: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t('settings.chooseVoice')} />
                </SelectTrigger>
                <SelectContent>
                  {voices.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <p className="text-xs text-muted-foreground">{t('settings.keyStorageNote')}</p>
        </div>
      </SheetContent>
    </Sheet>
  )
}
