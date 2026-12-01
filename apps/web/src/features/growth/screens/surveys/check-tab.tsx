// 5. Kiểm tra đầu ra Bước 2 + báo cáo Bước 2.
import { Callout, Section } from '../../ui/common'
import { useGrowthDb } from '../../growth-api'
import { step2Check } from '../../domain/surveys'
import { step2Report } from '../../domain/surveys-report'
import { useCustomerName } from './bits'
import { ReportView } from './report-view'

export function CheckTab() {
  const db = useGrowthDb()
  const label = useCustomerName()
  if (!db) return null
  const customers = db.list('customer')
  const responses = db.list('surveyResponse')
  const interviews = db.list('interview')
  const evidence = db.list('evidence')
  const chk = step2Check(customers, responses, interviews, evidence)
  const rep = step2Report({ customers, responses, interviews, evidence, template: db.list('surveyTemplate')[0], label })
  return (
    <div className="space-y-3">
      <Section title="Kiểm tra đầu ra Bước 2">
        {chk.todos.length ? (
          <ul className="space-y-1 text-sm">
            {chk.todos.map((t) => (
              <li key={t}>⚠ {t}</li>
            ))}
          </ul>
        ) : (
          <Callout tone="ok">✔ Bước 2 đã đủ điều kiện đánh giá. Xác nhận ở Tổng quan → Chuyển trạng thái.</Callout>
        )}
        {chk.done.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
            {chk.done.map((t) => (
              <li key={t}>✔ {t}</li>
            ))}
          </ul>
        )}
      </Section>
      <Section>
        <ReportView {...rep} />
      </Section>
    </div>
  )
}
