import { useState } from 'react'
import { toast } from 'sonner'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { dateTimeVi, today } from '../../lib/format'
import { Callout, Empty, SaveIndicator, Section, useConfirm } from '../../ui/common'
import { WHO_STATUS, whoSnapshot } from '../../domain/features'
import { CAMPAIGN_STATUS, JOURNEY_FIELDS, defaultJourney } from '../../domain/marketing'
import { DemoBanner, Lbl, NumInput, SimpleSelect, toOptions } from '../features/parts'

/** 4.1 Chọn WHO → lập chiến dịch (kèm ảnh chụp WHO) + sửa chiến dịch đang chọn. */
export function WhoPickTab({ camp, setCid }: { camp?: GrowthRecord; setCid: (id: string) => void }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const whos = db.list('who')
  const [whoId, setWhoId] = useState(whos.find((w) => w.priority === 'uu-tien')?.id ?? whos[0]?.id ?? '')
  const [name, setName] = useState('')
  const snap = camp?.whoSnapshot
  const cur = camp ? db.get('who', camp.whoHypothesisId) : undefined
  const snapOf = (w: GrowthRecord) => whoSnapshot(w, (id) => db.get('feature', id)?.name)
  return (
    <div className="space-y-4">
      {dialog}
      <Section title="Lập chiến dịch cho một giả thuyết WHO">
        {whos.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <SimpleSelect
              className="w-80"
              value={whoId}
              onChange={setWhoId}
              options={whos.map((d) => ({ value: d.id, label: `${d.code} · ${d.name} · ${WHO_STATUS[d.status]}${d.priority === 'uu-tien' ? ' · ƯU TIÊN' : ''}` }))}
            />
            <Input className="h-8 w-60" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên chiến dịch (tuỳ chọn)" />
            <Button
              size="sm"
              disabled={!whoId}
              onClick={async () => {
                const w = db.get('who', whoId)
                if (!w) return toast.error('Chọn một giả thuyết WHO ở Bước 4 trước.')
                const rec = await act.create(
                  'campaign',
                  { name: name || `Chiến dịch ${w.code}`, whoHypothesisId: w.id, whoSnapshot: snapOf(w), journey: defaultJourney(), startDate: today() },
                  { summary: `Tạo chiến dịch cho ${w.code} (ảnh chụp WHO phiên bản ${w.version})` },
                )
                setCid(rec.id)
                setName('')
                toast.success('Đã tạo chiến dịch — đã lưu ảnh chụp WHO tại thời điểm lập kế hoạch')
              }}
            >
              Tạo chiến dịch
            </Button>
          </div>
        ) : (
          <p className="text-sm">Chưa có giả thuyết WHO. Tạo ở tab “B4 · Đặc điểm chung” → mục 5.</p>
        )}
      </Section>
      {camp && snap && (
        <Section
          title={`${camp.name} — ảnh chụp ${snap.code} phiên bản ${snap.version}`}
          actions={
            cur && cur.version !== snap.version ? (
              <Button
                size="xs"
                variant="outline"
                onClick={async () => {
                  if (!(await ask({ title: 'Cập nhật ảnh chụp WHO?', description: `Giả thuyết đã sang phiên bản ${cur.version}. Ảnh chụp cũ (v${snap.version}) sẽ được thay.` }))) return
                  await act.patch('campaign', camp.id, { whoSnapshot: snapOf(cur) }, { summary: 'Cập nhật ảnh chụp WHO' })
                  toast.success('Đã cập nhật ảnh chụp')
                }}
              >
                WHO đã đổi (v{cur.version}) — cập nhật
              </Button>
            ) : (
              <Badge>Khớp phiên bản hiện tại</Badge>
            )
          }
        >
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
            {(
              [
                ['Tên WHO', snap.name],
                ['Đặc điểm', (snap.features ?? []).join(' · ')],
                ['Nỗi đau', snap.pain],
                ['Sự kiện kích hoạt', snap.trigger],
                ['Điều kiện quyết định', snap.decisionCondition],
                ['Bằng chứng', snap.evidence],
                ['Những điểm chưa rõ', snap.unknowns],
                ['Chụp lúc', dateTimeVi(snap.takenAt)],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="whitespace-pre-wrap">{v || <span className="text-muted-foreground">chưa có</span>}</dd>
              </div>
            ))}
          </dl>
          <CampaignForm id={camp.id} />
        </Section>
      )}
    </div>
  )
}

