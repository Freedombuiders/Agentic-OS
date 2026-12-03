import { useState } from 'react'
import { Bot, Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { kaneI18n } from '@/i18n/kane'
import { DiscoverDialog } from './discover-dialog'
import { errMsg, kaneApi, useFormats } from './kane-api'

/** Thanh thao tác dính đáy khi chọn nhiều video Dream 100: Bot tìm format, thêm hàng loạt vào GSB. */
export function VideoBulkBar({ ids, onClear }: { ids: string[]; onClear: () => void }) {
  const t = kaneI18n.useT()
  const qc = useQueryClient()
  const formats = useFormats()
  const [discover, setDiscover] = useState(false)
  const [gsbOpen, setGsbOpen] = useState(false)
  const [formatId, setFormatId] = useState('')
  const [busy, setBusy] = useState(false)

  async function addAll() {
    setBusy(true)
    const res = await Promise.allSettled(ids.map((videoId) => kaneApi.gsbFromVideo({ videoId, formatId })))
    setBusy(false)
    const ok = res.filter((r) => r.status === 'fulfilled').length
    const bad = res.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (ok) toast.success(t('bulk.gsbToast', { count: ok }))
    if (bad) toast.error(errMsg(bad.reason))
    void qc.invalidateQueries({ queryKey: ['kane'] })
    if (!bad) { setGsbOpen(false); onClear() }
  }

  return (
    <>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-[14px] border bg-card px-3 py-2 shadow-md" role="region" aria-label={t('bulk.aria')}>
        <span className="text-sm font-medium">{t('bulk.selected', { count: ids.length })}</span>
        <Button size="sm" onClick={() => setDiscover(true)}><Bot /> {t('bulk.discover', { count: ids.length })}</Button>
        <Button size="sm" variant="outline" onClick={() => setGsbOpen(true)}><Plus /> {t('bulk.addGsb', { count: ids.length })}</Button>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onClear}><X /> {t('bulk.clear')}</Button>
      </div>
      <DiscoverDialog open={discover} onOpenChange={setDiscover} videoIds={ids} />
      <Dialog open={gsbOpen} onOpenChange={setGsbOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('bulk.gsbTitle', { count: ids.length })}</DialogTitle>
            <DialogDescription>{t('videoAct.dialogDesc')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-gsb-f">{t('videoAct.formatLabel')}</Label>
            <Select value={formatId} onValueChange={setFormatId}>
              <SelectTrigger id="bulk-gsb-f" className="w-full"><SelectValue placeholder={t('videoAct.chooseFormat')} /></SelectTrigger>
              <SelectContent>{(formats.data ?? []).map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
            {formats.data?.length === 0 ? <p className="text-xs text-muted-foreground">{t('videoAct.noFormats')}</p> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGsbOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={!formatId || busy} onClick={() => void addAll()}>{busy ? <Loader2 className="animate-spin" /> : null} {t('videoAct.addToGsb')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
