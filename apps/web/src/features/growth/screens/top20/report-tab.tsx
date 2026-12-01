// 6. Báo cáo Bước 3 (Ps): lượt chốt, danh sách xếp hạng, so sánh kinh tế, ngoại lệ, giới hạn dữ liệu.
import { Empty, Section } from '../../ui/common'
import { useGrowthDb } from '../../growth-api'
import { dateVi, money, num, pct } from '../../lib/format'
import { MISSING_DATA_RULES, REVENUE_BASIS, TIE_RULES } from '../../domain/ranking-data'
import { activeRun, customerEcon, splitTop, summarizeGroup } from '../../domain/ranking'
import type { Block } from '../../domain/surveys-report'
import { useCustomerName } from '../surveys/bits'
import { ReportView } from '../surveys/report-view'

export function ReportTab() {
  const db = useGrowthDb()
  const label = useCustomerName()
  if (!db) return null
  const run = activeRun(db.list('rankingRun'), db.meta?.activeRankingRunId)
  if (!run) return <Empty>Chưa có lượt xếp hạng đã chốt. Vào “4. Xếp hạng” → Chốt lượt.</Empty>
  const set = db.get('criteriaSet', run.criteriaSetId)
  const customers = db.list('customer')
  const contracts = db.list('contract')
  const econ = new Map(customers.map((c) => [c.id, customerEcon(c.id, contracts, set?.revenueBasis ?? 'recognized', { from: run.periodFrom || undefined, to: run.periodTo || undefined })]))
  const results = run.results as { customerId: string; rank: number | null; totalScore: number | null; inTop: boolean; tieAtBoundary: boolean; belowThreshold: boolean; excludedReason: string; usedWeightTotal: number }[]
  const { top, rest } = splitTop(results)
  const map = new Map(customers.map((c) => [c.id, c]))
  const T = summarizeGroup(top, map, econ)
  const R = summarizeGroup(rest, map, econ)
  const row = (n: string, a: { value: number | null; n: number; of: number }, b: typeof a, f: (v: number | null) => string) => [n, `${f(a.value)} (n=${a.n}/${a.of})`, `${f(b.value)} (n=${b.n}/${b.of})`]
  const keys = (a: typeof T.sources, b: typeof T.sources) => [...new Set([...a, ...b].map((x) => x.key))].map((k) => [k, String(a.find((x) => x.key === k)?.count ?? 0), String(b.find((x) => x.key === k)?.count ?? 0)])
  const b: Block[] = []
  b.push(
    { t: 'h2', text: '1. Kỳ phân tích & bộ tiêu chí' },
    {
      t: 'table',
      head: ['Mục', 'Giá trị'],
      rows: [
        ['Lượt', `${run.name} (${run.id}) · chốt ${dateVi(run.finalizedAt)}`],
        ['Kỳ (ngày ký hợp đồng)', `${run.periodFrom ? dateVi(run.periodFrom) : '…'} → ${run.periodTo ? dateVi(run.periodTo) : '…'}`],
        ['Số khách đủ điều kiện', String(run.eligibleCount)],
        ['Tỷ lệ chọn / TopCount', `Top ${run.topPercent}% · CEIL(${run.eligibleCount} × ${run.topPercent}%) = ${run.topCount}`],
        ['Số khách trong nhóm Top', String(results.filter((r) => r.inTop).length)],
        ['Bộ tiêu chí', `${set?.name ?? '?'} — phiên bản ${run.criteriaVersionId}`],
        ['Cơ sở đo doanh thu', REVENUE_BASIS[set?.revenueBasis] ?? ''],
        ['Xử lý thiếu dữ liệu', MISSING_DATA_RULES[set?.missingDataRule] ?? ''],
        ['Đồng điểm tại ranh giới', TIE_RULES[run.tieRule] ?? ''],
        ['Ngưỡng tuyệt đối', run.absoluteMinScore === null ? 'Không đặt' : `${run.absoluteMinScore} điểm`],
      ],
    },
    { t: 'table', head: ['Tiêu chí', 'Trọng số', 'Bắt buộc', 'Cách chấm'], rows: (set?.criteria ?? []).map((c: { label: string; weight: number; required: boolean; description: string }) => [c.label, `${c.weight}%`, c.required ? 'Có' : 'Không', c.description]) },
    { t: 'h2', text: '2. Danh sách xếp hạng' },
    {
      t: 'table',
      head: ['Hạng', 'Khách', 'Điểm', 'Top', 'Ghi chú', 'Đóng góp sau thu hút'],
      rows: results.map((r) => [
        r.rank === null ? '—' : String(r.rank),
        label(r.customerId),
        r.totalScore === null ? '—' : r.totalScore.toFixed(2),
        r.inTop ? '✔' : '',
        [r.tieAtBoundary ? 'đồng điểm ranh giới' : '', r.belowThreshold ? 'dưới ngưỡng' : '', r.excludedReason, r.usedWeightTotal < 100 && r.totalScore !== null ? `trọng số dùng ${r.usedWeightTotal}%` : ''].filter(Boolean).join('; '),
        money(econ.get(r.customerId)?.contributionAfterAcq ?? null),
      ]),
    },
    { t: 'h2', text: '3. Chỉ số kinh tế: Top so với nhóm còn lại' },
    {
      t: 'table',
      head: ['Chỉ số (trung bình)', `Top (${T.size})`, `Còn lại (${R.size})`],
      rows: [
        row('Phí tư vấn sau giảm trừ', T.fee, R.fee, (v) => money(v)),
        row('Đóng góp sau thu hút', T.contribution, R.contribution, (v) => money(v)),
        row('Tỷ lệ thu tiền', T.collectionRate, R.collectionRate, (v) => pct(v)),
        row('Chi phí phục vụ (trực tiếp + bổ sung)', T.serviceCost, R.serviceCost, (v) => money(v)),
        row('Độ hài lòng', T.satisfaction, R.satisfaction, (v) => num(v, 1)),
        row('Tỷ lệ có giới thiệu', T.referralRate, R.referralRate, (v) => pct(v)),
      ],
    },
    { t: 'note', text: 'n = số khách có dữ liệu / số khách trong nhóm. Đây là so sánh mô tả, không phải bằng chứng nhân quả.' },
    { t: 'h3', text: 'Nguồn khách' },
    { t: 'table', head: ['Nguồn', 'Top', 'Còn lại'], rows: keys(T.sources, R.sources) },
    { t: 'h3', text: 'Loại hình doanh nghiệp' },
    { t: 'table', head: ['Loại', 'Top', 'Còn lại'], rows: keys(T.projectTypes, R.projectTypes) },
    { t: 'h3', text: 'Vấn đề cần giải của nhóm Top' },
    { t: 'bullets', items: T.problems.length ? T.problems : ['(chưa có)'] },
  )
  const ex = results.filter((r) => r.excludedReason || r.tieAtBoundary || r.belowThreshold)
  b.push({ t: 'h2', text: '4. Trường hợp ngoại lệ' }, { t: 'bullets', items: ex.length ? ex.map((r) => `${label(r.customerId)}: ${[r.excludedReason, r.tieAtBoundary ? 'đồng điểm tại ranh giới' : '', r.belowThreshold ? 'dưới ngưỡng tuyệt đối' : ''].filter(Boolean).join('; ')}`) : ['(chưa có)'] })
  const lim: string[] = []
  const ms = [...econ.values()].filter((e) => e.contractIds.length && e.missing.length)
  if (ms.length) lim.push(`${ms.length} khách thiếu dữ liệu tài chính: ${ms.slice(0, 8).map((e) => `${e.customerId} (${[...new Set(e.missing.map((m) => m.label))].join(', ')})`).join('; ')}`)
  if (run.eligibleCount < 20) lim.push(`Mẫu chỉ có ${run.eligibleCount} khách — kết luận còn yếu.`)
  if (run.eligibleCount < db.settings.smallSampleThreshold) lim.push(`Mẫu dưới ngưỡng mẫu nhỏ (${db.settings.smallSampleThreshold}).`)
  lim.push("Điểm 'Đóng góp kinh tế' quy về 0–10 theo min–max trong nhóm: là thứ hạng tương đối, không phải giá trị tuyệt đối.")
  b.push({ t: 'h2', text: '5. Giới hạn dữ liệu' }, { t: 'bullets', items: lim })
  const iv = new Set(db.list('interview').filter((i) => i.status === 'hoan-thanh').map((i) => i.customerId))
  const nx = results.filter((r) => r.inTop && !iv.has(r.customerId)).map((r) => `${label(r.customerId)} — thuộc Top nhưng chưa phỏng vấn sâu`)
  b.push({ t: 'h2', text: '6. Khách cần nghiên cứu tiếp' }, { t: 'bullets', items: nx.length ? nx : ['(chưa có)'] })
  return (
    <Section>
      <ReportView title="Báo cáo Bước 3 — Xác định Top 20% khách hàng tốt nhất" subtitle={`${run.name} · ${results.filter((r) => r.inTop).length}/${run.eligibleCount} khách Top`} blocks={b} />
    </Section>
  )
}
