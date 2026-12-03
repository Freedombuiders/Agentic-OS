import { useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { kaneI18n } from '@/i18n/kane'
import { kaneApi, kaneKeys, useKaneMutation } from './kane-api'

/** Hộp thoại "Bot tìm format từ Dream 100". videoIds có thì chỉ xét các video đã chọn, không thì lấy theo ngưỡng ratio. */
export function DiscoverDialog({ open, onOpenChange, videoIds }: { open: boolean; onOpenChange: (o: boolean) => void; videoIds?: string[] }) {
  const t = kaneI18n.useT()
  const [minRatio, setMinRatio] = useState('3')
  const [limit, setLimit] = useState('20')
  const picked = !!videoIds?.length
  const run = useKaneMutation(
    () => kaneApi.discoverFormats(picked ? { videoIds } : { minRatio: Number(minRatio) || 3, limit: Number(limit) || 20 }),
    { keys: [kaneKeys.tasks('kane-formats')], ok: () => { toast.success(t('discover.toast')); onOpenChange(false) } },
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={(e) => { e.preventDefault(); run.mutate(undefined) }} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t('discover.title')}</DialogTitle>
            <DialogDescription>{picked ? t('discover.descPicked', { count: videoIds?.length ?? 0 }) : t('discover.desc')}</DialogDescription>
          </DialogHeader>
          {picked ? null : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="dc-ratio">{t('discover.minRatio')}</Label><Input id="dc-ratio" type="number" min={0} step={0.5} value={minRatio} onChange={(e) => setMinRatio(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="dc-limit">{t('discover.limit')}</Label><Input id="dc-limit" type="number" min={1} max={50} value={limit} onChange={(e) => setLimit(e.target.value)} /></div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={run.isPending}>{run.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {t('discover.send')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
