import { useEffect, useId, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, Cpu, Globe, Images, KeyRound, Loader2, Play, RefreshCw, Square, Volume2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  VIENEU_CLOUD_MODEL,
  VIENEU_CLOUD_URL,
  lookReferences,
  personaPhotos,
  type BrainRef,
  type MarketingPersona,
  type MarketingWorkspace,
  type PersonaLook,
  type PersonaVoice,
  type VoiceCatalogItem,
} from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { marketingI18n } from '@/i18n/marketing'
import { SelectField, fmtVoice, providerLabel } from './fields'
import { LanguageVoices } from './language-voices'
import { assetUrl, slug, useWorkspaceVoices, workspaceApi } from './workspace-api'

const KIND_KEYS: Record<PersonaLook['kind'], `persona.kind.${PersonaLook['kind']}`> = {
  cartoon: 'persona.kind.cartoon',
  comic: 'persona.kind.comic',
  heygen: 'persona.kind.heygen',
  photo: 'persona.kind.photo',
}

const isImageRef = (r: BrainRef) => /\.(png|jpe?g|webp)$/i.test(r.path)

function formatOptionText(v: VoiceCatalogItem, t: ReturnType<typeof marketingI18n.useT>): string {
  const prefix = v.custom ? '★ ' : ''
  const meta = v.description || (v.gender ? t('persona.genderVoice', { gender: v.gender }) : '')
  return meta ? `${prefix}${v.name} — ${meta}` : `${prefix}${v.name}`
}

/** Nút nghe thử: gọi server đọc một câu mẫu bằng giọng đang chọn rồi phát ngay. */
function VoicePreviewButton({ input, disabled }: { input: { provider: 'vieneu' | 'vieneu-local'; voiceId: string; apiBaseUrl?: string; model?: string }; disabled?: boolean }) {
  const t = marketingI18n.useT()
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle')
  const audio = useRef<HTMLAudioElement | null>(null)
  const url = useRef<string | null>(null)
  const stop = () => {
    audio.current?.pause()
    audio.current = null
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = null
    setState('idle')
  }
  useEffect(() => stop, [])
  async function play() {
    if (state === 'playing') return stop()
    setState('loading')
    try {
      const blob = await workspaceApi.previewVoice(input)
      stop()
      url.current = URL.createObjectURL(blob)
      const a = new Audio(url.current)
      audio.current = a
      a.onended = stop
      await a.play()
      setState('playing')
    } catch (e) {
      stop()
      toast.error((e as Error).message)
    }
  }
  return (
    <Button type="button" size="sm" variant="outline" disabled={disabled || state === 'loading' || !input.voiceId} onClick={() => void play()}
      aria-label={state === 'playing' ? t('persona.stopPreviewAria') : t('persona.previewVoiceAria', { id: input.voiceId })}>
      {state === 'loading' ? <Loader2 className="animate-spin" aria-hidden /> : state === 'playing' ? <Square aria-hidden /> : <Play aria-hidden />}
      {state === 'playing' ? t('persona.stop') : t('persona.preview')}
    </Button>
  )
}

function withCurrentOption(items: VoiceCatalogItem[], voiceId: string | undefined, fallbackDesc: string): VoiceCatalogItem[] {
  const id = voiceId?.trim()
  if (!id || items.some((x) => x.id === id)) return items
  return [{ id, name: id, description: fallbackDesc, custom: true }, ...items]
}

