// B4 · Đặc điểm chung (step3 của plugin): thư viện, ma trận, so sánh Top 20%, chọn 3–5, WHO 10X, kiểm chứng, báo cáo.
import { useGrowthDb } from '../../growth-api'
import { Callout } from '../../ui/common'
import { CompareTab, MatrixTab, SelectTab } from './analysis'
import { LibraryTab } from './library'
import { SubTabs, useSubTab } from './parts'
import { ReportTab } from './report'
import { useRun } from './use-run'
import { ValidateTab, WhoTab } from './who'

const ITEMS = [
  { value: 'library', label: '1. Thư viện đặc điểm' },
  { value: 'matrix', label: '2. Ma trận khách hàng' },
  { value: 'compare', label: '3. So sánh Top 20%' },
  { value: 'select', label: '4. Chọn 3–5 đặc điểm' },
  { value: 'who', label: '5. Ba giả thuyết WHO 10X' },
  { value: 'validate', label: '6. Ưu tiên & kiểm chứng' },
  { value: 'report', label: '7. Báo cáo' },
]

export function FeaturesScreen() {
  const db = useGrowthDb()
  const { run } = useRun()
  const [sub, setSub] = useSubTab('library', ITEMS.map((i) => i.value))
  if (!db) return null
  return (
    <div className="space-y-4">
      <SubTabs value={sub} onChange={setSub} items={ITEMS} />
      {!run && sub !== 'library' && sub !== 'who' && <Callout tone="warn">Chưa có lượt xếp hạng đã chốt ở Bước 3 — chưa xác định được nhóm Top/Còn lại.</Callout>}
      {sub === 'library' && <LibraryTab />}
      {sub === 'matrix' && <MatrixTab />}
      {sub === 'compare' && <CompareTab />}
      {sub === 'select' && (run ? <SelectTab /> : null)}
      {sub === 'who' && <WhoTab />}
      {sub === 'validate' && <ValidateTab />}
      {sub === 'report' && <ReportTab />}
    </div>
  )
}
