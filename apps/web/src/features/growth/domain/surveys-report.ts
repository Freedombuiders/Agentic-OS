// Báo cáo Bước 2 — Khảo sát khách hàng hiện tại (port _s của plugin), trả về các khối để vẽ trên màn.
import type { GrowthRecord } from '@aios/shared'
import { num } from '../lib/format'
import { EVIDENCE_AUTHORS, EVIDENCE_CATEGORIES } from './surveys-data'
import { allQuestions, groupEvidence, tagCounts } from './surveys'

type Rec = GrowthRecord
export type Block =
  | { t: 'h2' | 'h3' | 'p' | 'note'; text: string }
  | { t: 'bullets'; items: string[] }
  | { t: 'table'; head: string[]; rows: string[][] }

const ul = (items: string[]): Block => ({ t: 'bullets', items: items.length ? items : ['(chưa có)'] })

export function step2Report(d: { customers: Rec[]; responses: Rec[]; interviews: Rec[]; evidence: Rec[]; template?: Rec; label: (id: string) => string }): { title: string; subtitle: string; blocks: Block[] } {
  const { customers, interviews, evidence, template, label } = d
  const resp = d.responses.filter((r) => r.status === 'da-nop')
  const b: Block[] = []
  const doneIv = new Set(interviews.filter((i) => i.status === 'hoan-thanh').map((i) => i.customerId))
  b.push(
    { t: 'h2', text: '1. Tổng mẫu' },
    {
      t: 'table',
      head: ['Chỉ số', 'Giá trị'],
      rows: [
        ['Tổng số khách trong mẫu', String(customers.length)],
        ['Đã phản hồi khảo sát (phiếu đã nộp)', `${new Set(resp.map((r) => r.customerId)).size}/${customers.length}`],
        ['Đã phỏng vấn sâu (hoàn thành)', `${doneIv.size}/${customers.length}`],
        ['Bằng chứng đã ghi', `${evidence.length} (${evidence.filter((e) => e.author === 'khach-noi-nguyen-van').length} câu nguyên văn)`],
      ],
    },
    { t: 'h2', text: '2. Phát hiện theo nhóm phân loại' },
    { t: 'table', head: ['Nhóm', 'Số khách', 'Số bằng chứng', 'Nguyên văn'], rows: groupEvidence(evidence).map((g) => [EVIDENCE_CATEGORIES[g.category] ?? g.category, String(g.customers), String(g.total), String(g.verbatim)]) },
    { t: 'h2', text: '3. Nỗi đau phổ biến' },
    ul([
      ...tagCounts(interviews, 'painTags').map((g) => `${g.tag} — ${g.customers} khách`),
      ...evidence.filter((e) => e.category === 'pain').slice(0, 8).map((e) => `“${e.content}” — ${label(e.customerId)} · ${EVIDENCE_AUTHORS[e.author]}`),
    ]),
    { t: 'h2', text: '4. Sự kiện kích hoạt' },
    ul(tagCounts(interviews, 'triggerTags').map((g) => `${g.tag} — ${g.customers} khách`)),
  )
  const count = (qid: string) => {
    const m = new Map<string, number>()
    for (const r of resp) {
      const v = r.answers?.[qid]
      for (const x of Array.isArray(v) ? v : v != null && v !== '' ? [String(v)] : []) m.set(x, (m.get(x) ?? 0) + 1)
    }
    return [...m.entries()].sort((a, c) => c[1] - a[1])
  }
  const e2 = resp.map((r) => r.answers?.E2).filter((x): x is number => typeof x === 'number')
  b.push(
    { t: 'h2', text: '5. Hành trình mua' },
    { t: 'h3', text: 'Biết Tony Hoang từ đâu (E1)' },
    { t: 'table', head: ['Nguồn', 'Số phiếu'], rows: count('E1').map(([k, n]) => [k, String(n)]) },
    { t: 'p', text: `Số đơn vị đã so sánh (E2): trung bình ${e2.length ? num(e2.reduce((a, c) => a + c, 0) / e2.length, 1) : 'Chưa đủ dữ liệu'} trên ${e2.length} phiếu có trả lời.` },
    { t: 'h3', text: 'Tiêu chí đánh giá (E3) và người quyết định (E4)' },
    ul(resp.flatMap((r) => [r.answers?.E3, r.answers?.E4].filter(Boolean).map((x) => `${x} — ${label(r.customerId)}`)).slice(0, 15)),
    { t: 'h2', text: '6. Những giải pháp từng thử (D1)' },
    { t: 'table', head: ['Giải pháp', 'Số phiếu'], rows: count('D1').map(([k, n]) => [k, String(n)]) },
    { t: 'h2', text: '7. Yếu tố thúc đẩy ký hợp đồng (E5 + giá trị cảm nhận)' },
    ul([...resp.map((r) => r.answers?.E5).filter(Boolean).map(String), ...evidence.filter((e) => e.category === 'perceived-value').map((e) => `“${e.content}” — ${label(e.customerId)}`)]),
  )
  const verb = evidence.filter((e) => e.author === 'khach-noi-nguyen-van').sort((a, c) => (a.verification === 'da-xac-minh' ? -1 : 1) - (c.verification === 'da-xac-minh' ? -1 : 1))
  b.push(
    { t: 'h2', text: '8. Những câu nói có giá trị (nguyên văn)' },
    { t: 'note', text: "Chỉ gồm bằng chứng đánh dấu 'Khách nói nguyên văn'. Nhận định của nhân viên/AI không được đưa vào mục này." },
    ul(verb.slice(0, 20).map((e) => `“${e.content}” — ${label(e.customerId)} · ${e.sourceField} · ${e.verification === 'da-xac-minh' ? 'đã xác minh' : 'chưa xác minh'}`)),
  )
  const need = resp.filter((r) => !doneIv.has(r.customerId)).sort((a, c) => Number(c.answers?.F5 ?? 0) - Number(a.answers?.F5 ?? 0))
  b.push({ t: 'h2', text: '9. Khách cần phỏng vấn sâu' }, ul(need.slice(0, 10).map((r) => `${label(r.customerId)} — khả năng giới thiệu ${r.answers?.F5 ?? 'chưa có'}/10`)))
  const miss: string[] = []
  const noSurvey = customers.filter((c) => !resp.some((r) => r.customerId === c.id))
  if (noSurvey.length) miss.push(`${noSurvey.length} khách chưa có phiếu khảo sát: ${noSurvey.slice(0, 10).map((c) => c.id).join(', ')}${noSurvey.length > 10 ? '…' : ''}`)
  if (template) {
    for (const q of allQuestions(template.sections).filter((x) => ['A4', 'A7', 'C1', 'E1', 'E5', 'F5'].includes(x.id))) {
      const n = resp.filter((r) => r.answers?.[q.id] === undefined || r.answers?.[q.id] === '' || r.answers?.[q.id] === null).length
      if (n) miss.push(`${n} phiếu chưa trả lời ${q.id} — ${q.text}`)
    }
  }
  const unv = evidence.filter((e) => e.verification !== 'da-xac-minh').length
  if (unv) miss.push(`${unv} bằng chứng chưa xác minh.`)
  b.push({ t: 'h2', text: '10. Dữ liệu còn thiếu' }, ul(miss))
  return { title: 'Báo cáo Bước 2 — Khảo sát khách hàng hiện tại', subtitle: `${customers.length} khách · ${resp.length} phiếu · ${interviews.length} buổi phỏng vấn`, blocks: b }
}