export function PersonaCard({
  persona: p,
  w,
  onEdit,
  onSaved,
}: {
  persona: MarketingPersona
  w: MarketingWorkspace
  onEdit: () => void
  onSaved: (next: MarketingWorkspace) => void
}) {
  const t = marketingI18n.useT()
  const [lightbox, setLightbox] = useState<{ title: string; items: BrainRef[]; index: number } | null>(null)
  const photos = personaPhotos(p).filter(isImageRef)
  const usedBy = w.catalog.brands.filter((b) => b.personaIds.includes(p.id)).map((b) => b.name).join(', ')

  return (
    <>
      <Card className="rounded-[14px] shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-xl">{p.name}</CardTitle>
            <p className="text-sm text-muted-foreground">{p.description || t('persona.noDesc')}</p>
            {p.identity && <p className="text-xs leading-relaxed text-muted-foreground">{p.identity}</p>}
            <p className="text-xs text-muted-foreground">{t('persona.usedBy', { brands: usedBy || t('persona.noBrandAssigned') })}</p>
          </div>
          <Button variant="outline" onClick={onEdit}>{t('persona.editBtn')}</Button>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* 1. Toàn bộ ảnh gốc / ảnh người thật tạo nên nhân vật */}
          <section className="space-y-2.5" aria-label={t('persona.sourcePhotosAria', { name: p.name })}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Images className="size-4 text-muted-foreground" aria-hidden />
                <h3 className="text-sm font-semibold">{t('persona.sourcePhotosTitle')}</h3>
                <Badge variant="secondary">{t('persona.photosCount', { n: photos.length })}</Badge>
              </div>
              {photos.length === 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={onEdit}>{t('persona.addSourcePhotos')}</Button>
              )}
            </div>
            {photos.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {photos.map((img, idx) => {
                  const isMain = !!p.portrait && p.portrait.folderId === img.folderId && p.portrait.path === img.path
                  const title = img.label || img.path.split('/').pop() || t('persona.photoFallback')
                  return (
                    <button
                      key={`${img.folderId}:${img.path}`}
                      type="button"
                      onClick={() => setLightbox({ title: t('persona.lightboxSourceTitle', { name: p.name }), items: photos, index: idx })}
                      className={`group relative flex flex-col overflow-hidden rounded-lg border p-1.5 text-left transition-colors hover:border-primary/60 hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring ${isMain ? 'border-primary/50 bg-primary/5' : 'bg-card'}`}
                    >
                      <div className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded bg-muted/60">
                        <img
                          src={assetUrl(img)}
                          alt={title}
                          loading="lazy"
                          className="max-h-full max-w-full object-contain transition-transform group-hover:scale-105"
                        />
                        {isMain && (
                          <span className="absolute top-1 left-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
                            {t('ws.mainPhoto')}
                          </span>
                        )}
                      </div>
                      <span className="mt-1.5 line-clamp-1 text-xs font-medium" title={title}>{title}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                {t('persona.noSourcePhotos')}
              </p>
            )}
          </section>

          {/* 2. Các diện mạo và toàn bộ tờ nhân vật / tư thế / cảnh mẫu */}
          {p.looks.length > 0 && (
            <section className="space-y-4" aria-label={t('persona.looksAria', { name: p.name })}>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">{t('persona.looksTitle')}</h3>
                <Badge variant="secondary">{t('persona.looksCount', { n: p.looks.length })}</Badge>
              </div>
              <div className="space-y-4">
                {p.looks.map((l) => {
                  const refs = lookReferences(l).filter(isImageRef)
                  return (
                    <div key={l.id} className="space-y-3 rounded-lg border p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-semibold">{l.name}</h4>
                            <Badge variant="outline">{t(KIND_KEYS[l.kind])} · {l.aspect}</Badge>
                            <Badge variant="secondary">{t('persona.photosCount', { n: refs.length })}</Badge>
                          </div>
                          {l.description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{l.description}</p>}
                        </div>
                      </div>
                      {refs.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
                          {refs.map((img, idx) => {
                            const isMain = !!l.reference && l.reference.folderId === img.folderId && l.reference.path === img.path
                            const title = img.label || img.path.split('/').pop() || l.name
                            return (
                              <button
                                key={`${img.folderId}:${img.path}`}
                                type="button"
                                onClick={() => setLightbox({ title: `${p.name} · ${l.name}`, items: refs, index: idx })}
                                className={`group flex flex-col overflow-hidden rounded-md border p-1.5 text-left transition-colors hover:border-primary/60 hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring ${isMain ? 'border-primary/50 bg-primary/5' : 'bg-card'}`}
                              >
                                <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded bg-muted/50">
                                  <img
                                    src={assetUrl(img)}
                                    alt={title}
                                    loading="lazy"
                                    className="max-h-full max-w-full object-contain transition-transform group-hover:scale-105"
                                  />
                                  {isMain && (
                                    <span className="absolute top-1 left-1 rounded bg-primary/90 px-1 py-0.5 text-[9px] font-medium text-primary-foreground">
                                      {t('persona.mainShort')}
                                    </span>
                                  )}
                                </div>
                                <span className="mt-1 line-clamp-1 text-[11px] text-muted-foreground group-hover:text-foreground" title={title}>
                                  {title}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">{t('persona.noLookPhotos')}</p>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* 3. Cài đặt giọng nói ngay tại đây: cả VieNeu API và VieNeu Local */}
          <PersonaVoicePanel persona={p} w={w} onSaved={onSaved} />
        </CardContent>
      </Card>

      {lightbox && (
        <ImageLightbox
          title={lightbox.title}
          items={lightbox.items}
          index={lightbox.index}
          onIndex={(index) => setLightbox((old) => (old ? { ...old, index } : null))}
          onClose={() => setLightbox(null)}
        />
      )}
    </>
  )
}

function PersonaVoicePanel({
  persona: p,
  w,
  onSaved,
}: {
  persona: MarketingPersona
  w: MarketingWorkspace
  onSaved: (next: MarketingWorkspace) => void
}) {
  const t = marketingI18n.useT()
  const apiVoice = p.voices.find((v) => v.provider === 'vieneu')
  const localVoice = p.voices.find((v) => v.provider === 'vieneu-local')
  const otherVoices = p.voices.filter((v) => v.provider !== 'vieneu' && v.provider !== 'vieneu-local')
  const activeVoice = p.voices.find((v) => v.id === p.defaultVoiceId) ?? p.voices[0] ?? null

  const [apiBaseUrl, setApiBaseUrl] = useState(apiVoice?.apiBaseUrl || 'http://127.0.0.1:8000/v1')
  const [apiModel, setApiModel] = useState(apiVoice?.model || 'vieneu-v3-turbo')
  const [localModel, setLocalModel] = useState(localVoice?.model || 'vieneu-v3-turbo')
  const apiUrlInputId = useId()
  const apiModelInputId = useId()
  const localModelInputId = useId()
  const keyInputId = useId()
  const [apiKey, setApiKey] = useState('')
  const qc = useQueryClient()
  const keyMutation = useMutation({
    mutationFn: (key: string | null) => workspaceApi.saveVieneuKey(key),
    onSuccess: (r) => {
      setApiKey('')
      void qc.invalidateQueries({ queryKey: ['marketing-workspace-voices'] })
      toast.success(r.hasKey ? t('persona.voice.keySaved') : t('persona.voice.keyRemoved'))
    },
    onError: (e: Error) => toast.error(e.message),
  })

  useEffect(() => {
    setApiBaseUrl(apiVoice?.apiBaseUrl || 'http://127.0.0.1:8000/v1')
    setApiModel(apiVoice?.model || 'vieneu-v3-turbo')
  }, [apiVoice?.apiBaseUrl, apiVoice?.model])

  useEffect(() => {
    setLocalModel(localVoice?.model || 'vieneu-v3-turbo')
  }, [localVoice?.model])

  const voicesQuery = useWorkspaceVoices(apiVoice?.apiBaseUrl)
  const catalog = voicesQuery.data

  const saveMutation = useMutation({
    mutationFn: (nextPersona: MarketingPersona) =>
      workspaceApi.savePersona({ folderId: w.folderId, hash: w.hash }, nextPersona, false),
    onSuccess: (r) => {
      onSaved(r.workspace)
      toast.success(t('persona.voice.savedToast'))
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const apiVoices = withCurrentOption(catalog?.vieneuApi.voices ?? [], apiVoice?.voiceId, t('persona.setInProfile'))
  const localVoices = withCurrentOption(catalog?.vieneuLocal.voices ?? [], localVoice?.voiceId, t('persona.setInProfile'))
  const selectedApiVoiceId = apiVoice?.voiceId || apiVoices[0]?.id || 'Hoàng'
  const selectedLocalVoiceId = localVoice?.voiceId || localVoices[0]?.id || 'Hoàng'

  function upsertProviderVoice(
    provider: 'vieneu' | 'vieneu-local',
    patch: { voiceId?: string; apiBaseUrl?: string; model?: string; makeActive?: boolean },
  ) {
    const existing = p.voices.find((v) => v.provider === provider)
    const fallbackId = provider === 'vieneu' ? selectedApiVoiceId : selectedLocalVoiceId
    const nextVoiceId = (patch.voiceId ?? existing?.voiceId ?? fallbackId).trim() || 'Hoàng'
    const catalogList = provider === 'vieneu' ? apiVoices : localVoices
    const matched = catalogList.find((x) => x.id === nextVoiceId)
    const nextName = matched?.name || nextVoiceId
    const id = existing?.id || `${slug(p.id)}-${provider === 'vieneu' ? 'vieneu-api' : 'vieneu-local'}`.slice(0, 60)
    const entry: PersonaVoice = {
      id,
      name: nextName,
      provider,
      voiceId: nextVoiceId,
      language: existing?.language || 'vi',
      pronunciation:
        existing?.pronunciation ||
        (provider === 'vieneu'
          ? `Đọc giọng ${nextName} qua VieNeu API (/v1/audio/speech).`
          : `Đọc giọng ${nextName} trực tiếp bằng VieNeu Local trên máy.`),
      ...(provider === 'vieneu'
        ? {
            apiBaseUrl: (patch.apiBaseUrl ?? existing?.apiBaseUrl ?? apiBaseUrl).trim() || 'http://127.0.0.1:8000/v1',
            model: (patch.model ?? existing?.model ?? apiModel).trim() || 'vieneu-v3-turbo',
          }
        : {
            model: (patch.model ?? existing?.model ?? localModel).trim() || 'vieneu-v3-turbo',
          }),
    }
    const nextVoices = existing ? p.voices.map((v) => (v.id === existing.id ? entry : v)) : [...p.voices, entry]
    const nextDefault = patch.makeActive || !p.defaultVoiceId ? entry.id : p.defaultVoiceId
    saveMutation.mutate({ ...p, voices: nextVoices, defaultVoiceId: nextDefault })
  }

  function selectActiveVoice(voiceId: string) {
    if (p.defaultVoiceId === voiceId) return
    saveMutation.mutate({ ...p, defaultVoiceId: voiceId })
  }

  const isCloudUrl = /vieneu\.io/i.test(apiBaseUrl)
  const apiStatus = !catalog ? null
    : catalog.vieneuApi.cloud
      ? catalog.vieneuApi.online && catalog.vieneuApi.hasKey ? { label: t('persona.voice.cloudConnected'), on: true }
        : !catalog.vieneuApi.hasKey ? { label: t('persona.voice.cloudNeedsKey'), on: false }
        : { label: catalog.vieneuApi.error ?? t('persona.voice.cloudUnreachable'), on: false }
      : catalog.vieneuApi.online ? { label: t('persona.voice.serverRunning'), on: true } : { label: t('persona.voice.serverOff'), on: false }

  const isApiActive = activeVoice?.provider === 'vieneu'
  const isLocalActive = activeVoice?.provider === 'vieneu-local'
  const apiConfigDirty =
    apiBaseUrl.trim() !== (apiVoice?.apiBaseUrl || 'http://127.0.0.1:8000/v1') ||
    apiModel.trim() !== (apiVoice?.model || 'vieneu-v3-turbo')
  const localConfigDirty = localModel.trim() !== (localVoice?.model || 'vieneu-v3-turbo')

  return (
    <section className="space-y-3 rounded-[14px] border bg-muted/20 p-4" aria-label={t('persona.voice.sectionAria', { name: p.name })}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Volume2 className="size-4 text-muted-foreground" aria-hidden />
          <h3 className="text-sm font-semibold">{t('persona.voice.sectionTitle')}</h3>
          {activeVoice ? (
            <Badge variant="default">{t('persona.voice.selected', { voice: fmtVoice(activeVoice) })}</Badge>
          ) : (
            <Badge variant="outline">{t('persona.voice.noDefault')}</Badge>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={voicesQuery.isFetching}
          onClick={() => void voicesQuery.refetch()}
        >
          <RefreshCw className={voicesQuery.isFetching ? 'animate-spin' : ''} aria-hidden />
          {t('persona.voice.checkVoices')}
        </Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Cột 1: VieNeu API */}
        <div className={`space-y-3 rounded-lg border bg-card p-3.5 transition-colors ${isApiActive ? 'border-primary ring-1 ring-primary/30' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-sm font-semibold">VieNeu API</span>
              {apiStatus ? (
                <Badge variant={apiStatus.on ? 'default' : 'outline'} className="text-[11px]">{apiStatus.label}</Badge>
              ) : null}
            </div>
            <Button
              type="button"
              size="sm"
              variant={isApiActive ? 'secondary' : 'outline'}
              disabled={saveMutation.isPending}
              onClick={() =>
                apiVoice
                  ? selectActiveVoice(apiVoice.id)
                  : upsertProviderVoice('vieneu', { voiceId: selectedApiVoiceId, makeActive: true })
              }
            >
              {isApiActive ? <><Check aria-hidden />{t('persona.voice.inUse')}</> : t('persona.voice.useApi')}
            </Button>
          </div>

          <SelectField
            label={t('persona.voice.apiSelectLabel')}
            value={selectedApiVoiceId}
            disabled={saveMutation.isPending}
            onChange={(voiceId) => upsertProviderVoice('vieneu', { voiceId, makeActive: true })}
          >
            {apiVoices.map((v) => (
              <option key={v.id} value={v.id}>{formatOptionText(v, t)}</option>
            ))}
          </SelectField>
          <div className="flex flex-wrap items-center gap-2">
            <VoicePreviewButton input={{ provider: 'vieneu', voiceId: selectedApiVoiceId, apiBaseUrl: apiVoice?.apiBaseUrl || apiBaseUrl, model: apiVoice?.model || apiModel }} />
            {!isCloudUrl && (
              <Button type="button" size="sm" variant="ghost" onClick={() => { setApiBaseUrl(VIENEU_CLOUD_URL); setApiModel(VIENEU_CLOUD_MODEL) }}>
                <Globe aria-hidden />{t('persona.voice.switchCloud')}
              </Button>
            )}
            {catalog?.vieneuApi.cloud && <span className="text-xs text-muted-foreground">{t('persona.voice.cloudBillingHint')}</span>}
          </div>

          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
            <div className="space-y-1">
              <Label htmlFor={apiUrlInputId} className="text-xs text-muted-foreground">{t('persona.voice.apiAddress')}</Label>
              <Input
                id={apiUrlInputId}
                value={apiBaseUrl}
                onChange={(e) => setApiBaseUrl(e.target.value)}
                placeholder="http://127.0.0.1:8000/v1"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={apiModelInputId} className="text-xs text-muted-foreground">{t('persona.voice.model')}</Label>
              <Input
                id={apiModelInputId}
                value={apiModel}
                onChange={(e) => setApiModel(e.target.value)}
                placeholder="vieneu-v3-turbo"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-8 text-xs"
              />
            </div>
          </div>
          {(isCloudUrl || catalog?.vieneuApi.cloud) && (
            <div className="space-y-1">
              <Label htmlFor={keyInputId} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <KeyRound className="size-3.5" aria-hidden />{t('persona.voice.cloudKeyLabel')}
                {catalog?.vieneuApi.hasKey ? <Badge variant="secondary" className="text-[10px]">{t('common.saved')}</Badge> : null}
              </Label>
              <div className="flex gap-2">
                <Input
                  id={keyInputId}
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={catalog?.vieneuApi.hasKey ? t('persona.voice.keyPlaceholderReplace') : 'vn_sk_…'}
                  autoComplete="off"
                  spellCheck={false}
                  className="h-8 text-xs"
                />
                <Button type="button" size="sm" variant="outline" disabled={!apiKey.trim() || keyMutation.isPending} onClick={() => keyMutation.mutate(apiKey.trim())}>
                  {keyMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}{t('persona.voice.saveKey')}
                </Button>
                {catalog?.vieneuApi.hasKey && (
                  <Button type="button" size="sm" variant="ghost" disabled={keyMutation.isPending} onClick={() => keyMutation.mutate(null)}>{t('common.remove')}</Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{t('persona.voice.cloudKeyGuide')}</p>
            </div>
          )}
          {apiConfigDirty && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => upsertProviderVoice('vieneu', { apiBaseUrl, model: apiModel, makeActive: isApiActive })}
            >
              {saveMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {t('persona.voice.saveApiSettings')}
            </Button>
          )}
        </div>

        {/* Cột 2: VieNeu Local */}
        <div className={`space-y-3 rounded-lg border bg-card p-3.5 transition-colors ${isLocalActive ? 'border-primary ring-1 ring-primary/30' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-sm font-semibold">VieNeu Local</span>
              {catalog ? (
                <Badge variant={catalog.vieneuLocal.available ? 'secondary' : 'outline'} className="text-[11px]">
                  {catalog.vieneuLocal.available ? t('persona.voice.localAvailable') : t('persona.voice.localMissing')}
                </Badge>
              ) : null}
            </div>
            <Button
              type="button"
              size="sm"
              variant={isLocalActive ? 'secondary' : 'outline'}
              disabled={saveMutation.isPending}
              onClick={() =>
                localVoice
                  ? selectActiveVoice(localVoice.id)
                  : upsertProviderVoice('vieneu-local', { voiceId: selectedLocalVoiceId, makeActive: true })
              }
            >
              {isLocalActive ? <><Check aria-hidden />{t('persona.voice.inUse')}</> : t('persona.voice.useLocal')}
            </Button>
          </div>

          <SelectField
            label={t('persona.voice.localSelectLabel')}
            value={selectedLocalVoiceId}
            disabled={saveMutation.isPending}
            onChange={(voiceId) => upsertProviderVoice('vieneu-local', { voiceId, makeActive: true })}
          >
            {localVoices.map((v) => (
              <option key={v.id} value={v.id}>{formatOptionText(v, t)}</option>
            ))}
          </SelectField>
          <div className="flex flex-wrap items-center gap-2">
            <VoicePreviewButton input={{ provider: 'vieneu-local', voiceId: selectedLocalVoiceId, model: localVoice?.model || localModel }} />
            <span className="text-xs text-muted-foreground">{t('persona.voice.localServerHint')}</span>
          </div>

          <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
            <div className="space-y-1 text-xs text-muted-foreground">
              <span className="block font-medium">{t('persona.voice.localSource')}</span>
              <span className="block truncate rounded border bg-muted/40 px-2.5 py-1.5" title={catalog?.vieneuLocal.source ?? 'pip install vieneu'}>
                {catalog?.vieneuLocal.source ?? t('persona.voice.localPython')}
              </span>
            </div>
            <div className="space-y-1">
              <Label htmlFor={localModelInputId} className="text-xs text-muted-foreground">{t('persona.voice.model')}</Label>
              <Input
                id={localModelInputId}
                value={localModel}
                onChange={(e) => setLocalModel(e.target.value)}
                placeholder="vieneu-v3-turbo"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-8 text-xs"
              />
            </div>
          </div>
          {localConfigDirty && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() => upsertProviderVoice('vieneu-local', { model: localModel, makeActive: isLocalActive })}
            >
              {saveMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {t('persona.voice.saveLocalSettings')}
            </Button>
          )}
        </div>
      </div>

      <LanguageVoices persona={p} saving={saveMutation.isPending} onSave={(next) => saveMutation.mutate(next)} />

      {otherVoices.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-muted-foreground">{t('persona.voice.otherVoices')}</span>
          {otherVoices.map((v) => {
            const active = activeVoice?.id === v.id
            return (
              <Button
                key={v.id}
                type="button"
                size="sm"
                variant={active ? 'secondary' : 'outline'}
                disabled={saveMutation.isPending}
                onClick={() => selectActiveVoice(v.id)}
              >
                {active ? <Check aria-hidden /> : null}
                {v.name} · {providerLabel(v.provider)}
              </Button>
            )
          })}
        </div>
      )}
    </section>
  )
}

function ImageLightbox({
  title,
  items,
  index,
  onIndex,
  onClose,
}: {
  title: string
  items: BrainRef[]
  index: number
  onIndex: (index: number) => void
  onClose: () => void
}) {
  const t = marketingI18n.useT()
  const current = items[index]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length)
      if (e.key === 'ArrowRight') onIndex((index + 1) % items.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, items.length, onIndex])

  if (!current) return null
  const label = current.label || current.path.split('/').pop() || title
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="flex max-h-[92dvh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {t('persona.lightbox.counter', { title, i: index + 1, total: items.length })}<code className="text-xs">{current.folderId}/{current.path}</code>
          </DialogDescription>
        </DialogHeader>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg border bg-muted/50 p-3">
          <img src={assetUrl(current)} alt={label} className="max-h-[68dvh] max-w-full object-contain" />
          {items.length > 1 && (
            <>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                aria-label={t('persona.lightbox.prevAria')}
                className="absolute left-2 top-1/2 -translate-y-1/2"
                onClick={() => onIndex((index - 1 + items.length) % items.length)}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                aria-label={t('persona.lightbox.nextAria')}
                className="absolute right-2 top-1/2 -translate-y-1/2"
                onClick={() => onIndex((index + 1) % items.length)}
              >
                <ChevronRight aria-hidden />
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
