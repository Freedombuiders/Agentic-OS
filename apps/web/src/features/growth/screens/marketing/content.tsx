import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { dateVi, money, today, uid } from '../../lib/format'
import type { FieldDef } from '../../lib/fields'
import { FieldForm } from '../../ui/field-form'
import { Callout, DEMO_LABEL, SaveIndicator, Section, SplitView, useConfirm } from '../../ui/common'
import {
  CHANNEL_DECISION,
  CONTENT_FORMAT,
  CONTENT_STATUS,
  COST_TYPES,
  CTA_DEFAULT,
  LINK_DEFAULT,
  MESSAGE_FIELDS,
  MSG_APPROVAL,
  channelCost,
  contentFunnel,
  messagePreview,
} from '../../domain/marketing'
import { DemoBadge, Lbl, NumInput, SimpleSelect, TextArea, toOptions } from '../features/parts'

const CONTENT_FIELDS: FieldDef[] = [
  { key: 'pain', label: 'Nỗi đau', type: 'longtext', essential: true },
  { key: 'falseBelief', label: 'Niềm tin sai', type: 'longtext', essential: true },
  { key: 'newBelief', label: 'Niềm tin mới', type: 'longtext', essential: true },
  { key: 'topic', label: 'Chủ đề', type: 'text', essential: true },
  { key: 'angle', label: 'Góc nhìn', type: 'text' },
  { key: 'format', label: 'Dạng', type: 'select', essential: true, options: toOptions(CONTENT_FORMAT) },
  { key: 'hook', label: 'Câu mở (hook)', type: 'longtext', essential: true },
  { key: 'bodyOutline', label: 'Dàn ý thân bài', type: 'longtext' },
  { key: 'cta', label: 'CTA', type: 'text' },
  { key: 'channel', label: 'Kênh', type: 'text', essential: true },
  { key: 'publishDate', label: 'Ngày đăng', type: 'date', essential: true },
  { key: 'responsiblePerson', label: 'Người phụ trách', type: 'text' },
  { key: 'status', label: 'Trạng thái', type: 'select', essential: true, options: toOptions(CONTENT_STATUS) },
]
const CHANNEL_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Tên kênh', type: 'text', required: true, essential: true },
  { key: 'reason', label: 'Lý do chọn', type: 'longtext', essential: true, guide: { meaning: 'Vì sao kênh này hợp WHO — dựa trên dữ liệu nguồn khách ở Bước 2–2.', warn: 'Không mặc định Facebook/Google là tốt nhất.', example: '3/3 khách Top đến từ giới thiệu' } },
  { key: 'customerBehavior', label: 'Hành vi khách trên kênh', type: 'longtext', essential: true },
  { key: 'budget', label: 'Ngân sách', type: 'money', essential: true, min: 0 },
  { key: 'timeframe', label: 'Thời gian', type: 'text', essential: true },
  { key: 'contentFocus', label: 'Nội dung', type: 'longtext' },
  { key: 'owner', label: 'Người phụ trách', type: 'text', essential: true },
  { key: 'kpi', label: 'KPI', type: 'text', essential: true },
  { key: 'result', label: 'Kết quả', type: 'longtext' },
  { key: 'decision', label: 'Quyết định', type: 'select', essential: true, options: toOptions(CHANNEL_DECISION) },
]

