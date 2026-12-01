// Phiếu hồ sơ Market Research: form đầy đủ chia section, tự lưu, chuyển đổi Lead/Khách hàng, chấm điểm.
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react'
import { GROWTH_REGISTRY, type GrowthRecord } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { SETTINGS_KEY, growthApi, useRecordEditor } from '../../growth-api'
import { GROWTH_ROUTES, growthHref } from '../../routes'
import { Callout, DEMO_LABEL, OpenInObsidian, SaveIndicator, useConfirm } from '../../ui/common'
import { FieldForm, FieldInput, FilesField } from '../../ui/field-form'
import { dateVi } from '../../lib/format'
import { isFilled } from '../../lib/fields'
import { MR_CONVERTED_LABEL, MR_ENTRY_LABEL, MR_FIELDS, MR_STATUS_LABEL } from '../../domain/market-research-data'
import { arr, convertToCustomerOps, convertToLeadOps, evaluate, isIntake, linkLeadToCustomerOp, markFitPatch, profileName, socialStale } from '../../domain/market-research'
import { Avatar, RankBadge } from './bits'
import { useMr } from './mr-hooks'
import { IntakeSection } from './intake-section'
import { Contacts, Contents, FitBlock, Houses, Milestones, Needs, Quotes, Scoring, Signals, Socials, StatusBlock, StoryLinks } from './profile-lists'

const fieldsOf = (section: string, skip: string[] = []) => MR_FIELDS.filter((f) => f.section === section && !skip.includes(f.key)).map((f) => ({ ...f, section: '' }))
const FIELD_SECTIONS = {
  id: fieldsOf('Định danh', ['portraits']),
  deploy: fieldsOf('Sẵn sàng triển khai'),
  scale: fieldsOf('Lĩnh vực và quy mô'),
  story: fieldsOf('Câu chuyện thành công', ['storySummary']),
  social: fieldsOf('Mạng xã hội'),
  inner: fieldsOf('Bên trong họ'),
  next: fieldsOf('Dự án sắp tới và tín hiệu mua'),
  reach: fieldsOf('Phù hợp để và tiếp cận', ['fitCustomer', 'fitCustomerNote', 'fitPartner', 'fitPartnerNote', 'fitAffiliate', 'fitAffiliateNote', 'status']),
}
const STORY_SUMMARY = MR_FIELDS.find((f) => f.key === 'storySummary')!

function Sec({ no, title, count, filled, defaultOpen = true, children }: { no: number; title: string; count?: ReactNode; filled?: [number, number]; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="rounded-lg border">
      <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
        <span className="text-sm font-semibold">{no}. {title}</span>
        {filled && <span className="ml-auto text-xs text-muted-foreground">{filled[0]}/{filled[1]}</span>}
        {count && <span className={filled ? 'text-xs text-muted-foreground' : 'ml-auto text-xs text-muted-foreground'}>{count}</span>}
      </button>
      {open && <div className="space-y-4 border-t p-3">{children}</div>}
    </section>
  )
}

const filledCount = (rec: GrowthRecord, fields: { key: string; type: string }[]) => fields.filter((f) => f.type === 'bool' || isFilled(rec[f.key])).length

