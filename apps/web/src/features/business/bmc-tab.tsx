import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { RECORD_PATHS, type BmcBlock, type BmcData, type BrainRecord, type CanvasItem } from '@aios/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { BMC_BLOCK_LABELS } from '@aios/shared'
import { businessI18n } from '@/i18n/business'
import { useLocale } from '@/lib/i18n'
import { BmcBotCard } from './bmc-bot-card'
import { BmcCanvas } from './bmc-canvas'
import { BmcInterview } from './bmc-interview'
import { BlockDetail } from './block-detail'
import { createRecord, recordKey, useRecord } from './business-api'
import { BlockEditSheet, RecordHeader, useRecordSaver, type BlockDef } from './canvas-parts'
import { useHandoffAction } from './use-handoff-action'

const PATH = RECORD_PATHS.bmc
const emptyBmc = (ten: string): BmcData => ({
  ten, keyPartners: [], keyActivities: [], keyResources: [], valuePropositions: [], customerRelationships: [], channels: [], customerSegments: [], costStructure: [], revenueStreams: [],
})

function Loaded({ record, view, setView, step }: { record: BrainRecord<BmcData>; view: 'canvas' | 'interview'; setView: (v: 'canvas' | 'interview', step?: string) => void; step: string | null }) {
  const locale = useLocale()
  const { save, saving } = useRecordSaver(PATH, record)
  const handoff = useHandoffAction()
  const [detail, setDetail] = useState<BmcBlock | null>(null)
  const [editing, setEditing] = useState<BmcBlock | null>(null)
  const def = (b: BmcBlock): BlockDef => ({ key: b, label: BMC_BLOCK_LABELS[b][locale], hint: BMC_BLOCK_LABELS[b].hint })
  const t = businessI18n.useT()
  return (
    <div className="flex flex-col gap-3">
      <RecordHeader record={record} title={record.data.ten} description={record.data.moTa} saving={saving} onState={(s) => void save(record.data, s)} />
      {view === 'canvas' ? (
        <BmcCanvas data={record.data} onOpen={setDetail} />
      ) : (
        <BmcInterview record={record} path={PATH} initialStep={step} />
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

export function BmcTab() {
  const t = businessI18n.useT()
  const qc = useQueryClient()
  const q = useRecord<BmcData>(PATH)
  const [creating, setCreating] = useState(false)
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'interview' ? 'interview' : 'canvas'
  const setView = (v: 'canvas' | 'interview', step?: string) => setParams((p) => {
    const n = new URLSearchParams(p)
    if (v === 'interview') n.set('view', 'interview'); else n.delete('view')
    if (step) n.set('step', step); else n.delete('step')
    return n
  }, { replace: true })

  // Quay lại cửa sổ thì tải lại hồ sơ để thấy phần bot vừa sửa.
  useEffect(() => {
    const onFocus = () => void qc.invalidateQueries({ queryKey: recordKey(PATH) })
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [qc])

  let body
  if (q.isLoading) body = <Skeleton className="h-80 w-full" />
  else if (q.isError) body = <Alert variant="destructive"><AlertDescription>{t('common.loadError', { msg: String(q.error?.message ?? '') })}</AlertDescription></Alert>
  else if (!q.data) {
    body = (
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
  } else body = <Loaded record={q.data} view={view} setView={setView} step={params.get('step')} />

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ToggleGroup type="single" variant="outline" value={view} onValueChange={(v) => v && setView(v as 'canvas' | 'interview')}>
          <ToggleGroupItem value="canvas" className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">{t('view.canvas')}</ToggleGroupItem>
          <ToggleGroupItem value="interview" className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">{t('view.interview')}</ToggleGroupItem>
        </ToggleGroup>
        <div className="w-full lg:ml-auto lg:w-[640px]"><BmcBotCard /></div>
      </div>
      {body}
    </div>
  )
}
