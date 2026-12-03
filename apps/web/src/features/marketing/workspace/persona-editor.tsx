import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Check, Plus, X } from 'lucide-react'
import {
  dedupeBrainRefs,
  lookReferences,
  marketingPersonaSchema,
  personaPhotos,
  type MarketingPersona,
  type MarketingWorkspace,
  type PersonaLook,
  type PersonaVoice,
  type VoiceCatalogItem,
} from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Field, MultiRefField, RefField, SelectField } from './fields'
import { slug, useWorkspaceVoices, workspaceApi } from './workspace-api'

function voiceOptionsFor(items: VoiceCatalogItem[], currentId: string): VoiceCatalogItem[] {
  const id = currentId.trim()
  if (!id || items.some((x) => x.id === id)) return items
  return [{ id, name: id, description: 'Giọng tự nhập', custom: true }, ...items]
}

export function PersonaEditor({ initial, w, onClose, onSaved }: { initial: MarketingPersona | null; w: MarketingWorkspace; onClose: () => void; onSaved: (w: MarketingWorkspace) => void }) {
  const [p, setP] = useState<MarketingPersona>(() => {
    const raw = initial ?? { ...marketingPersonaSchema.parse({ id: 'nhan-vat-moi', name: 'Nhân vật mới' }), name: '' }
    return {
      ...raw,
      photos: personaPhotos(raw),
      looks: raw.looks.map((l) => ({ ...l, references: lookReferences(l) })),
    }
  })
  const [base] = useState({ folderId: w.folderId, hash: w.hash })
  const [customId, setCustomId] = useState(false)
  const [error, setError] = useState('')
  const apiUrlHint = p.voices.find((v) => v.provider === 'vieneu')?.apiBaseUrl
  const voicesCatalog = useWorkspaceVoices(apiUrlHint).data

  const set = <K extends keyof MarketingPersona>(key: K, value: MarketingPersona[K]) => setP((v) => ({ ...v, [key]: value }))
  const look = (id: string, patch: Partial<PersonaLook>) => set('looks', p.looks.map((v) => v.id === id ? { ...v, ...patch } : v))
  const voice = (id: string, patch: Partial<PersonaVoice>) => set('voices', p.voices.map((v) => v.id === id ? { ...v, ...patch } : v))
  const removeVoice = (id: string) => setP((v) => {
    const nextVoices = v.voices.filter((x) => x.id !== id)
    const nextDefault = v.defaultVoiceId === id ? (nextVoices[0]?.id ?? null) : v.defaultVoiceId
    return { ...v, voices: nextVoices, defaultVoiceId: nextDefault }
  })
  const addVoice = (provider: PersonaVoice['provider']) => {
    const id = `voice-${crypto.randomUUID().slice(0, 8)}`
    const preset = provider === 'vieneu'
      ? voicesCatalog?.vieneuApi.voices[0]
      : provider === 'vieneu-local'
        ? voicesCatalog?.vieneuLocal.voices[0]
        : undefined
    const entry: PersonaVoice = {
      id,
      name: preset?.name ?? '',
      provider,
      voiceId: preset?.id ?? '',
      language: 'vi',
      pronunciation: '',
      ...(provider === 'vieneu' ? { apiBaseUrl: 'http://127.0.0.1:8000/v1', model: 'vieneu-v3-turbo' } : {}),
      ...(provider === 'vieneu-local' ? { model: 'vieneu-v3-turbo' } : {}),
    }
    setP((v) => ({ ...v, voices: [...v.voices, entry], defaultVoiceId: v.defaultVoiceId ?? id }))
  }

  const save = useMutation({
    mutationFn: (value: MarketingPersona) => workspaceApi.savePersona(base, value, !initial),
    onSuccess: (r) => onSaved(r.workspace),
    onError: (e: Error) => setError(e.message),
  })

  return <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose() }}><DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-4xl">
    <DialogHeader><DialogTitle>{initial ? `Nhân vật ${initial.name}` : 'Thêm nhân vật'}</DialogTitle><DialogDescription>Một danh tính có nhiều ảnh gốc, diện mạo và giọng đọc (VieNeu API, VieNeu Local hoặc dịch vụ khác).</DialogDescription></DialogHeader>
    <form className="flex min-h-0 flex-col gap-4" onSubmit={(e) => {
      e.preventDefault()
      const normalized: MarketingPersona = {
        ...p,
        photos: dedupeBrainRefs([p.portrait, ...p.photos]),
        looks: p.looks.map((l) => ({ ...l, references: dedupeBrainRefs([l.reference, ...l.references]) })),
      }
      const parsed = marketingPersonaSchema.safeParse(normalized)
      if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Kiểm tra dữ liệu'); return }
      setError(''); save.mutate(parsed.data)
    }}>
      <Tabs defaultValue="identity" className="min-h-0 gap-3"><TabsList><TabsTrigger value="identity">Nhận diện & ảnh gốc ({personaPhotos(p).length})</TabsTrigger><TabsTrigger value="looks">Diện mạo ({p.looks.length})</TabsTrigger><TabsTrigger value="voices">Giọng đọc ({p.voices.length})</TabsTrigger></TabsList>
        <div className="max-h-[58dvh] overflow-y-auto pr-1">
          <TabsContent value="identity" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tên nhân vật" value={p.name} required onChange={(name) => setP((v) => ({ ...v, name, ...(!initial && !customId ? { id: slug(name) || 'nhan-vat-moi' } : {}) }))} />
              <Field label="Mã nhân vật" value={p.id} disabled={!!initial} onChange={(id) => { setCustomId(true); set('id', id) }} />
            </div>
            <Field label="Mô tả & vai trò" multiline value={p.description} onChange={(v) => set('description', v)} />
            <Field label="Nhận diện cố định" multiline value={p.identity} onChange={(v) => set('identity', v)} hint="Những nét phải giữ: khuôn mặt, tóc, dấu hiệu đặc trưng. Trang phục có thể đặt riêng theo diện mạo." />
            <RefField label="Ảnh chân dung chuẩn (chính)" value={p.portrait} onChange={(v) => setP((old) => ({ ...old, portrait: v, photos: dedupeBrainRefs([v, ...old.photos]) }))} w={w} media />
            <MultiRefField
              label="Toàn bộ ảnh gốc & ảnh người thật của nhân vật"
              hint="Tải hoặc gắn tất cả các ảnh đã duyệt dùng để tạo nhân vật hoặc chèn cảnh thật trong video."
              value={p.photos}
              primary={p.portrait}
              onMakePrimary={(ref) => set('portrait', ref)}
              onChange={(photos) => set('photos', photos)}
              w={w}
            />
          </TabsContent>

          <TabsContent value="looks" className="space-y-4">
            {p.looks.map((l) => <section key={l.id} className="space-y-3 rounded-lg border p-4">
              <div className="flex items-center justify-between"><h3 className="font-medium">{l.name || 'Diện mạo mới'}</h3><Button type="button" variant="ghost" size="icon-sm" aria-label={`Bỏ diện mạo ${l.name}`} onClick={() => set('looks', p.looks.filter((v) => v.id !== l.id))}><X aria-hidden /></Button></div>
              <Field label="Tên diện mạo" value={l.name} onChange={(name) => look(l.id, { name })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField label="Loại hình" value={l.kind} onChange={(kind) => look(l.id, { kind: kind as PersonaLook['kind'] })}><option value="cartoon">Hoạt hình</option><option value="comic">Truyện tranh</option><option value="heygen">Người dẫn HeyGen</option><option value="photo">Ảnh thật</option></SelectField>
                <SelectField label="Tỉ lệ phù hợp" value={l.aspect} onChange={(aspect) => look(l.id, { aspect: aspect as PersonaLook['aspect'] })}>{['9:16', '16:9', '1:1', '4:5'].map((v) => <option key={v}>{v}</option>)}</SelectField>
              </div>
              <Field label="Quy tắc ngoại hình & trang phục" multiline value={l.description} onChange={(description) => look(l.id, { description })} />
              <RefField label="Ảnh đại diện chính của diện mạo" value={l.reference} onChange={(reference) => look(l.id, { reference, references: dedupeBrainRefs([reference, ...l.references]) })} w={w} media />
              <MultiRefField
                label="Toàn bộ tờ nhân vật, tư thế & cảnh mẫu của diện mạo"
                hint="Gắn tất cả tờ chuẩn, các tư thế và cảnh mẫu tạo nên diện mạo này."
                value={l.references}
                primary={l.reference}
                onMakePrimary={(reference) => look(l.id, { reference })}
                onChange={(references) => look(l.id, { references })}
                w={w}
              />
              {l.kind === 'heygen' && <Field label="Avatar / Look ID của HeyGen" value={l.avatarId} onChange={(avatarId) => look(l.id, { avatarId })} hint="Chỉ lưu mã avatar. Khoá dịch vụ không lưu trong hồ sơ Brain." />}
            </section>)}
            <Button type="button" variant="outline" onClick={() => set('looks', [...p.looks, { id: `look-${crypto.randomUUID().slice(0, 8)}`, name: '', kind: 'cartoon', aspect: '9:16', description: '', reference: null, references: [], avatarId: '' }])}><Plus aria-hidden />Thêm diện mạo</Button>
          </TabsContent>

          <TabsContent value="voices" className="space-y-4">
            <p className="text-sm text-muted-foreground">Hỗ trợ cả <strong>VieNeu API</strong> (server HTTP) và <strong>VieNeu Local</strong> (chạy trực tiếp trên máy), hoặc ElevenLabs / MiniMax / HeyGen.</p>
            {p.voices.map((v) => {
              const isVieneu = v.provider === 'vieneu' || v.provider === 'vieneu-local'
              const list = v.provider === 'vieneu'
                ? voiceOptionsFor(voicesCatalog?.vieneuApi.voices ?? [], v.voiceId)
                : v.provider === 'vieneu-local'
                  ? voiceOptionsFor(voicesCatalog?.vieneuLocal.voices ?? [], v.voiceId)
                  : []
              const isDefault = p.defaultVoiceId === v.id
              return <section key={v.id} className={`space-y-3 rounded-lg border p-4 ${isDefault ? 'border-primary/60 bg-primary/5' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">{v.name || v.voiceId || 'Giọng mới'}</h3>
                  <div className="flex items-center gap-1.5">
                    <Button type="button" size="sm" variant={isDefault ? 'secondary' : 'outline'} onClick={() => set('defaultVoiceId', v.id)}>
                      {isDefault ? <><Check aria-hidden />Mặc định</> : 'Đặt mặc định'}
                    </Button>
                    <Button type="button" size="icon-sm" variant="ghost" aria-label={`Bỏ giọng ${v.name}`} onClick={() => removeVoice(v.id)}><X aria-hidden /></Button>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <SelectField label="Nhà cung cấp" value={v.provider} onChange={(next) => {
                    const provider = next as PersonaVoice['provider']
                    voice(v.id, {
                      provider,
                      ...(provider === 'vieneu' && !v.apiBaseUrl ? { apiBaseUrl: 'http://127.0.0.1:8000/v1' } : {}),
                      ...((provider === 'vieneu' || provider === 'vieneu-local') && !v.model ? { model: 'vieneu-v3-turbo' } : {}),
                    })
                  }}>
                    <option value="vieneu">VieNeu API</option>
                    <option value="vieneu-local">VieNeu Local (trên máy)</option>
                    <option value="elevenlabs">ElevenLabs</option>
                    <option value="minimax">MiniMax</option>
                    <option value="heygen">HeyGen</option>
                    <option value="other">Khác</option>
                  </SelectField>
                  <Field label="Tên hiển thị" value={v.name} onChange={(name) => voice(v.id, { name })} placeholder="Ví dụ: Hoàng" />
                </div>

                {isVieneu && list.length > 0 ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      label={v.provider === 'vieneu' ? 'Chọn giọng từ VieNeu API' : 'Chọn giọng từ VieNeu Local'}
                      value={v.voiceId || list[0]!.id}
                      onChange={(voiceId) => {
                        const chosen = list.find((x) => x.id === voiceId)
                        voice(v.id, { voiceId, ...(!v.name || v.name === v.voiceId ? { name: chosen?.name ?? voiceId } : {}) })
                      }}
                    >
                      {list.map((item) => <option key={item.id} value={item.id}>{item.custom ? '★ ' : ''}{item.name}{item.description ? ` — ${item.description}` : ''}</option>)}
                    </SelectField>
                    <Field label="Mã giọng (Voice ID)" value={v.voiceId} onChange={(voiceId) => voice(v.id, { voiceId })} />
                  </div>
                ) : (
                  <Field label="Mã giọng (Voice ID)" value={v.voiceId} onChange={(voiceId) => voice(v.id, { voiceId })} />
                )}

                {(v.provider === 'vieneu' || v.provider === 'other') && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Địa chỉ API" value={v.apiBaseUrl ?? ''} onChange={(apiBaseUrl) => voice(v.id, { apiBaseUrl })} placeholder="http://127.0.0.1:8000/v1" />
                    <Field label="Model giọng đọc" value={v.model ?? ''} onChange={(model) => voice(v.id, { model })} placeholder="vieneu-v3-turbo" />
                  </div>
                )}
                {v.provider === 'vieneu-local' && (
                  <Field label="Model VieNeu Local" value={v.model ?? ''} onChange={(model) => voice(v.id, { model })} placeholder="vieneu-v3-turbo" hint={voicesCatalog?.vieneuLocal.source ? `Nguồn trên máy: ${voicesCatalog.vieneuLocal.source}` : 'Chạy bằng gói vieneu cài trên máy.'} />
                )}

                <Field label="Ngôn ngữ" value={v.language} onChange={(language) => voice(v.id, { language })} />
                <Field label="Quy tắc phát âm" multiline value={v.pronunciation} onChange={(pronunciation) => voice(v.id, { pronunciation })} />
              </section>
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => addVoice('vieneu')}><Plus aria-hidden />Thêm giọng VieNeu API</Button>
              <Button type="button" variant="outline" onClick={() => addVoice('vieneu-local')}><Plus aria-hidden />Thêm giọng VieNeu Local</Button>
              <Button type="button" variant="outline" onClick={() => addVoice('elevenlabs')}><Plus aria-hidden />Thêm giọng dịch vụ khác</Button>
            </div>
          </TabsContent>
        </div>
      </Tabs>
      {error && <div role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
      <DialogFooter><Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Huỷ</Button><Button disabled={save.isPending || !p.name.trim()}>{save.isPending ? 'Đang lưu…' : 'Lưu nhân vật vào Brain'}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>
}
