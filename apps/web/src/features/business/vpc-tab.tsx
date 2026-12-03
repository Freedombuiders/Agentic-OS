import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { RECORD_PATHS, VPC_BLOCK_LABELS, VPC_MAP, VPC_PROFILE, type BrainRecord, type CanvasItem, type VpcBlock, type VpcData } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { businessI18n } from '@/i18n/business'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { createRecord, recordKey, useInvalidateSegments, useRecord, useSegments } from './business-api'
import { BlockEditSheet, CanvasCell, RecordHeader, useRecordSaver, type BlockDef } from './canvas-parts'

const emptyVpc = (phanKhuc: string): VpcData => ({ phanKhuc, jobs: [], pains: [], gains: [], products: [], painRelievers: [], gainCreators: [] })

function Loaded({ path, record }: { path: string; record: BrainRecord<VpcData> }) {
  const t = businessI18n.useT()
  const locale = useLocale()
  const { save, saving } = useRecordSaver(path, record)
  const [editing, setEditing] = useState<VpcBlock | null>(null)
  const def = (b: VpcBlock): BlockDef => ({ key: b, label: VPC_BLOCK_LABELS[b][locale], hint: VPC_BLOCK_LABELS[b].hint })
  const col = (title: string, blocks: readonly VpcBlock[], round: boolean) => (
    <div className={cn('flex flex-col gap-2 border p-3', round ? 'rounded-[36px] border-primary/30 bg-primary/[0.04]' : 'rounded-[14px] bg-muted/30')}>
      <h3 className="px-1 text-center text-[13px] font-semibold text-primary">{title}</h3>
      {blocks.map((b) => <CanvasCell key={b} def={def(b)} items={record.data[b]} onEdit={() => setEditing(b)} round={round} className="rounded-[20px]" />)}
    </div>
  )
  return (
    <div className="flex flex-col gap-3">
      <RecordHeader record={record} title={record.data.phanKhuc} description={record.data.moTa} saving={saving} onState={(s) => void save(record.data, s)} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {col(t('vpc.map'), VPC_MAP, false)}
        {col(t('vpc.profile'), VPC_PROFILE, true)}
      </div>
      <BlockEditSheet
        def={editing ? def(editing) : null}
        items={editing ? record.data[editing] : []}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        saving={saving}
        onSave={async (items: CanvasItem[]) => { if (editing && (await save({ ...record.data, [editing]: items }))) setEditing(null) }}
      />
    </div>
  )
}

function NewSegmentDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (path: string) => void }) {
  const t = businessI18n.useT()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit() {
    // Tên file không được chứa dấu / hoặc ký tự cấm.
    const clean = name.trim().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (!clean) return
    const path = `${RECORD_PATHS.vpcDir}/${clean}.md`
    setBusy(true)
    try {
      qc.setQueryData(recordKey(path), await createRecord(path, 'vpc', clean, emptyVpc(clean)))
      setName(''); onOpenChange(false); onCreated(path)
    } catch (err) { toast.error(err instanceof Error ? err.message : String(err)) } finally { setBusy(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('vpc.newSegment')}</DialogTitle></DialogHeader>
        <Input autoFocus value={name} placeholder={t('vpc.newSegmentName')} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submit() }} />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button disabled={busy || !name.trim()} onClick={() => void submit()}>{t('common.create')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function VpcTab() {
  const t = businessI18n.useT()
  const segs = useSegments()
  const refresh = useInvalidateSegments()
  const [path, setPath] = useState<string | null>(null)
  const [dlg, setDlg] = useState(false)
  const list = segs.data ?? []
  useEffect(() => { if (!path && list.length) setPath(list[0]!.path) }, [path, list])
  const rec = useRecord<VpcData>(path)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-muted-foreground">{t('vpc.segment')}:</span>
        {list.map((s) => (
          <Button key={s.path} size="sm" variant={s.path === path ? 'default' : 'outline'} className="h-7 rounded-full text-[12px]" onClick={() => setPath(s.path)}>{s.name}</Button>
        ))}
        <Button size="sm" variant="ghost" className="h-7 text-[12px]" onClick={() => setDlg(true)}><Plus className="size-3.5" />{t('vpc.newSegment')}</Button>
      </div>
      {segs.isLoading ? <Skeleton className="h-80 w-full" /> : !list.length ? (
        <div className="flex flex-col items-center gap-2 rounded-[14px] border border-dashed py-14 text-center">
          <h3 className="font-semibold">{t('empty.vpcTitle')}</h3>
          <p className="max-w-md text-sm text-muted-foreground">{t('empty.vpcDesc')}</p>
        </div>
      ) : rec.isLoading || !path ? <Skeleton className="h-80 w-full" /> : rec.data ? <Loaded key={path} path={path} record={rec.data} /> : (
        <p className="text-sm text-muted-foreground">{t('common.loadError', { msg: String(rec.error?.message ?? '') })}</p>
      )}
      <NewSegmentDialog open={dlg} onOpenChange={setDlg} onCreated={(p) => { setPath(p); void refresh() }} />
    </div>
  )
}