export function ProfileDetail({ id, onClose }: { id: string; onClose?: () => void }) {
  const mr = useMr()
  const ed = useRecordEditor('researchProfile', id)
  const nav = useNavigate()
  const { ask, dialog } = useConfirm()
  const [basic, setBasic] = useState(false)
  const settings = useQuery({ queryKey: SETTINGS_KEY, queryFn: growthApi.settings })
  const rec = ed.record
  if (!mr || !rec || rec.deletedAt) return <Callout tone="warn">Hồ sơ không còn (có thể đã ở thùng rác).</Callout>
  const { db, actions, criteria } = mr
  const set = ed.set
  const dis = ed.readOnly
  const ev = evaluate(rec, criteria)
  const lead = rec.convertedLeadId ? db.get('lead', rec.convertedLeadId) : undefined
  const customer = rec.convertedCustomerId ? db.get('customer', rec.convertedCustomerId) : undefined
  const intake = isIntake(rec) || arr(rec.zoomSessions).length > 0
  const readiness = intake || MR_FIELDS.filter((f) => f.section === 'Sẵn sàng triển khai').some((f) => isFilled(rec[f.key]))
  const k = (intake ? 1 : 0) + (readiness ? 1 : 0)
  const vaultPath = settings.data ? `${settings.data.root.startsWith(settings.data.vaultRoot) ? settings.data.root.slice(settings.data.vaultRoot.length).replace(/^\//, '') : settings.data.root}/${GROWTH_REGISTRY.researchProfile.folder}/${rec.id}.md` : ''
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    await ed.flush()
    try {
      await fn()
      toast.success(ok)
    } catch {
      /* actions đã báo lỗi bằng toast */
    }
  }
  const fresh = () => db.get('researchProfile', id) ?? rec

  const toLead = () => run(() => actions.batch(convertToLeadOps(fresh(), criteria, { user: mr.user, leads: db.list('lead') }), `Chuyển hồ sơ ${id} thành Lead`), 'Đã tạo lead — điểm lúc chuyển được ghi lại cho tab Kiểm chứng')
  const toCustomer = async () => {
    if (!(await ask({ title: 'Chuyển thành Khách hàng?', description: 'Tạo hồ sơ khách (chưa có hợp đồng) với tên ẩn danh KH-…; điểm lúc chuyển được đóng băng.', confirmText: 'Chuyển' }))) return
    await ed.flush()
    const p = fresh()
    const ops = convertToCustomerOps(p, criteria, { user: mr.user, customers: db.list('customer') })
    const l = p.convertedLeadId ? db.get('lead', p.convertedLeadId) : undefined
    if (l) ops.splice(1, 0, linkLeadToCustomerOp(l))
    try {
      const res = await actions.batch(ops, `Tạo khách từ hồ sơ Bước 0 ${id}`)
      toast.success('Đã tạo hồ sơ khách hàng (chưa có hợp đồng)')
      const c = res.find((r) => r.kind === 'customer')
      if (c?.record) void nav(growthHref('khach-hang', { id: c.record.id }))
    } catch {
      /* toast */
    }
  }
  const fit = (as: 'doi-tac' | 'affiliater') => run(() => actions.patch('researchProfile', id, markFitPatch(fresh(), criteria, as), { summary: `Đánh dấu ${MR_CONVERTED_LABEL[as]}` }), `Đã đánh dấu ${MR_CONVERTED_LABEL[as]}`)
  const del = async () => {
    const reason = await ask<string>({ title: `Xoá hồ sơ ${id}?`, description: 'Hồ sơ vào Thùng rác (khôi phục ở Cài đặt). Lead / khách đã chuyển từ hồ sơ này giữ nguyên.', input: { label: 'Lý do xoá' }, confirmText: 'Chuyển vào thùng rác', danger: true })
    if (reason === null) return
    await run(() => actions.softDelete('researchProfile', id, String(reason)), 'Đã chuyển vào thùng rác')
    onClose?.()
  }
  const setStatus = async (s: string) => {
    if (s === rec.status) return
    if (s === 'loai') {
      const why = await ask<string>({ title: 'Loại người này khỏi danh sách theo dõi?', description: 'Hồ sơ vẫn giữ — chỉ đổi trạng thái. Lý do được ghi lại để tab Kiểm chứng so sánh.', input: { label: 'Lý do loại (bắt buộc)', required: true }, confirmText: 'Loại', danger: true })
      if (!why || !String(why).trim()) return
      set({ status: s, dropReason: String(why).trim() })
    } else set({ status: s })
  }
  const stale = socialStale(rec.socialCheckedAt, mr.day)
  const quoteN = arr(rec.quotes).length + arr(rec.contents).length
  const needN = (kind: string) => arr(rec.needs).filter((n) => n.kind === kind && String(n.text).trim()).length

  return (
    <div className="space-y-3">
      {rec.isDemo && <Callout tone="warn">{DEMO_LABEL}</Callout>}
      <div className="flex flex-wrap items-start gap-3 rounded-lg border p-3">
        <Avatar profile={rec} size={56} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{profileName(rec)}</h2>
          <p className="text-xs text-muted-foreground">{[rec.anonymousName && rec.displayName, rec.id, rec.foundDate && `thêm ${dateVi(rec.foundDate)}`].filter(Boolean).join(' · ')}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge variant="secondary">{MR_ENTRY_LABEL[rec.entrySource] ?? 'Tự nghiên cứu'}</Badge>
            <Badge variant="outline">{MR_STATUS_LABEL[rec.status] ?? rec.status}</Badge>
            {arr(rec.signals).length > 0 && <Badge className="bg-amber-500 text-white">{arr(rec.signals).length} tín hiệu mua</Badge>}
            {arr(rec.portraits).length + arr(rec.quickShots).length + arr(rec.storyShots).length > 0 && <Badge variant="outline">Ảnh từ mạng — chỉ dùng nội bộ</Badge>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Tổng điểm</p>
          <p className="text-xl font-semibold tabular-nums">{ev.total ?? '–'}<small className="text-xs text-muted-foreground">/80</small></p>
          <p className="text-[11px] text-muted-foreground">{ev.scored}/8 · {ev.evidenced} có bằng chứng</p>
        </div>
        <RankBadge rank={ev.rank} big />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {!lead && <Button size="xs" disabled={dis} onClick={() => void toLead()}>→ Chuyển thành Lead</Button>}
        {!customer && <Button size="xs" variant="outline" disabled={dis} onClick={() => void toCustomer()}>→ Chuyển thành Khách hàng</Button>}
        {rec.convertedAs !== 'doi-tac' && <Button size="xs" variant="outline" disabled={dis} onClick={() => void fit('doi-tac')}>→ Đối tác</Button>}
        {rec.convertedAs !== 'affiliater' && <Button size="xs" variant="outline" disabled={dis} onClick={() => void fit('affiliater')}>→ Affiliater</Button>}
        {vaultPath && <OpenInObsidian vaultPath={vaultPath} label="Mở tệp" />}
        <Button size="xs" variant="destructive" disabled={dis} onClick={() => void del()}><Trash2 /> Xoá…</Button>
        {onClose && <Button size="xs" variant="ghost" onClick={onClose}>Đóng</Button>}
        <span className="ml-auto flex items-center gap-3">
          <span className="flex items-center gap-1.5"><Switch id="mr-basic" checked={basic} onCheckedChange={setBasic} /><Label htmlFor="mr-basic" className="text-xs">Chỉ trường cơ bản</Label></span>
          <SaveIndicator state={ed.state} onResolve={(h) => void ed.resolve(h)} />
        </span>
      </div>

      {rec.convertedAs && (
        <Callout>
          Đã chuyển thành <b>{MR_CONVERTED_LABEL[rec.convertedAs]}</b> ngày {dateVi(rec.convertedAt)} — điểm lúc chuyển <b>{rec.scoreAtConversion == null ? 'chưa chấm đủ' : `${rec.scoreAtConversion}/80`}</b>
          {rec.rankAtConversion ? `, hạng ${rec.rankAtConversion}` : ''} (đóng băng cho tab Kiểm chứng).
          {lead && <> · Lead <a className="underline" href={GROWTH_ROUTES.crm}>{lead.id}</a></>}
          {customer && <> · Khách <a className="underline" href={growthHref('khach-hang', { id: customer.id })}>{customer.id}</a></>}
        </Callout>
      )}

      <Sec no={1} title="Định danh" filled={[filledCount(rec, FIELD_SECTIONS.id), FIELD_SECTIONS.id.length]}>
        <div>
          <p className="mb-1 text-xs font-medium">Ảnh chân dung (chỉ dùng nghiên cứu nội bộ)</p>
          <FilesField recordId={rec.id} value={arr<string>(rec.portraits)} onChange={(v) => set({ portraits: v })} accept="image/*" maxFiles={3} prefix="chan-dung" disabled={dis} />
        </div>
        <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.id} onChange={set} basic={basic} disabled={dis} />
      </Sec>
      {intake && <Sec no={2} title="Đơn đăng ký và Zoom" count={`${arr(rec.formSubmissions).length} đơn · ${arr(rec.zoomSessions).length} buổi Zoom`}><IntakeSection rec={rec} set={set} mr={mr} disabled={dis} flush={ed.flush} /></Sec>}
      {readiness && !basic && (
        <Sec no={intake ? 3 : 2} title="Sẵn sàng triển khai" defaultOpen={intake} filled={[filledCount(rec, FIELD_SECTIONS.deploy), FIELD_SECTIONS.deploy.length]}>
          <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.deploy} onChange={set} basic={basic} disabled={dis} />
        </Sec>
      )}
      <Sec no={2 + k} title="Lĩnh vực và quy mô" filled={[filledCount(rec, FIELD_SECTIONS.scale), FIELD_SECTIONS.scale.length]}>
        <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.scale} onChange={set} basic={basic} disabled={dis} />
      </Sec>
      <Sec no={3 + k} title="Câu chuyện thành công" filled={[filledCount(rec, FIELD_SECTIONS.story) + (isFilled(rec.storySummary) ? 1 : 0) + (arr(rec.milestones).length ? 1 : 0), FIELD_SECTIONS.story.length + 2]}>
        <FieldInput field={{ ...STORY_SUMMARY, section: '' }} record={rec} kind="researchProfile" onChange={(key, v) => set({ [key]: v })} disabled={dis} />
        <Milestones rec={rec} set={set} disabled={dis} />
        <StoryLinks rec={rec} set={set} disabled={dis} />
        {!basic && <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.story} onChange={set} disabled={dis} />}
      </Sec>
      {!basic && (
        <Sec no={4 + k} title="Mạng xã hội" count={`${arr(rec.socials).length} kênh`}>
          <Socials rec={rec} set={set} disabled={dis} />
          <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.social} onChange={set} disabled={dis} />
          {stale && <Callout tone="warn">Số liệu mạng xã hội kiểm lần cuối {dateVi(rec.socialCheckedAt)} — đã quá 6 tháng, nên xem lại.</Callout>}
        </Sec>
      )}
      {!basic && (
        <Sec no={5 + k} title="Hành trình tăng trưởng" count={`${arr(rec.houses).length} dự án`}>
          <Houses rec={rec} set={set} disabled={dis} />
        </Sec>
      )}
      <Sec no={6 + k} title="Bên trong họ" defaultOpen={!basic} filled={[filledCount(rec, FIELD_SECTIONS.inner) + (quoteN ? 1 : 0), FIELD_SECTIONS.inner.length + 1]}>
        <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.inner} onChange={set} basic={basic} disabled={dis} />
        {!basic && <><Quotes rec={rec} set={set} disabled={dis} /><Contents rec={rec} set={set} disabled={dis} /></>}
      </Sec>
      {!basic && (
        <Sec no={7 + k} title="Hồ sơ nhu cầu khách hàng (Việc · Đau · Sướng)" count={`${needN('job')} việc · ${needN('pain')} đau · ${needN('gain')} sướng`}>
          <Needs rec={rec} set={set} disabled={dis} />
        </Sec>
      )}
      <Sec no={8 + k} title="Dự án sắp tới và tín hiệu mua" filled={[filledCount(rec, FIELD_SECTIONS.next) + (arr(rec.signals).length ? 1 : 0), FIELD_SECTIONS.next.length + 1]}>
        <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.next} onChange={set} basic={basic} disabled={dis} />
        <Signals rec={rec} set={set} disabled={dis} />
      </Sec>
      <Sec no={9 + k} title="Chấm điểm 8 tiêu chí chọn WHO 10X New Rich" count={ev.total === null ? `${ev.scored}/8 tiêu chí` : `${ev.total}/80 · hạng ${ev.rank}`}>
        <Scoring rec={rec} set={set} criteria={criteria} disabled={dis} />
      </Sec>
      <Sec no={10 + k} title="Phù hợp để và tiếp cận">
        <FitBlock rec={rec} set={set} disabled={dis} />
        <StatusBlock rec={rec} onStatus={(s) => void setStatus(s)} disabled={dis} />
        <FieldForm kind="researchProfile" record={rec} fields={FIELD_SECTIONS.reach} onChange={set} disabled={dis} />
        <Contacts rec={rec} set={set} disabled={dis} />
      </Sec>
      {dialog}
    </div>
  )
}

