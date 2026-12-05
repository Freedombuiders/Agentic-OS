// Hộp thoại "Tạo video": chọn sản phẩm, màu, concept K1–K10, kiểu voice, brief; tạo xong có thể giao ngay bot Biên kịch.
import { useEffect, useMemo, useState } from 'react'
import { Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { BW_CONCEPTS, BW_VOICE_MODES, type BwVideo, type BwVideoInput, type BwVoiceMode } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { bluewindI18n } from '@/i18n/bluewind'
import { Field } from '../studio/flow/ui'
import { errText, useAskTeam, useCreateVideo, useProducts } from './bluewind-api'
import { Chip, useBwLabels } from './bluewind-parts'

export function VideoDialog({ open, defaultProductId, onClose, onCreated }: {
  open: boolean; defaultProductId?: string; onClose: () => void; onCreated: (v: BwVideo) => void
}) {
  const t = bluewindI18n.useT()
  const labels = useBwLabels()
  const products = useProducts()
  const create = useCreateVideo()
  const ask = useAskTeam()
  const [productId, setProductId] = useState('')
  const [colorId, setColorId] = useState('')
  const [conceptId, setConceptId] = useState(BW_CONCEPTS[0].id)
  const [voice, setVoice] = useState<BwVoiceMode>(BW_CONCEPTS[0].voice)
  const [title, setTitle] = useState('')
  const [titleTouched, setTitleTouched] = useState(false)
  const [brief, setBrief] = useState('')

  const list = products.data ?? []
  const product = list.find((p) => p.id === productId) ?? null
  const concept = BW_CONCEPTS.find((c) => c.id === conceptId) ?? BW_CONCEPTS[0]
  const busy = create.isPending || ask.isPending

  // Mở lại thì về trạng thái đầu; chọn sản phẩm đầu tiên (hoặc sản phẩm đang lọc).
  useEffect(() => {
    if (!open) return
    setConceptId(BW_CONCEPTS[0].id); setVoice(BW_CONCEPTS[0].voice); setBrief(''); setTitle(''); setTitleTouched(false)
    setProductId(defaultProductId ?? '')
    setColorId('')
  }, [open, defaultProductId])

  useEffect(() => {
    if (!open || productId || list.length === 0) return
    setProductId(list[0].id)
  }, [open, productId, list])

  // Màu: giữ màu đang chọn nếu còn thuộc sản phẩm, không thì lấy gợi ý của concept, không có thì màu đầu.
  const colors = product?.colors ?? []
  useEffect(() => {
    if (colors.length === 0) { setColorId(''); return }
    if (colors.some((c) => c.id === colorId)) return
    setColorId((colors.find((c) => c.id === concept.colorHint) ?? colors[0]).id)
  }, [colors, colorId, concept.colorHint])

  const pickConcept = (id: string) => {
    const c = BW_CONCEPTS.find((x) => x.id === id)
    if (!c) return
    setConceptId(id)
    setVoice(c.voice)
    if (product?.colors.some((x) => x.id === c.colorHint)) setColorId(c.colorHint as string)
  }

  const suggested = useMemo(() => (product ? `${product.name} · ${concept.id}` : ''), [product, concept.id])
  const shownTitle = titleTouched ? title : suggested

  const submit = (assign: boolean) => {
    if (!product) { toast.error(t('video.err.product')); return }
    if (!colorId) { toast.error(t('video.err.color')); return }
    if (!shownTitle.trim()) { toast.error(t('video.err.title')); return }
    const input: BwVideoInput = { title: shownTitle.trim(), productId: product.id, colorId, conceptId, voiceMode: voice, brief: brief.trim() }
    create.mutate(input, {
      onSuccess: (v) => {
        toast.success(t('video.createdToast'))
        if (assign) {
          ask.mutate({ role: 'kich-ban', videoId: v.id, productId: v.productId }, {
            onSuccess: (task) => toast.success(t('ask.sent', { bot: task.botName || labels.role('kich-ban') })),
            onError: (e) => toast.error(errText(e)),
          })
        }
        onCreated(v)
      },
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('video.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('video.dialogDesc')}</DialogDescription>
        </DialogHeader>
        {products.isLoading ? <p className="text-sm text-muted-foreground">{t('common.loading')}</p> : null}
        {products.data && list.length === 0 ? <p className="text-sm text-destructive">{t('video.err.noProducts')}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('video.f.product')}>
            <Select value={productId} onValueChange={(v) => { setProductId(v); setColorId('') }}>
              <SelectTrigger className="w-full"><SelectValue placeholder={t('common.select')} /></SelectTrigger>
              <SelectContent>{list.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label={t('video.f.color')} hint={product && colors.length === 0 ? t('video.err.noColors') : undefined}>
            <Select value={colorId} onValueChange={setColorId} disabled={colors.length === 0}>
              <SelectTrigger className="w-full"><SelectValue placeholder={t('common.select')} /></SelectTrigger>
              <SelectContent>{colors.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        </div>

        <Field label={t('video.f.concept')}>
          <Select value={conceptId} onValueChange={pickConcept}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {BW_CONCEPTS.map((c) => <SelectItem key={c.id} value={c.id}>{c.id} · {c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-[10px] bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <Chip tone="tint">{labels.pillar(concept.pillar)}</Chip>
            <span className="min-w-0 flex-1">{concept.angle}</span>
          </div>
        </Field>

        <Field label={t('video.f.voice')} hint={t(`voice.${voice}.hint`)}>
          <div className="flex w-fit gap-0.5 rounded-[9px] border bg-muted p-[2px]">
            {BW_VOICE_MODES.map((m) => (
              <button key={m} type="button" onClick={() => setVoice(m)}
                className={`h-[26px] rounded-[6px] px-3 text-[12px] font-medium ${voice === m ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}>
                {t(`voice.${m}`)}
              </button>
            ))}
          </div>
        </Field>

        <Field label={t('video.f.title')} htmlFor="bw-vtitle">
          <Input id="bw-vtitle" value={shownTitle} maxLength={160} onChange={(e) => { setTitle(e.target.value); setTitleTouched(true) }} />
        </Field>
        <Field label={t('video.f.brief')} htmlFor="bw-vbrief" hint={t('video.f.briefHint')}>
          <Textarea id="bw-vbrief" rows={4} value={brief} maxLength={2000} onChange={(e) => setBrief(e.target.value)} />
        </Field>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button>
          <Button variant="outline" onClick={() => submit(false)} disabled={busy}>
            {create.isPending && !ask.isPending ? <Loader2 className="animate-spin" /> : null}{t('video.create')}
          </Button>
          <Button onClick={() => submit(true)} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}{t('video.createAndAssign')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
