import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CareRulesSchema, type CareRules } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { careI18n } from '@/i18n/care'
import { useRules } from './care-api'

type Draft = Record<Exclude<keyof CareRules, 'handoffKeywords' | 'quietEnabled'>, string> & { quietEnabled: boolean; handoffKeywords: string }

const toDraft = (r: CareRules): Draft => ({
  quietEnabled: r.quietEnabled, quietStartHour: String(r.quietStartHour), quietEndHour: String(r.quietEndHour),
  humanPauseMinutes: String(r.humanPauseMinutes), maxRepliesPerConversationDay: String(r.maxRepliesPerConversationDay),
  turnDebounceSeconds: String(r.turnDebounceSeconds), handoffKeywords: r.handoffKeywords.join('\n'),
})

export function RulesTab() {
  const t = careI18n.useT()
  const q = useRules()
  const qc = useQueryClient()
  const [d, setD] = useState<Draft | null>(null)
  useEffect(() => { if (q.data) setD(toDraft(q.data)) }, [q.data])
  const save = useMutation({
    mutationFn: (v: CareRules) => api<CareRules>('/care/rules', { method: 'PUT', body: JSON.stringify(v) }),
    onSuccess: () => { toast.success(t('rules.saved')); void qc.invalidateQueries({ queryKey: ['care', 'rules'] }) },
    onError: (e) => toast.error(e.message),
  })

  if (!d) return <p className="text-sm text-muted-foreground">{q.isError ? t('rules.loadError') : t('common.loading')}</p>
  const set = (k: keyof Draft, v: string | boolean) => setD({ ...d, [k]: v })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = CareRulesSchema.safeParse({
      quietEnabled: d.quietEnabled, quietStartHour: Number(d.quietStartHour), quietEndHour: Number(d.quietEndHour),
      humanPauseMinutes: Number(d.humanPauseMinutes), maxRepliesPerConversationDay: Number(d.maxRepliesPerConversationDay),
      turnDebounceSeconds: Number(d.turnDebounceSeconds),
      handoffKeywords: d.handoffKeywords.split('\n').map((s) => s.trim()).filter(Boolean),
    })
    if (!parsed.success) { toast.error(t('rules.rangeError')); return }
    save.mutate(parsed.data)
  }
  const num = (id: string, k: keyof Draft, label: string, hint?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" value={d[k] as string} onChange={(e) => set(k, e.target.value)} className="w-32" />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
  return (
    <form onSubmit={submit} className="max-w-2xl space-y-4">
      <p className="text-sm text-muted-foreground">
        {t('rules.antiBanNotice')}
      </p>
      <Card>
        <CardHeader><CardTitle>{t('rules.cardTitle')}</CardTitle><CardDescription>{t('rules.cardDesc')}</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={d.quietEnabled} onCheckedChange={(v) => set('quietEnabled', v)} aria-label={t('rules.quietAria')} /> {t('rules.quietLabel')}
            </label>
            <div className="flex flex-wrap gap-6">
              {num('q-start', 'quietStartHour', t('rules.startHour'))}
              {num('q-end', 'quietEndHour', t('rules.endHour'))}
            </div>
          </div>
          {num('human', 'humanPauseMinutes', t('rules.humanPause'), t('rules.humanPauseHint'))}
          {num('cap', 'maxRepliesPerConversationDay', t('rules.dailyCap'))}
          {num('debounce', 'turnDebounceSeconds', t('rules.debounce'), t('rules.debounceHint'))}
          <div className="space-y-1.5">
            <Label htmlFor="kw">{t('rules.keywordsLabel')}</Label>
            <Textarea id="kw" rows={5} value={d.handoffKeywords} onChange={(e) => set('handoffKeywords', e.target.value)} placeholder={t('rules.keywordsPlaceholder')} />
            <p className="text-xs text-muted-foreground">{t('rules.keywordsHint')}</p>
          </div>
        </CardContent>
        <CardFooter><Button type="submit" disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button></CardFooter>
      </Card>
    </form>
  )
}
