import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Loader2, Sparkles } from 'lucide-react'
import { BRAND_ADDRESS_PRESETS, type MarketingBrand } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, SelectField } from './fields'
import { workspaceApi, type BrandSuggestion } from './workspace-api'

export const ADDRESS_LABELS: Record<(typeof BRAND_ADDRESS_PRESETS)[number], string> = { 'tony-anh-chi': 'Tên thương hiệu / anh chị', 'minh-ban': 'mình / bạn', 'toi-cac-ban': 'tôi / các bạn', custom: 'Tự đặt' }
const FIELD_NAMES: Record<keyof BrandSuggestion, string> = { positioning: 'Định vị & thông điệp', audience: 'Khách hàng mục tiêu', voice: 'Giọng văn', cta: 'Lời kêu gọi & link', pillars: 'Trụ nội dung', lastDabs: 'Câu chốt mẫu', keepEnglish: 'Từ giữ tiếng Anh' }

export function applySuggestion(b: MarketingBrand, s: BrandSuggestion, keys: Array<keyof BrandSuggestion>): MarketingBrand {
  const next = { ...b, style: { ...b.style } }
  for (const k of keys) {
    const v = s[k]
    if (v === undefined) continue
    if (k === 'lastDabs' || k === 'keepEnglish') next.style[k] = v as string[]
    else if (k === 'pillars') next.pillars = v as string[]
    else next[k] = v as string
  }
  return next
}

/** "AI điền giúp": đề xuất từng trường còn trống, chỉ áp dụng vào form khi chủ tick; chưa ghi Brain. */
export function SuggestDialog({ brand, folderId, onApply, onClose }: { brand: MarketingBrand; folderId: string; onApply: (s: BrandSuggestion, keys: Array<keyof BrandSuggestion>) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const run = useMutation({ mutationFn: () => workspaceApi.suggest(folderId, brand), onSuccess: (r) => setPicked(new Set(r.fields)) })
  const data = run.data
  return <Dialog open onOpenChange={(o) => { if (!o) onClose() }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader><DialogTitle>AI điền giúp</DialogTitle><DialogDescription>Bot Nội dung đọc tài liệu nguồn và Kho kiến thức của thương hiệu, rồi đề xuất cho các ô còn trống. Chưa có gì được lưu cho tới khi anh bấm Lưu.</DialogDescription></DialogHeader>
    {!data && <div className="space-y-3"><Button onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}{run.isPending ? 'Bot đang đọc nguồn…' : 'Nhờ bot đề xuất'}</Button>{run.isError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{run.error.message}</p>}</div>}
    {data && <div className="space-y-3">{(Object.keys(data.suggestion) as Array<keyof BrandSuggestion>).map((k) => {
      const v = data.suggestion[k]
      return <label key={k} className="flex cursor-pointer items-start gap-3 rounded-md border p-3"><Checkbox className="mt-0.5" checked={picked.has(k)} onCheckedChange={(c) => setPicked((p) => { const n = new Set(p); if (c) n.add(k); else n.delete(k); return n })} /><span className="min-w-0 flex-1 text-sm"><span className="block text-xs font-medium text-muted-foreground">{FIELD_NAMES[k]}</span><span className="whitespace-pre-wrap">{Array.isArray(v) ? v.join(' · ') : v}</span></span></label>
    })}</div>}
    <DialogFooter><Button variant="outline" onClick={onClose}>Đóng</Button>{data && <Button disabled={!picked.size} onClick={() => { onApply(data.suggestion, [...picked] as Array<keyof BrandSuggestion>); onClose() }}>Áp dụng {picked.size} mục vào form</Button>}</DialogFooter>
  </DialogContent></Dialog>
}

const splitList = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)
/** "Trả lời 8 câu hỏi": đổ câu trả lời vào form (chưa lưu). */
export function QuestionsDialog({ brand, onApply, onClose }: { brand: MarketingBrand; onApply: (b: MarketingBrand) => void; onClose: () => void }) {
  const [a, setA] = useState({ what: brand.positioning, who: brand.audience, pain: '', topics: brand.pillars.join('\n'), address: brand.style.address as string, tone: brand.voice, english: brand.style.keepEnglish.join(', '), cta: brand.cta })
  const set = (k: keyof typeof a) => (v: string) => setA((s) => ({ ...s, [k]: v }))
  function apply() {
    const audience = [a.who.trim(), a.pain.trim() && `Nỗi đau lớn nhất: ${a.pain.trim()}`].filter(Boolean).join('\n')
    onApply({ ...brand, positioning: a.what.trim() || brand.positioning, audience: audience || brand.audience, pillars: splitList(a.topics).length ? splitList(a.topics) : brand.pillars, voice: a.tone.trim() || brand.voice, cta: a.cta.trim() || brand.cta,
      style: { ...brand.style, address: a.address as MarketingBrand['style']['address'], keepEnglish: splitList(a.english).length ? splitList(a.english) : brand.style.keepEnglish } })
    onClose()
  }
  return <Dialog open onOpenChange={(o) => { if (!o) onClose() }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader><DialogTitle>Trả lời 8 câu hỏi</DialogTitle><DialogDescription>Trả lời ngắn bằng lời thường, app tự điền vào các bước. Chưa lưu cho tới khi anh bấm Lưu.</DialogDescription></DialogHeader>
    <div className="space-y-4">
      <Field multiline label="1. Thương hiệu này làm gì, giúp được gì cho ai?" value={a.what} onChange={set('what')} />
      <Field multiline label="2. Khách hàng lý tưởng là ai?" value={a.who} onChange={set('who')} />
      <Field multiline label="3. Nỗi đau lớn nhất của họ là gì?" value={a.pain} onChange={set('pain')} />
      <Field multiline label="4. Ba chủ đề anh hay nói nhất?" value={a.topics} onChange={set('topics')} hint="Mỗi dòng một chủ đề." />
      <SelectField label="5. Xưng hô với người xem" value={a.address} onChange={set('address')}>{BRAND_ADDRESS_PRESETS.filter((p) => p !== 'custom').map((p) => <option key={p} value={p}>{ADDRESS_LABELS[p]}</option>)}</SelectField>
      <Field multiline label="6. Giọng nói như thế nào? (3 tính từ, ví dụ gần gũi, thẳng, hài)" value={a.tone} onChange={set('tone')} />
      <Field label="7. Từ nào luôn giữ nguyên tiếng Anh?" value={a.english} onChange={set('english')} hint="Ngăn cách bằng dấu phẩy." />
      <Field multiline label="8. Muốn người xem làm gì sau khi xem? (và link)" value={a.cta} onChange={set('cta')} />
    </div>
    <DialogFooter><Button variant="outline" onClick={onClose}>Huỷ</Button><Button onClick={apply}>Điền vào form</Button></DialogFooter>
  </DialogContent></Dialog>
}
