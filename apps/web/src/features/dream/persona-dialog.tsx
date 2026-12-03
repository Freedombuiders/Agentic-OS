import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { DEFAULT_PERSONA, type DreamPersona } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { dreamI18n } from '@/i18n/dream'
import { useLocale } from '@/lib/i18n'
import { errMsg } from './analysis-common'
import { studioApi } from './dream-api'

export function PersonaDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = dreamI18n.useT()
  const q = useQuery({ queryKey: ['dream', 'persona'], queryFn: studioApi.persona, enabled: open })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {q.data ? <PersonaForm key={String(open)} initial={q.data} onOpenChange={onOpenChange} /> : <p className="text-muted-foreground text-sm">{t('common.loading')}</p>}
      </DialogContent>
    </Dialog>
  )
}

function PersonaForm({ initial, onOpenChange }: { initial: DreamPersona; onOpenChange: (o: boolean) => void }) {
  const t = dreamI18n.useT()
  const locale = useLocale()
  const qc = useQueryClient()
  const [form, setForm] = useState<DreamPersona>(initial ?? DEFAULT_PERSONA)

  const save = useMutation({
    mutationFn: () => studioApi.savePersona({ ...form, targetSeconds: Math.min(1800, Math.max(10, Math.round(form.targetSeconds) || 60)) }),
    onSuccess: (p) => {
      qc.setQueryData(['dream', 'persona'], p)
      toast.success(t('persona.savedToast'))
      onOpenChange(false)
    },
    onError: (e) => toast.error(errMsg(e, locale)),
  })

  return (
    <>
        <DialogHeader>
          <DialogTitle>{t('persona.title')}</DialogTitle>
          <DialogDescription>{t('persona.desc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="persona-voice">{t('persona.voiceLabel')}</Label>
            <Textarea
              id="persona-voice"
              rows={8}
              value={form.voice}
              onChange={(e) => setForm({ ...form, voice: e.target.value })}
              placeholder={t('persona.voicePlaceholder')}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="persona-sec">{t('persona.targetSeconds')}</Label>
              <Input id="persona-sec" type="number" min={10} max={1800} value={form.targetSeconds} onChange={(e) => setForm({ ...form, targetSeconds: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="persona-lang">{t('persona.language')}</Label>
              <Input id="persona-lang" value={form.language} maxLength={40} onChange={(e) => setForm({ ...form, language: e.target.value })} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('common.close')}</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
        </DialogFooter>
    </>
  )
}