function CampaignForm({ id }: { id: string }) {
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const { record: t, set, state, resolve } = useRecordEditor('campaign', id)
  if (!t) return null
  return (
    <div className="mt-4 space-y-3 border-t pt-3">
      {dialog}
      {t.isDemo && <DemoBanner />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Lbl label="Tên chiến dịch">
          <Input value={t.name} onChange={(e) => set({ name: e.target.value })} />
        </Lbl>
        <Lbl label="Trạng thái">
          <SimpleSelect value={t.status} onChange={(v) => set({ status: v })} options={toOptions(CAMPAIGN_STATUS)} />
        </Lbl>
        <Lbl label="Bắt đầu">
          <Input type="date" value={t.startDate ?? ''} onChange={(e) => set({ startDate: e.target.value })} />
        </Lbl>
        <Lbl label="Kết thúc">
          <Input type="date" value={t.endDate ?? ''} onChange={(e) => set({ endDate: e.target.value })} />
        </Lbl>
        <Lbl label="Ngân sách">
          <NumInput money min={0} value={t.budget} onChange={(v) => set({ budget: v })} />
        </Lbl>
      </div>
      <div className="flex items-center justify-between">
        <SaveIndicator state={state} onResolve={resolve} />
        <Button
          size="xs"
          variant="destructive"
          onClick={async () => {
            const reason = await ask<string>({ title: 'Xoá chiến dịch?', description: 'Chuyển vào thùng rác cùng sổ chi phí của nó.', input: { label: 'Lý do' }, danger: true, confirmText: 'Chuyển vào thùng rác' })
            if (reason !== null) await act.softDelete('campaign', id, String(reason))
          }}
        >
          Xoá chiến dịch…
        </Button>
      </div>
    </div>
  )
}

/** 4.2 Hành trình mua 7 giai đoạn. */
export function JourneyTab({ camp }: { camp: GrowthRecord }) {
  const { record: t, set, state, resolve } = useRecordEditor('campaign', camp.id)
  if (!t) return null
  const journey: Record<string, string>[] = t.journey ?? []
  const upd = (i: number, k: string, v: string) => set({ journey: journey.map((r, j) => (j === i ? { ...r, [k]: v } : r)) })
  return (
    <Section title="Hành trình mua 7 giai đoạn" actions={<SaveIndicator state={state} onResolve={resolve} />}>
      {journey.length === 0 && <Callout tone="warn">Chiến dịch này chưa có hành trình (tạo từ plugin cũ?).</Callout>}
      {journey.length === 0 && (
        <Button size="sm" className="mt-2" onClick={() => set({ journey: defaultJourney() })}>
          Tạo 7 giai đoạn
        </Button>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="text-left">Giai đoạn</th>
              {JOURNEY_FIELDS.map(([, l]) => (
                <th key={l} className="text-left font-medium">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {journey.map((a, i) => (
              <tr key={a.key} className="align-top">
                <th className="whitespace-nowrap pr-2 text-left">{a.label}</th>
                {JOURNEY_FIELDS.map(([k]) => (
                  <td key={k}>
                    <Textarea key={String(a[k])} rows={3} className="min-h-0 text-xs" defaultValue={String(a[k] ?? '')} onBlur={(e) => e.target.value !== (a[k] ?? '') && upd(i, k, e.target.value)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

export function NoCampaign() {
  return (
    <Empty>
      <strong>Chưa có chiến dịch.</strong> Vào “4.1 Chọn WHO” chọn một giả thuyết WHO để lập kế hoạch.
    </Empty>
  )
}
