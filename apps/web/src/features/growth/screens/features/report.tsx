import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { growthApi, useGrowthDb, type GrowthDb } from '../../growth-api'
import { today } from '../../lib/format'
import { Section } from '../../ui/common'
import { FEATURE_CATEGORIES, WHO_FIELDS, WHO_STATUS, assessmentOf, diffText, featureStats, pctText } from '../../domain/features'
import { customerName } from './library'
import { useRun } from './use-run'

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')
const table = (head: string[], rows: string[][]) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(esc).join(' | ')} |`), ''].join('\n')

export function buildFeatureReport(db: GrowthDb, run: ReturnType<typeof useRun>['run'], split: { top: string[]; rest: string[] }): string {
  const th = db.settings.smallSampleThreshold
  const features = db.list('feature')
  const chosen = run ? features.filter((f) => assessmentOf(f, run.id).selected) : []
  const out: string[] = ['# Báo cáo Bước 4 — 3–5 đặc điểm chung & giả thuyết WHO 10X', '', `_${chosen.length} đặc điểm · ${db.list('who').length} giả thuyết_ · 10X Tony Business Growth OS`, '']
  if (!run) out.push('> [!warning] Chưa có lượt xếp hạng đã chốt — tỷ lệ Top/Còn lại chưa tính được.', '')
  out.push(`## 1. ${chosen.length} đặc điểm chung đã chọn`, '')
  const st = chosen.map((f) => ({ f, s: featureStats(f, split.top, split.rest, th) }))
  out.push(
    table(
      ['Đặc điểm', 'Nhóm', 'Top có / có dữ liệu', 'Còn lại có / có dữ liệu', 'Chênh lệch', 'Lift', 'Cảnh báo'],
      st.map(({ f, s }) => [f.name, FEATURE_CATEGORIES[f.category] ?? '', `${s.topHas}/${s.topKnown} = ${pctText(s.topRate)}`, `${s.restHas}/${s.restKnown} = ${pctText(s.restRate)}`, diffText(s.difference), s.lift === null ? '—' : s.lift.toFixed(2), s.warnings.join(' ')]),
    ),
    '> [!note] Phân tích khám phá mối liên hệ — KHÔNG phải bằng chứng quan hệ nhân quả.',
    '',
    '## 2. Bằng chứng',
    '',
  )
  for (const f of chosen) {
    out.push(`- ${f.name}: quy tắc nhận diện — ${f.identificationRule || '(chưa ghi)'}; nguồn — ${f.evidenceSource || '(chưa ghi)'}`)
    for (const id of (f.observations ?? []).flatMap((o: { evidenceIds: string[] }) => o.evidenceIds).slice(0, 3)) {
      const m = db.get('evidence', id)
      out.push(m ? `    - “${m.content}” — ${customerName(db, m.customerId)}` : `    - ${id} (không còn)`)
    }
  }
  out.push('', '## 3. Giới hạn dữ liệu', '', ...st.flatMap(({ f, s }) => s.warnings.map((w) => `- ${f.name}: ${w}`)), `- Ngưỡng mẫu nhỏ đang đặt: ${th} khách có dữ liệu mỗi nhóm.`, '', '## 4. Giả thuyết WHO 10X', '')
  const whos = db.list('who')
  for (const w of whos) {
    out.push(`### ${w.code}: ${w.name} — ${WHO_STATUS[w.status]}${w.priority === 'uu-tien' ? ' · ƯU TIÊN' : w.priority === 'du-phong' ? ' · DỰ PHÒNG' : ''}`, '', table(['Trường', 'Nội dung'], WHO_FIELDS.map((d) => [d.label, String(w[d.key] ?? '') || '—'])))
  }
  const pri = whos.find((w) => w.priority === 'uu-tien')
  const bak = whos.filter((w) => w.priority === 'du-phong')
  out.push('## 5. WHO ưu tiên và dự phòng', '', `- Ưu tiên: ${pri ? `${pri.code} — ${pri.name}` : '(chưa chọn)'}`, `- Dự phòng: ${bak.length ? bak.map((w) => `${w.code} — ${w.name}`).join('; ') : '(chưa chọn)'}`, '', '## 6. Những điều cần kiểm chứng ở Bước 5', '')
  for (const w of whos) {
    if (w.unverifiedAssumptions) out.push(`- ${w.code} — giả định chưa xác minh: ${w.unverifiedAssumptions}`)
    if (w.validationCriteria) out.push(`- ${w.code} — tiêu chí kiểm chứng: ${w.validationCriteria}`)
  }
  return out.join('\n') + '\n'
}

export function ReportTab() {
  const db = useGrowthDb()!
  const { run, split } = useRun()
  const [busy, setBusy] = useState(false)
  const md = buildFeatureReport(db, run, split)
  return (
    <Section
      title="Báo cáo Bước 4"
      actions={
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              const p = await growthApi.writeOutput(`Reports/Bao-cao-Buoc-4-${today()}.md`, md)
              toast.success(`Đã xuất Markdown: ${p}`)
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Không xuất được.')
            } finally {
              setBusy(false)
            }
          }}
        >
          Xuất Markdown
        </Button>
      }
    >
      <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-xs">{md}</pre>
    </Section>
  )
}
