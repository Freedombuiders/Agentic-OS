import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Loader2, Sparkles } from 'lucide-react'
import { BRAND_ADDRESS_PRESETS, type MarketingBrand } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Locale } from '@/lib/i18n'
import { marketingI18n } from '@/i18n/marketing'
import { Field, SelectField } from './fields'
import { workspaceApi, type BrandSuggestion } from './workspace-api'

export const ADDRESS_LABELS: Record<(typeof BRAND_ADDRESS_PRESETS)[number], string> = { 'tony-anh-chi': 'Brand name / anh chị (formal)', 'minh-ban': 'mình / bạn (friendly)', 'toi-cac-ban': 'tôi / các bạn (neutral)', custom: 'Custom' }
export const addressLabel = (preset: (typeof BRAND_ADDRESS_PRESETS)[number], locale?: Locale) =>
  marketingI18n.t(`brand.addr.${preset}`, undefined, locale)
const FIELD_KEYS: Record<keyof BrandSuggestion, `brand.field.${keyof BrandSuggestion}`> = {
  positioning: 'brand.field.positioning',
  audience: 'brand.field.audience',
  voice: 'brand.field.voice',
  cta: 'brand.field.cta',
  pillars: 'brand.field.pillars',
  lastDabs: 'brand.field.lastDabs',
  keepEnglish: 'brand.field.keepEnglish',
}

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
  const t = marketingI18n.useT()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const run = useMutation({ mutationFn: () => workspaceApi.suggest(folderId, brand), onSuccess: (r) => setPicked(new Set(r.fields)) })
  const data = run.data
  return <Dialog open onOpenChange={(o) => { if (!o) onClose() }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader><DialogTitle>{t('brand.suggest.title')}</DialogTitle><DialogDescription>{t('brand.suggest.desc')}</DialogDescription></DialogHeader>
    {!data && <div className="space-y-3"><Button onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}{run.isPending ? t('brand.suggest.reading') : t('brand.suggest.ask')}</Button>{run.isError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{run.error.message}</p>}</div>}
    {data && <div className="space-y-3">{(Object.keys(data.suggestion) as Array<keyof BrandSuggestion>).map((k) => {
      const v = data.suggestion[k]
      return <label key={k} className="flex cursor-pointer items-start gap-3 rounded-[10px] border p-3"><Checkbox className="mt-0.5" checked={picked.has(k)} onCheckedChange={(c) => setPicked((p) => { const n = new Set(p); if (c) n.add(k); else n.delete(k); return n })} /><span className="min-w-0 flex-1 text-sm"><span className="block text-xs font-medium text-muted-foreground">{t(FIELD_KEYS[k])}</span><span className="whitespace-pre-wrap">{Array.isArray(v) ? v.join(' · ') : v}</span></span></label>
    })}</div>}
    <DialogFooter><Button variant="outline" onClick={onClose}>{t('common.close')}</Button>{data && <Button disabled={!picked.size} onClick={() => { onApply(data.suggestion, [...picked] as Array<keyof BrandSuggestion>); onClose() }}>{t('brand.suggest.apply', { n: picked.size })}</Button>}</DialogFooter>
  </DialogContent></Dialog>
}

const splitList = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)
/** "Trả lời 8 câu hỏi": đổ câu trả lời vào form (chưa lưu). */
export function QuestionsDialog({ brand, onApply, onClose }: { brand: MarketingBrand; onApply: (b: MarketingBrand) => void; onClose: () => void }) {
  const t = marketingI18n.useT()
  const [a, setA] = useState({ what: brand.positioning, who: brand.audience, pain: '', topics: brand.pillars.join('\n'), address: brand.style.address as string, tone: brand.voice, english: brand.style.keepEnglish.join(', '), cta: brand.cta })
  const set = (k: keyof typeof a) => (v: string) => setA((s) => ({ ...s, [k]: v }))
  function apply() {
    const audience = [a.who.trim(), a.pain.trim() && t('brand.q.painPrefix', { pain: a.pain.trim() })].filter(Boolean).join('\n')
    onApply({ ...brand, positioning: a.what.trim() || brand.positioning, audience: audience || brand.audience, pillars: splitList(a.topics).length ? splitList(a.topics) : brand.pillars, voice: a.tone.trim() || brand.voice, cta: a.cta.trim() || brand.cta,
      style: { ...brand.style, address: a.address as MarketingBrand['style']['address'], keepEnglish: splitList(a.english).length ? splitList(a.english) : brand.style.keepEnglish } })
    onClose()
  }
  return <Dialog open onOpenChange={(o) => { if (!o) onClose() }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader><DialogTitle>{t('brand.q.title')}</DialogTitle><DialogDescription>{t('brand.q.desc')}</DialogDescription></DialogHeader>
    <div className="space-y-4">
      <Field multiline label={t('brand.q.1')} value={a.what} onChange={set('what')} />
      <Field multiline label={t('brand.q.2')} value={a.who} onChange={set('who')} />
      <Field multiline label={t('brand.q.3')} value={a.pain} onChange={set('pain')} />
      <Field multiline label={t('brand.q.4')} value={a.topics} onChange={set('topics')} hint={t('brand.q.4Hint')} />
      <SelectField label={t('brand.q.5')} value={a.address} onChange={set('address')}>{BRAND_ADDRESS_PRESETS.filter((p) => p !== 'custom').map((p) => <option key={p} value={p}>{addressLabel(p)}</option>)}</SelectField>
      <Field multiline label={t('brand.q.6')} value={a.tone} onChange={set('tone')} />
      <Field label={t('brand.q.7')} value={a.english} onChange={set('english')} hint={t('brand.q.7Hint')} />
      <Field multiline label={t('brand.q.8')} value={a.cta} onChange={set('cta')} />
    </div>
    <DialogFooter><Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button><Button onClick={apply}>{t('brand.q.fillForm')}</Button></DialogFooter>
  </DialogContent></Dialog>
}
