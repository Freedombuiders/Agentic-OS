import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BMC_BLOCK_LABELS, RECORD_PATHS, type BmcBlock, type BmcData, type BrainRecord, type CanvasItem } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { businessI18n } from '@/i18n/business'
import { useLocale } from '@/lib/i18n'
import { BmcCanvas } from './bmc-canvas'
import { BmcInterview } from './bmc-interview'
import { BlockDetail } from './block-detail'
import { createRecord, recordKey, useRecord } from './business-api'
import { BlockEditSheet, RecordHeader, useRecordSaver, type BlockDef } from './canvas-parts'
import { useHandoffAction } from './use-handoff-action'

export type BmcView = 'canvas' | 'interview'

const PATH = RECORD_PATHS.bmc
const emptyBmc = (ten: string): BmcData => ({
  ten, keyPartners: [], keyActivities: [], keyResources: [], valuePropositions: [], customerRelationships: [], channels: [], customerSegments: [], costStructure: [], revenueStreams: [],
})

function Loaded({ record, view, setView, step }: { record: BrainRecord<BmcData>; view: BmcView; setView: (v: BmcView, step?: string) => void; step: string | null }) {
  const locale = useLocale()
  const { save, saving } = useRecordSaver(PATH, record)
  const handoff = useHandoffAction()
  const [detail, setDetail] = useState<BmcBlock | null>(null)
  const [editing, setEditing] = useState<BmcBlock | null>(null)
  const def = (b: BmcBlock): BlockDef => ({ key: b, label: BMC_BLOCK_LABELS[b][locale], hint: BMC_BLOCK_LABELS[b].hint })
  const t = businessI18n.useT()
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <RecordHeader record={record} title={record.data.ten} description={record.data.moTa} saving={saving} onState={(s) => void save(record.data, s)} />
      {view === 'canvas' ? (
        <BmcCanvas data={record.data} onOpen={setDetail} />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto pb-6">
          <BmcInterview record={record} path={PATH} initialStep={step} />
        </div>
      )}
      <BlockDetail
        block={detail}
        data={record.data}
        onBlock={setDetail}
        onClose={() => setDetail(null)}
        onEdit={(b) => { setDetail(null); setEditing(b) }}
        onAsk={(b) => void handoff.run({ mode: 'block', block: b, note: t('detail.askNote') })}
        onJump={(b) => { setDetail(null); setView('interview', b) }}
        asking={handoff.pending}
      />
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

export function BmcTab({ view, setView, step }: { view: BmcView; setView: (v: BmcView, step?: string) => void; step: string | null }) {
  const t = businessI18n.useT()
  const qc = useQueryClient()
  const q = useRecord<BmcData>(PATH)
  const [creating, setCreating] = useState(false)

  // Quay lại cửa sổ thì tải lại hồ sơ để thấy phần bot vừa sửa.
  useEffect(() => {
    const onFocus = () => void qc.invalidateQueries({ queryKey: recordKey(PATH) })
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [qc])

  if (q.isLoading) return <Skeleton className="min-h-80 flex-1 w-full rounded-[14px]" />
  if (q.isError) return <Alert variant="destructive"><AlertDescription>{t('common.loadError', { msg: String(q.error?.message ?? '') })}</AlertDescription></Alert>
  if (!q.data) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[14px] border border-dashed py-14 text-center">
        <h3 className="font-semibold">{t('empty.bmcTitle')}</h3>
        <p className="max-w-md text-sm text-muted-foreground">{t('empty.bmcDesc')}</p>
        <Button disabled={creating} onClick={async () => {
          setCreating(true)
          try {
            const name = t('bmc.defaultName')
            qc.setQueryData(recordKey(PATH), await createRecord(PATH, 'bmc', name, emptyBmc(name)))
          } catch (err) { toast.error(err instanceof Error ? err.message : String(err)); await qc.invalidateQueries({ queryKey: recordKey(PATH) }) } finally { setCreating(false) }
        }}>{t('empty.bmcButton')}</Button>
      </div>
    )
  }
  return <Loaded record={q.data} view={view} setView={setView} step={step} />
}
