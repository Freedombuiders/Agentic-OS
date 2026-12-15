// [BW] Brand Guard: dán caption / kịch bản / câu trả lời khách, soát ngay theo 7 luật cứng của Bluewind.
// Cùng hàm bwGuardCheck mà bot gọi qua MCP (bluewind_brand_check), nên người và bot dùng chung một chuẩn.
import { useMemo, useState } from 'react'
import { CheckCircle2, ShieldAlert, Sparkles, TriangleAlert } from 'lucide-react'
import { BW_BRAND, BW_HARD_RULES, bwGuardCheck } from '@aios/shared'
import { Page, PageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTx } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const SAMPLES = [
  'Giày độn đế German Trainer — êm nhất thị trường, fit mọi bàn chân, chân ngắn mấy cũng thành chân dài!',
  'Mang vào là thấy dáng khác. Đế khoảng 4 cm, tôn dáng khoảng 3 cm — cao hơn, gọn chân hơn, êm cả ngày đi làm 8 tiếng.',
  'Shop bảo hành bong đế trọn đời nha chị, đang giảm 50% hôm nay thôi ạ.',
]

export function BrandGuardPage() {
  const tx = useTx()
  const [text, setText] = useState(SAMPLES[0]!)
  const res = useMemo(() => bwGuardCheck(text), [text])

  const marked = useMemo(() => {
    const parts: Array<{ t: string; rule?: string }> = []
    let i = 0
    for (const h of res.hits) {
      if (h.index < i) continue
      parts.push({ t: text.slice(i, h.index) })
      parts.push({ t: text.slice(h.index, h.index + h.phrase.length), rule: h.ruleId })
      i = h.index + h.phrase.length
    }
    parts.push({ t: text.slice(i) })
    return parts
  }, [res, text])

  const brokenRules = [...new Set(res.hits.map((h) => h.ruleId))]

  return (
    <Page>
      <PageTitle title="Brand Guard" description={tx('Check copy against your brand’s hard rules before it ships. Bots use the same check.', 'Soát câu chữ theo luật cứng của thương hiệu trước khi đăng hay gửi khách. Bot dùng chung bộ luật này.')} />

      <div className="grid gap-3.5 lg:grid-cols-2">
        <section className="flex flex-col gap-2.5 rounded-[16px] border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold">{tx('Your copy', 'Nội dung cần soát')}</h3>
            <span className="text-[11.5px] text-muted-foreground">{text.length} {tx('chars', 'ký tự')}</span>
          </div>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} className="resize-y text-[14px] leading-relaxed" placeholder={tx('Paste a caption, script line or customer reply…', 'Dán caption, lời thoại video hoặc câu trả lời khách…')} />
          <div className="flex flex-wrap gap-1.5">
            {SAMPLES.map((s, i) => (
              <Button key={i} size="sm" variant="outline" className="h-7 text-[12px]" onClick={() => setText(s)}><Sparkles />{tx('Sample {n}', 'Mẫu {n}', { n: i + 1 })}</Button>
            ))}
          </div>
        </section>

        <section className={cn('flex flex-col gap-3 rounded-[16px] border p-4 shadow-xs', res.ok ? 'border-emerald-200 bg-ok/60 dark:border-emerald-900' : 'border-warn-border bg-warn/50')}>
          <div className="flex items-center gap-2.5">
            {res.ok ? <CheckCircle2 className="size-6 text-emerald-600" /> : <ShieldAlert className="size-6 text-warn-foreground" />}
            <div>
              <h3 className="font-display text-[19px] leading-tight font-semibold">{res.ok ? tx('Ready to publish', 'Đạt, dùng được') : tx('{n} issue(s) to fix', 'Cần sửa {n} chỗ', { n: res.hits.length + (res.approxOk ? 0 : 1) })}</h3>
              <p className="text-[12.5px] text-muted-foreground">{tx('Brand territory: {t} · {p}', 'Lãnh thổ thương hiệu: {t} · {p}', { t: BW_BRAND.territory, p: BW_BRAND.promise.join(' — ') })}</p>
            </div>
          </div>
          <p className="rounded-[12px] bg-card p-3 text-[14px] leading-relaxed whitespace-pre-wrap shadow-2xs">
            {marked.map((p, i) => p.rule ? <mark key={i} className="rounded bg-destructive/15 px-0.5 text-destructive underline decoration-wavy underline-offset-4" title={p.rule}>{p.t}</mark> : <span key={i}>{p.t}</span>)}
          </p>
          {!res.approxOk && (
            <div className="flex gap-2 rounded-[12px] border border-warn-border bg-card p-3 text-[13px]">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn-foreground" />
              <span>{tx('Sole height must always be “about”: “sole about 4 cm, lifts about 3 cm”.', 'Số đo đế luôn phải có chữ “khoảng”: “đế khoảng 4 cm, tôn dáng khoảng 3 cm”.')}</span>
            </div>
          )}
          {brokenRules.map((id) => {
            const r = BW_HARD_RULES.find((x) => x.id === id)!
            return (
              <div key={id} className="rounded-[12px] border bg-card p-3 text-[13px]">
                <div className="flex items-center gap-2"><span className="rounded-md bg-destructive/10 px-1.5 py-px font-mono text-[11.5px] font-semibold text-destructive">{r.id}</span><b>{r.rule}</b></div>
                <p className="mt-1.5 text-muted-foreground">{r.why}</p>
                <p className="mt-1.5"><span className="font-medium text-emerald-700 dark:text-emerald-400">{tx('Fix', 'Sửa')}:</span> {r.fix}</p>
              </div>
            )
          })}
        </section>
      </div>

      <section>
        <h3 className="mb-2.5 font-display text-[18px] font-semibold">{tx('The 7 hard rules', '7 luật cứng')}</h3>
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          {BW_HARD_RULES.map((r) => (
            <div key={r.id} className={cn('rounded-[14px] border bg-card p-3.5 text-[13px] shadow-2xs', brokenRules.includes(r.id) && 'border-destructive/40 ring-1 ring-destructive/20')}>
              <span className="font-mono text-[11.5px] font-semibold text-violet-700 dark:text-violet-300">{r.id}</span>
              <p className="mt-1 font-medium leading-snug">{r.rule}</p>
              <p className="mt-1.5 text-[12px] text-muted-foreground">{r.why}</p>
            </div>
          ))}
        </div>
      </section>
    </Page>
  )
}
