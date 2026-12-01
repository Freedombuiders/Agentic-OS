// 2. Bộ tiêu chí: trọng số, bắt buộc, xử lý thiếu dữ liệu, cơ sở doanh thu, khoá phiên bản + lịch sử.
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Callout, Empty, Section } from '../../ui/common'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { MISSING_DATA_RULES, REVENUE_BASIS } from '../../domain/ranking-data'
import { validateCriteria, type Criterion } from '../../domain/ranking'
import { LabeledField, Pick, Tone } from '../surveys/bits'
import { ensureCriteria, latestSets, saveCriteria } from './actions'
import { NumInput } from './bits'

export function CriteriaTab() {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const cur = db ? latestSets(db)[0] : undefined
  const [crit, setCrit] = useState<Criterion[] | null>(null)
  const [rule, setRule] = useState<string | null>(null)
  const [basis, setBasis] = useState<string | null>(null)
  const [prevId, setPrevId] = useState(cur?.id)
  if (prevId !== cur?.id) {
    setPrevId(cur?.id)
    setCrit(null)
    setRule(null)
    setBasis(null)
  }
  if (!db) return null
  if (!cur)
    return (
      <Section title="Bộ tiêu chí">
        <Empty action={<Button size="sm" onClick={() => void ensureCriteria(db, act).then(() => toast.success('Đã tạo bộ tiêu chí mặc định'))}>Tạo bộ mặc định (6 tiêu chí Tony Hoang)</Button>}>Chưa có bộ tiêu chí.</Empty>
      </Section>
    )
  const list: Criterion[] = crit ?? cur.criteria
  const errs = validateCriteria(list)
  const total = list.reduce((a, c) => a + (Number.isFinite(c.weight) ? c.weight : 0), 0)
  const upd = (i: number, p: Partial<Criterion>) => setCrit(list.map((c, j) => (j === i ? { ...c, ...p } : c)))
  const dirty = crit !== null || rule !== null || basis !== null
  const history = [...db.list('criteriaSet')].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  return (
    <div className="space-y-3">
      <Section
        title={`${cur.name} — phiên bản ${cur.versionId}`}
        actions={
          <>
            {cur.locked && <Tone tone="blue">Đã dùng trong lượt chốt — lưu sẽ tạo phiên bản mới</Tone>}
            <Tone tone={errs.length ? 'amber' : 'green'}>Tổng {Math.round(total * 100) / 100}%</Tone>
          </>
        }
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tiêu chí</TableHead>
                <TableHead>Trọng số %</TableHead>
                <TableHead>Bắt buộc</TableHead>
                <TableHead>Cách chấm</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c, i) => (
                <TableRow key={c.key}>
                  <TableCell>
                    <Input value={c.label} onChange={(e) => upd(i, { label: e.target.value })} />
                  </TableCell>
                  <TableCell className="w-28">
                    <NumInput value={c.weight} min={0} max={100} onCommit={(v) => upd(i, { weight: v ?? 0 })} />
                  </TableCell>
                  <TableCell>
                    <Checkbox checked={c.required} onCheckedChange={(v) => upd(i, { required: !!v })} />
                  </TableCell>
                  <TableCell className="min-w-64 text-xs">
                    {c.autoRule === 'manual' ? 'Chấm tay 0–10' : 'Tự động + chấm tay ghi đè'}
                    <Textarea rows={2} value={c.description} onChange={(e) => upd(i, { description: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    {c.autoRule === 'manual' && list.length > 1 && (
                      <Button size="xs" variant="ghost" onClick={() => setCrit(list.filter((_, j) => j !== i))}>
                        ✕
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Button size="xs" variant="outline" className="mt-2" onClick={() => setCrit([...list, { key: `tc-${Date.now().toString(36)}`, label: 'Tiêu chí mới', weight: 0, required: false, autoRule: 'manual', description: 'Chấm tay 0–10' }])}>
          + Tiêu chí chấm tay
        </Button>
        {errs.length > 0 && (
          <Callout tone="danger" className="mt-2">
            {errs.map((e) => (
              <div key={e}>{e}</div>
            ))}
          </Callout>
        )}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <LabeledField label="Xử lý thiếu dữ liệu">
            <Pick value={rule ?? cur.missingDataRule} onChange={setRule} options={Object.entries(MISSING_DATA_RULES).map(([value, label]) => ({ value, label }))} />
          </LabeledField>
          <LabeledField label="Cơ sở đo doanh thu cho đóng góp">
            <Pick value={basis ?? cur.revenueBasis} onChange={setBasis} options={Object.entries(REVENUE_BASIS).map(([value, label]) => ({ value, label }))} />
          </LabeledField>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            disabled={!dirty || errs.length > 0}
            onClick={async () => {
              await saveCriteria(act, cur, { criteria: list, missingDataRule: rule ?? cur.missingDataRule, revenueBasis: basis ?? cur.revenueBasis })
              toast.success(cur.locked ? 'Đã tạo phiên bản tiêu chí mới — lượt cũ giữ nguyên' : 'Đã lưu bộ tiêu chí')
            }}
          >
            {cur.locked ? 'Lưu thành phiên bản mới' : 'Lưu'}
          </Button>
          {dirty && (
            <Button variant="ghost" onClick={() => (setCrit(null), setRule(null), setBasis(null))}>
              Bỏ thay đổi
            </Button>
          )}
        </div>
      </Section>
      <Section title="Lịch sử phiên bản">
        <ul className="space-y-1 text-sm">
          {history.map((h) => (
            <li key={h.id}>
              <code className="text-xs">{h.id}</code> {h.name} {h.versionId} · {(h.criteria as Criterion[]).map((k) => `${k.label} ${k.weight}%`).join(', ')}
              {h.supersedes ? ` · thay ${h.supersedes}` : ''}
              {h.locked ? ' · đã khoá' : ''}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
