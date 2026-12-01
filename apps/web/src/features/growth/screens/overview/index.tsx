// Tổng quan: số liệu chính + tiến độ các bước (tự suy từ dữ liệu, cho phép chuyển trạng thái thủ công kèm lý do).
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { buildOverrides, computeSteps, mrStats, STEP_TABS, STEP_TITLES, type StepInfo, type StepKey } from '../../domain/overview'
import { activeRun, contractMoney, dueCollected, isCounted, isLeadAB, kpiFunnel, STEP_STATE_LABELS, sumNull } from '../../domain/reports-calc'
import { growthHref } from '../../routes'
import { Section, Stat } from '../../ui/common'
import { money, NOT_ENOUGH, pct, today } from '../../lib/format'

const STATE_TONE: Record<string, string> = {
  'chua-bat-dau': 'bg-muted text-muted-foreground',
  'dang-thuc-hien': 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'can-bo-sung': 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'san-sang-danh-gia': 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  'da-xac-nhan': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
}

export function OverviewScreen() {
  const db = useGrowthDb()
  const actions = useGrowthActions()
  const navigate = useNavigate()
  const [manual, setManual] = useState<StepInfo | null>(null)
  const [state, setState] = useState('dang-thuc-hien')
  const [reason, setReason] = useState('')
  if (!db) return null

  const customers = db.list('customer')
  const contracts = db.list('contract').filter((c) => isCounted(c.contractStatus))
  const basis = db.settings.defaultRevenueBasis
  const surveyed = new Set(db.list('surveyResponse').filter((s) => s.status === 'da-nop').map((s) => s.customerId))
  const interviewed = new Set(db.list('interview').filter((s) => s.status === 'hoan-thanh').map((s) => s.customerId))
  const run = activeRun(db.list('rankingRun'), db.meta)
  const leads = db.list('lead').filter((l) => !l.duplicateOf)
  const asOf = today()
  const kpi = kpiFunnel({ from: '', to: '', campaignId: '', leads: db.list('lead'), consultations: db.list('consultation'), offers: db.list('offer'), contracts: db.list('contract'), campaigns: db.list('campaign'), revenueBasis: basis })
  const k = (key: string) => kpi.find((x) => x.key === key)!
  const mr = mrStats(db)
  const steps = computeSteps(db)
  const m = contracts.map((c) => contractMoney(c, basis))
  const dc = contracts.map((c) => dueCollected(c, asOf))
  const moneyStat = (vals: (number | null)[], n: number) => {
    if (!n) return { value: NOT_ENOUGH, hint: 'Chưa có hợp đồng', tone: 'warn' as const }
    const s = sumNull(vals)
    return s === null
      ? { value: NOT_ENOUGH, hint: `${vals.filter((v) => v === null).length}/${n} hợp đồng thiếu dữ liệu`, tone: 'warn' as const }
      : { value: money(s), hint: `${n} hợp đồng`, tone: undefined }
  }
  const signed = moneyStat(m.map((x) => x.signedNet), m.length)
  const due = moneyStat(dc.map((x) => x.due), dc.length)
  const coll = moneyStat(dc.map((x) => x.collected), dc.length)
  const spend = sumNull([k('marketingCost').value, k('salesCost').value])
  const cac = k('cac')
  const after = k('contribAfter').value
  const noContracts = !contracts.length

  const openManual = (s: StepInfo) => {
    setManual(s)
    setState(s.state === 'da-xac-nhan' ? 'dang-thuc-hien' : 'da-xac-nhan')
    setReason('')
  }
  const saveManual = async () => {
    if (!manual || !db.meta) return toast.error('Chưa có bản ghi trạng thái hệ thống (meta).')
    try {
      const { stepOverrides, warnings } = buildOverrides(db.meta, manual.step, state, reason, manual.todos, db.settings.userName, manual.auto)
      await actions.patch('meta', db.meta.id, { stepOverrides }, { summary: `Đặt thủ công ${STEP_TITLES[manual.step]} → ${state}${warnings.length ? ` (còn ${warnings.length} việc chưa xong)` : ''}` })
      toast.success('Đã ghi trạng thái thủ công kèm lý do')
      setManual(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không ghi được.')
    }
  }
  const clearManual = async (s: StepInfo) => {
    if (!db.meta) return
    const { stepOverrides } = buildOverrides(db.meta, s.step, null, '', [], '', s.auto)
    await actions.patch('meta', db.meta.id, { stepOverrides }, { summary: `Bỏ trạng thái thủ công ${STEP_TITLES[s.step]}` })
    toast.success('Đã bỏ trạng thái thủ công')
  }

  return (
    <div className="space-y-4">
      {!customers.length && !db.demo && (
        <Section title="Bắt đầu">
          <p className="text-sm">Chưa có dữ liệu thật. Hệ thống không tự điền số giả — mọi chỉ số sẽ hiện “{NOT_ENOUGH}” cho tới khi bạn nhập.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => navigate(growthHref('khach-hang'))}>+ Tạo hồ sơ khách đầu tiên</Button>
            <Button size="sm" variant="outline" onClick={() => navigate(growthHref('nhap-xuat'))}>Nhập từ Excel / CSV</Button>
            <Button size="sm" variant="ghost" onClick={() => navigate(growthHref('cai-dat', { sub: 'demo' }))}>Xem thử bằng bộ demo (CASE GIẢ LẬP)</Button>
          </div>
        </Section>
      )}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
        <Stat label="Market Research (Bước 0)" value={`${mr.count}/${mr.target}`} hint="hồ sơ chân dung đã nghiên cứu" />
        <Stat label="Market Research hạng A" value={mr.rankA} tone={mr.rankA ? 'good' : undefined} />
        <Stat label="Liên hệ quá hạn (Bước 0)" value={mr.overdue} tone={mr.overdue ? 'warn' : undefined} />
        <Stat label="Tổng số khách hàng" value={customers.length} />
        <Stat label="Khách đã khảo sát" value={surveyed.size} />
        <Stat label="Tỷ lệ hoàn thành khảo sát" value={customers.length ? pct(surveyed.size / customers.length) : NOT_ENOUGH} hint={customers.length ? `${surveyed.size}/${customers.length}` : ''} tone={customers.length ? undefined : 'warn'} />
        <Stat label="Khách đã phỏng vấn" value={interviewed.size} />
        <Stat label="Khách đủ dữ liệu xếp hạng" value={run ? run.eligibleCount : NOT_ENOUGH} hint={run ? run.name : 'Chưa có lượt xếp hạng đã chốt'} tone={run ? undefined : 'warn'} />
        <Stat label="Quy mô nhóm Top" value={run ? run.results.filter((r: { inTop: boolean }) => r.inTop).length : NOT_ENOUGH} hint={run ? `Top ${run.topPercent}% · TopCount ${run.topCount}` : ''} tone={run ? 'good' : 'warn'} />
        <Stat label="Đặc điểm đang nghiên cứu" value={db.list('feature').length} />
        <Stat label="Giả thuyết WHO 10X" value={db.list('who').length} />
        <Stat label="WHO đã kiểm chứng" value={db.list('who').filter((w) => w.status === 'da-kiem-chung').length} tone="good" />
        <Stat label="Chiến dịch" value={db.list('campaign').length} />
        <Stat label="Lead thực tế" value={leads.length} hint={db.list('lead').length - leads.length ? `đã loại ${db.list('lead').length - leads.length} trùng` : ''} />
        <Stat label="Lead A/B (đã công nhận)" value={leads.filter((l) => isLeadAB(l.score)).length} />
        <Stat label="Cuộc tư vấn đã diễn ra" value={db.list('consultation').filter((c) => c.status === 'da-dien-ra').length} />
        <Stat label="Hợp đồng tư vấn" value={contracts.length} />
        <Stat label="Tổng phí tư vấn đã ký" {...signed} />
        <Stat label={`Tiền đến hạn (tới ${asOf.split('-').reverse().join('/')})`} {...due} />
        <Stat label="Tiền thực thu" {...coll} />
        <Stat label="Chi phí Marketing + Sales" value={spend === null ? NOT_ENOUGH : money(spend)} hint="Từ sổ chi phí chiến dịch" tone={spend === null ? 'warn' : undefined} />
        <Stat label="CAC hợp đồng tư vấn" value={cac.value === null ? NOT_ENOUGH : money(cac.value)} hint={cac.denominator ? `÷ ${cac.denominator} hợp đồng từ phễu` : 'Cần ≥ 1 hợp đồng từ phễu'} tone={cac.value === null ? 'warn' : undefined} />
        <Stat label="Đóng góp kinh tế sau thu hút" value={after === null || noContracts ? NOT_ENOUGH : money(after)} hint="Đóng góp trước thu hút − chi phí Marketing/Sales" tone={after === null || noContracts ? 'warn' : after >= 0 ? 'good' : 'warn'} />
      </div>
      <p className="text-xs text-muted-foreground">Ngân sách đầu tư công nghệ – AI của doanh nghiệp không được tính vào bất kỳ chỉ số doanh thu nào ở trên. Công thức chi tiết: Báo cáo → KPI.</p>

      <div className="grid gap-3 lg:grid-cols-2">
        {steps.map((s) => (
          <Section
            key={s.step}
            title={s.title}
            actions={<Badge className={STATE_TONE[s.state]} variant="secondary">{STEP_STATE_LABELS[s.state]}{s.override ? ' (thủ công)' : ''}</Badge>}
          >
            <div className="space-y-2 text-sm">
              {s.override && (
                <p className="rounded-md border border-amber-300/60 bg-amber-50 px-2 py-1 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  Đặt thủ công: “{s.override.reason}”{s.override.warnings.length ? ` · còn ${s.override.warnings.length} việc chưa xong lúc chuyển` : ''}
                </p>
              )}
              {s.todos.length > 0 && (
                <div>
                  <p className="text-xs font-medium">Việc cần hoàn thiện</p>
                  <ul className="list-disc pl-5 text-xs">{s.todos.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              )}
              {s.done.length > 0 && <ul className="space-y-0.5 text-xs text-emerald-700 dark:text-emerald-400">{s.done.map((t) => <li key={t}>✔ {t}</li>)}</ul>}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="xs" onClick={() => navigate(growthHref(STEP_TABS[s.step as StepKey]))}>Mở bước</Button>
                <Button size="xs" variant="ghost" onClick={() => openManual(s)}>Chuyển trạng thái…</Button>
                {s.override && <Button size="xs" variant="ghost" onClick={() => void clearManual(s)}>Bỏ trạng thái thủ công</Button>}
              </div>
            </div>
          </Section>
        ))}
      </div>

      <Dialog open={!!manual} onOpenChange={(o) => !o && setManual(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chuyển trạng thái bước thủ công</DialogTitle>
            <DialogDescription>{manual?.title}</DialogDescription>
          </DialogHeader>
          {manual && manual.todos.length > 0 && (
            <div className="rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <strong>Bước này còn {manual.todos.length} việc chưa xong:</strong>
              <ul className="list-disc pl-5">{manual.todos.map((t) => <li key={t}>{t}</li>)}</ul>
              Chuyển thủ công sẽ ghi lại các cảnh báo này cùng lý do.
            </div>
          )}
          <div className="space-y-1">
            <p className="text-xs">Trạng thái mới</p>
            <Select value={state} onValueChange={setState}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(STEP_STATE_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <p className="text-xs">Lý do (bắt buộc)</p>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setManual(null)}>Huỷ</Button>
            <Button disabled={!reason.trim()} onClick={() => void saveManual()}>Ghi trạng thái</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