/** 4.3 Thông điệp. */
export function MessageTab({ camp }: { camp: GrowthRecord }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const msgs = db.list('message').filter((m) => m.campaignId === camp.id).sort((a, b) => a.version - b.version)
  const [sel, setSel] = useState('')
  const cur = msgs.find((m) => m.id === sel) ?? msgs[msgs.length - 1]
  return (
    <div className="space-y-4">
      <Section
        title="Message Builder: WHO + Context + Pain + Consequence + Mechanism + Desired Outcome + CTA"
        actions={
          <Button
            size="sm"
            onClick={async () => {
              const s = camp.whoSnapshot
              const r = await act.create('message', { campaignId: camp.id, whoHypothesisId: camp.whoHypothesisId, label: `Phiên bản ${msgs.length + 1}`, version: msgs.length + 1, who: s?.name ?? '', pain: s?.pain ?? '', cta: CTA_DEFAULT, link: LINK_DEFAULT }, { summary: 'Tạo phiên bản thông điệp' })
              setSel(r.id)
              toast.success('Đã tạo phiên bản thông điệp')
            }}
          >
            <Plus /> Phiên bản
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2">
          {msgs.map((m) => (
            <button key={m.id} type="button" onClick={() => setSel(m.id)} className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${cur?.id === m.id ? 'border-primary bg-primary/10' : 'hover:bg-muted'}`}>
              {m.label} <Badge variant={m.approval === 'da-duyet' ? 'default' : m.approval === 'ngung' ? 'destructive' : 'secondary'}>{MSG_APPROVAL[m.approval]}</Badge>
              {m.isDemo && <DemoBadge />}
            </button>
          ))}
        </div>
        {!msgs.length && (
          <p className="text-sm text-muted-foreground">
            Chưa có thông điệp. CTA mặc định: “{CTA_DEFAULT}” · {LINK_DEFAULT}
          </p>
        )}
      </Section>
      {cur && <MessageEditor key={cur.id} id={cur.id} />}
    </div>
  )
}

function MessageEditor({ id }: { id: string }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const { record: n, set, state, resolve } = useRecordEditor('message', id)
  if (!n) return null
  const tests: { id: string; date: string; channelId: string; contentId: string; result: string; leads: number | null }[] = n.tests ?? []
  const upd = (i: number, p: object) => set({ tests: tests.map((t, j) => (j === i ? { ...t, ...p } : t)) })
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {dialog}
      <Section title={n.label} actions={<SaveIndicator state={state} onResolve={resolve} />}>
        <div className="space-y-3">
          {n.isDemo && <div className="rounded-md border border-amber-400/60 bg-amber-100/60 px-3 py-1 text-xs font-semibold text-amber-900">{DEMO_LABEL}</div>}
          <Lbl label="Tên phiên bản">
            <Input value={n.label} onChange={(e) => set({ label: e.target.value })} />
          </Lbl>
          {MESSAGE_FIELDS.map(([k, l]) => (
            <Lbl key={k} label={l}>
              <TextArea rows={k === 'link' || k === 'who' ? 1 : 2} value={String(n[k] ?? '')} onChange={(v) => set({ [k]: v })} />
            </Lbl>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <Lbl label="Trạng thái duyệt">
              <SimpleSelect value={n.approval} onChange={(v) => set({ approval: v, approvedBy: v === 'da-duyet' ? db.settings.userName : n.approvedBy })} options={toOptions(MSG_APPROVAL)} />
            </Lbl>
            <Lbl label="Người duyệt">
              <Input value={n.approvedBy ?? ''} onChange={(e) => set({ approvedBy: e.target.value })} />
            </Lbl>
          </div>
          <Button size="xs" variant="destructive" onClick={async () => { if (await ask({ title: 'Xoá thông điệp?', danger: true, confirmText: 'Xoá' })) await act.softDelete('message', id, '') }}>
            <Trash2 /> Xoá
          </Button>
        </div>
      </Section>
      <Section title="Xem trước thông điệp">
        <div className="whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm">{messagePreview(n) || <span className="text-muted-foreground">(trống)</span>}</div>
        <div className="mt-4 flex items-center justify-between">
          <strong className="text-sm">Lịch sử thử nghiệm ({tests.length})</strong>
          <Button size="xs" variant="outline" onClick={() => set({ tests: [...tests, { id: uid('mt'), date: today(), channelId: '', contentId: '', result: '', leads: null }] })}>
            <Plus /> Lần thử
          </Button>
        </div>
        <div className="mt-2 space-y-2">
          {tests.map((o, i) => (
            <div key={o.id} className="flex flex-wrap items-center gap-2">
              <Input type="date" className="h-8 w-36" value={o.date} onChange={(e) => upd(i, { date: e.target.value })} />
              <SimpleSelect className="w-40" value={o.channelId} placeholder="Kênh…" onChange={(v) => upd(i, { channelId: v })} options={db.list('channel').map((c) => ({ value: c.id, label: c.name }))} />
              <NumInput className="w-24" integer min={0} placeholder="số lead" value={o.leads} onChange={(v) => upd(i, { leads: v })} />
              <Input className="h-8 min-w-40 flex-1" placeholder="Kết quả / nhận xét" value={o.result} onChange={(e) => upd(i, { result: e.target.value })} />
              <Button size="xs" variant="ghost" onClick={() => set({ tests: tests.filter((_, j) => j !== i) })}>
                <X />
              </Button>
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}

/** 4.4 10 chủ đề nội dung. */
export function ContentTab({ camp }: { camp: GrowthRecord }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const rows = db.list('content').filter((c) => c.linkedCampaignId === camp.id).sort((a, b) => a.order - b.order)
  const leads = db.list('lead').filter((l) => !l.duplicateOf)
  const [sel, setSel] = useState('')
  const filled = rows.filter((l) => String(l.topic).trim()).length
  const addRows = async () => {
    const target = Math.max(10, rows.length + 1)
    const ops = []
    for (let i = rows.length; i < target; i++) ops.push({ op: 'create' as const, kind: 'content' as const, data: { linkedCampaignId: camp.id, whoHypothesisId: camp.whoHypothesisId, order: i + 1, cta: CTA_DEFAULT, pain: camp.whoSnapshot?.pain ?? '' } })
    await act.batch(ops, 'Tạo dòng chủ đề nội dung')
    toast.success('Đã thêm dòng')
  }
  const detail = sel && db.get('content', sel) ? <ContentEditor key={sel} id={sel} onClose={() => setSel('')} /> : undefined
  return (
    <SplitView
      list={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => void addRows()}>
              {rows.length < 10 ? `Tạo đủ 10 dòng (còn ${10 - rows.length})` : '+ Chủ đề'}
            </Button>
            {filled < 10 && <Badge variant="outline" className="border-amber-400 text-amber-700">{filled}/10 có chủ đề</Badge>}
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Chủ đề</TableHead>
                  <TableHead>Dạng</TableHead>
                  <TableHead>Kênh</TableHead>
                  <TableHead>Ngày đăng</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Lead / phù hợp / tư vấn / ký</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((l) => {
                  const k = contentFunnel(l.id, leads)
                  return (
                    <TableRow key={l.id} data-state={l.id === sel ? 'selected' : undefined} className="cursor-pointer" onClick={() => setSel(l.id)}>
                      <TableCell>{l.order}</TableCell>
                      <TableCell>{l.topic || <span className="text-muted-foreground">(trống)</span>} {l.isDemo && <DemoBadge />}</TableCell>
                      <TableCell>{CONTENT_FORMAT[l.format]}</TableCell>
                      <TableCell>{l.channel}</TableCell>
                      <TableCell>{dateVi(l.publishDate)}</TableCell>
                      <TableCell>{CONTENT_STATUS[l.status] ?? l.status}</TableCell>
                      <TableCell>{`${k.gen} / ${k.qual} / ${k.cons} / ${k.sign}`}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">Số lead, lead phù hợp, tư vấn, hợp đồng của mỗi chủ đề được ĐẾM từ lead gắn “Nội dung tạo ra lead” — không nhập tay.</p>
        </div>
      }
      detail={detail}
    />
  )
}

function ContentEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const act = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const { record, set, state, resolve } = useRecordEditor('content', id)
  if (!record) return null
  return (
    <Section
      title={`Chủ đề #${record.order} · ${id}`}
      actions={
        <>
          <SaveIndicator state={state} onResolve={resolve} />
          <Button size="xs" variant="ghost" onClick={async () => { if (await ask({ title: 'Xoá chủ đề?', danger: true, confirmText: 'Xoá' })) { await act.softDelete('content', id, ''); onClose() } }}>
            <Trash2 /> Xoá
          </Button>
          <Button size="xs" variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      {dialog}
      <FieldForm kind="content" record={record} fields={CONTENT_FIELDS} onChange={set} />
    </Section>
  )
}

/** 4.5 Hai kênh + sổ chi phí. */
export function ChannelTab({ camp }: { camp: GrowthRecord }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const { record: r, set, state, resolve } = useRecordEditor('campaign', camp.id)
  const channels = db.list('channel').filter((u) => u.whoHypothesisId === camp.whoHypothesisId || (camp.channelIds ?? []).includes(u.id)).sort((a, b) => a.priority - b.priority)
  const leads = db.list('lead')
  const entries: { id: string; date: string; type: string; amount: number | null; channelId: string; note: string }[] = r?.costEntries ?? []
  const upd = (i: number, p: object) => set({ costEntries: entries.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  return (
    <div className="space-y-4">
      <Callout>Không mặc định Facebook hay Google là kênh hiệu quả nhất — chọn kênh dựa trên nguồn khách của nhóm Top (Bước 3 → So sánh).</Callout>
      {channels.length < 2 && (
        <Button size="sm" onClick={async () => { await act.create('channel', { name: `Kênh ${channels.length + 1}`, whoHypothesisId: camp.whoHypothesisId, priority: channels.length + 1 }, { summary: 'Thêm thẻ kênh' }); toast.success('Đã thêm thẻ kênh') }}>
          + Thẻ kênh ({channels.length}/2)
        </Button>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {channels.map((u) => (
          <ChannelCard key={u.id} id={u.id} leadCount={leads.filter((l) => l.channelId === u.id && !l.duplicateOf).length} cost={channelCost(entries, u.id)} />
        ))}
      </div>
      <Section
        title="Sổ chi phí Marketing & Sales (dùng cho CAC và KPI theo kỳ)"
        actions={
          <>
            <SaveIndicator state={state} onResolve={resolve} />
            <Button size="xs" variant="outline" onClick={() => r && set({ costEntries: [...entries, { id: uid('cost'), date: today(), type: 'marketing', amount: null, channelId: '', note: '' }] })}>
              <Plus /> Khoản chi
            </Button>
          </>
        }
      >
        {entries.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ngày</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead>Số tiền</TableHead>
                  <TableHead>Kênh</TableHead>
                  <TableHead>Ghi chú</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((u, i) => (
                  <TableRow key={u.id}>
                    <TableCell><Input type="date" className="h-8 w-36" value={u.date} onChange={(e) => upd(i, { date: e.target.value })} /></TableCell>
                    <TableCell><SimpleSelect className="w-32" value={u.type} onChange={(v) => upd(i, { type: v })} options={toOptions(COST_TYPES)} /></TableCell>
                    <TableCell><NumInput money min={0} className="w-32" value={u.amount} onChange={(v) => upd(i, { amount: v })} /></TableCell>
                    <TableCell><SimpleSelect className="w-36" value={u.channelId} placeholder="—" onChange={(v) => upd(i, { channelId: v })} options={[{ value: '', label: '—' }, ...channels.map((c) => ({ value: c.id, label: c.name }))]} /></TableCell>
                    <TableCell><Input className="h-8" value={u.note} onChange={(e) => upd(i, { note: e.target.value })} /></TableCell>
                    <TableCell><Button size="xs" variant="ghost" onClick={() => set({ costEntries: entries.filter((_, j) => j !== i) })}><X /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có khoản chi. Không có chi phí → CAC hiển thị “chưa đủ dữ liệu”.</p>
        )}
      </Section>
    </div>
  )
}

function ChannelCard({ id, leadCount, cost }: { id: string; leadCount: number; cost: number | null }) {
  const { record, set, state, resolve } = useRecordEditor('channel', id)
  if (!record) return null
  return (
    <Section title={`Kênh ưu tiên ${record.priority}: ${record.name}`} actions={<><SaveIndicator state={state} onResolve={resolve} /><Badge variant="outline">{leadCount} lead · chi phí thực tế {money(cost, '—')}</Badge></>}>
      <FieldForm kind="channel" record={record} fields={CHANNEL_FIELDS} onChange={set} className="[&>section>div]:sm:grid-cols-1" />
    </Section>
  )
}
