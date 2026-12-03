import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Check, CircleHelp, Loader2, X } from 'lucide-react'
import type { LearnScoreResult } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { learnI18n } from '@/i18n/learn'
import { learnApi } from './learn-api'

const FORMATS = [
  ['', 'score.formatNone'],
  ['reel', 'score.formatReel'],
  ['video', 'score.formatVideo'],
  ['photo', 'score.formatPhoto'],
  ['album', 'score.formatAlbum'],
  ['text', 'score.formatText'],
  ['link', 'score.formatLink'],
] as const

/** Chấm thử bản nháp so với sổ bài học đã kiểm chứng: "Khớp x/y". */
export function ScoreBox() {
  const t = learnI18n.useT()
  const [text, setText] = useState('')
  const [format, setFormat] = useState('')
  const [when, setWhen] = useState('')
  const [res, setRes] = useState<LearnScoreResult | null>(null)
  const score = useMutation({
    mutationFn: (hook: boolean) => learnApi.score({
      text, hook, ...(format ? { format } : {}), ...(when ? { scheduledAt: Math.floor(new Date(when).getTime() / 1000) } : {}),
    }),
    onSuccess: setRes,
  })
  return (
    <Card className="rounded-[14px] shadow-xs">
      <CardHeader><CardTitle className="text-base">{t('score.title')}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('score.placeholder')} />
        <div className="flex flex-wrap gap-2">
          <Select value={format || 'none'} onValueChange={(v) => setFormat(v === 'none' ? '' : v)}>
            <SelectTrigger className="h-9 w-48"><SelectValue /></SelectTrigger>
            <SelectContent>{FORMATS.map(([v, k]) => <SelectItem key={v || 'none'} value={v || 'none'}>{t(k)}</SelectItem>)}</SelectContent>
          </Select>
          <input type="datetime-local" className="h-9 rounded-md border bg-card px-2 text-sm" value={when} onChange={(e) => setWhen(e.target.value)} aria-label={t('score.scheduledAria')} />
          <Button className="h-9" disabled={score.isPending} onClick={() => score.mutate(false)}>{score.isPending && <Loader2 className="animate-spin" />}{t('score.btn')}</Button>
          {res?.needsHook && <Button variant="outline" className="h-9" disabled={score.isPending} onClick={() => score.mutate(true)}>{t('score.btnWithHook')}</Button>}
        </div>
        {res && (
          <div className="space-y-2 text-sm">
            <div className="font-medium">{t('score.match', { matched: res.matched, checkable: res.checkable })}</div>
            {res.hook.note && <p className="text-xs text-muted-foreground">{res.hook.note}</p>}
            {res.checkable === 0 && <p className="text-muted-foreground">{t('score.noRules')}</p>}
            {res.lessons.map((l) => (
              <div key={l.path} className="space-y-0.5">
                <div className="font-medium">{l.title}</div>
                {l.checks.map((c, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-muted-foreground">
                    {c.ok === true ? <Check className="size-3.5 text-ok-foreground" /> : c.ok === false ? <X className="size-3.5 text-destructive" /> : <CircleHelp className="size-3.5" />}
                    {c.text}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
