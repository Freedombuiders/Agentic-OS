import { useState } from 'react'
import { Loader2, Settings } from 'lucide-react'
import { toast } from 'sonner'
import type { KaneSettings } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { BotSelect } from '@/features/care/bot-select'
import { kaneI18n } from '@/i18n/kane'
import { kaneApi, useKaneMutation, useKaneSettings } from './kane-api'

const ROLES = ['writer', 'reviewer', 'strategist', 'publisher'] as const

function Body({ initial, onClose }: { initial: KaneSettings; onClose: () => void }) {
  const t = kaneI18n.useT()
  const [s, setS] = useState<KaneSettings>(initial)
  const num = (k: 'ideasPerDay' | 'reviewMinScore' | 'maxRewrites' | 'autoMinScore') => (v: string) => setS((x) => ({ ...x, [k]: Number(v) }))
  const save = useKaneMutation(() => kaneApi.saveSettings(s), { keys: [['kane']], ok: () => { toast.success(t('settings.saved')); onClose() } })
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }} className="space-y-5">
      <DialogHeader>
        <DialogTitle>{t('settings.title')}</DialogTitle>
        <DialogDescription>{t('settings.desc')}</DialogDescription>
      </DialogHeader>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">{t('settings.botsLegend')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((r) => (
            <div key={r} className="space-y-1.5">
              <Label htmlFor={`ks-bot-${r}`}>{t(`settings.role.${r}`)}</Label>
              <BotSelect id={`ks-bot-${r}`} value={s.bots[r]} onChange={(v) => setS((x) => ({ ...x, bots: { ...x.bots, [r]: v } }))} noneLabel={t('settings.defaultBot')} />
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">{t('settings.scheduleLegend')}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="ks-ideas-time">{t('settings.ideasTime')}</Label>
            <Input id="ks-ideas-time" type="time" disabled={s.ideasTime === null} value={s.ideasTime ?? ''} onChange={(e) => setS((x) => ({ ...x, ideasTime: e.target.value || null }))} />
            <label className="flex items-center gap-2 text-xs text-muted-foreground"><Switch checked={s.ideasTime === null} onCheckedChange={(v) => setS((x) => ({ ...x, ideasTime: v ? null : '06:20' }))} /> {t('settings.off')}</label>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ks-per-day">{t('settings.ideasPerDay')}</Label><Input id="ks-per-day" type="number" min={1} max={30} value={s.ideasPerDay} onChange={(e) => num('ideasPerDay')(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="ks-pub-time">{t('settings.publishTime')}</Label><Input id="ks-pub-time" type="time" value={s.publishTime} onChange={(e) => e.target.value && setS((x) => ({ ...x, publishTime: e.target.value }))} /></div>
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">{t('settings.qualityLegend')}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="ks-review-min">{t('settings.reviewMinScore')}</Label><Input id="ks-review-min" type="number" min={0} max={100} value={s.reviewMinScore} onChange={(e) => num('reviewMinScore')(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="ks-rewrites">{t('settings.maxRewrites')}</Label><Input id="ks-rewrites" type="number" min={0} max={5} value={s.maxRewrites} onChange={(e) => num('maxRewrites')(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="ks-auto-min">{t('settings.autoMinScore')}</Label><Input id="ks-auto-min" type="number" min={0} max={100} value={s.autoMinScore} onChange={(e) => num('autoMinScore')(e.target.value)} /></div>
        </div>
        <label className="flex items-start gap-2 text-sm"><Switch checked={s.autoPublish} onCheckedChange={(v) => setS((x) => ({ ...x, autoPublish: v }))} /> <span>{t('settings.autoPublish')}<span className="block text-xs text-muted-foreground">{t('settings.autoPublishHint')}</span></span></label>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : null} {t('common.save')}</Button>
      </DialogFooter>
    </form>
  )
}

/** Nút bánh răng ở đầu Kho nội dung: bot cho từng vai, giờ chạy, ngưỡng điểm, tự đăng. */
export function KaneSettingsButton() {
  const t = kaneI18n.useT()
  const [open, setOpen] = useState(false)
  const settings = useKaneSettings()
  return (
    <>
      <Button variant="outline" size="icon-sm" aria-label={t('settings.openAria')} onClick={() => setOpen(true)}><Settings /></Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {settings.data ? <Body initial={settings.data} onClose={() => setOpen(false)} /> : <p className="py-8 text-center text-sm text-muted-foreground"><Loader2 className="mx-auto animate-spin" /></p>}
        </DialogContent>
      </Dialog>
    </>
  )
}
