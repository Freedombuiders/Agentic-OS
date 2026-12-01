import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Section } from '../../ui/common'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { today } from '../../lib/format'
import { Pick } from '../surveys/bits'
import { createRun } from './actions'

/** Ô số: chỉ ghi khi rời ô (lazy) để không lưu theo từng phím. */
export function NumInput({ value, onCommit, min, max, placeholder, className, disabled }: { value: number | null; onCommit: (v: number | null) => void; min?: number; max?: number; placeholder?: string; className?: string; disabled?: boolean }) {
  const [t, setT] = useState(value === null ? '' : String(value))
  const [prev, setPrev] = useState(value)
  if (prev !== value) {
    setPrev(value)
    setT(value === null ? '' : String(value))
  }
  return (
    <Input
      type="number"
      className={className}
      min={min}
      max={max}
      placeholder={placeholder}
      disabled={disabled}
      value={t}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => {
        const n = t.trim() === '' ? null : Number(t.replace(',', '.'))
        if (n !== value && (n === null || Number.isFinite(n))) onCommit(n)
      }}
    />
  )
}

/** Chọn lượt + tạo lượt mới (ym). */
export function RunBar({ runId, setRunId }: { runId: string; setRunId: (id: string) => void }) {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const [name, setName] = useState(`Lượt ${today()}`)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  if (!db) return null
  const runs = [...db.list('rankingRun')].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  return (
    <Section title="Lượt xếp hạng">
      <div className="flex flex-wrap items-end gap-2">
        {runs.length > 0 && (
          <Pick className="w-64" value={runId} onChange={setRunId} options={runs.map((r) => ({ value: r.id, label: `${r.name} · ${r.status === 'da-chot' ? 'đã chốt' : 'nháp'} · ${r.criteriaVersionId}` }))} />
        )}
        <Input className="w-40" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên lượt" />
        <label className="text-xs">
          Từ <Input className="w-36" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="text-xs">
          Đến <Input className="w-36" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <Button
          size="sm"
          onClick={async () => {
            const r = await createRun(db, act, { name, periodFrom: from, periodTo: to, topPercent: 20 })
            if (r) setRunId(r.id)
            toast.success('Đã tạo lượt nháp và tính điểm tự động')
          }}
        >
          + Lượt mới
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Kỳ lọc theo NGÀY KÝ hợp đồng. Để trống = mọi thời điểm. Lượt dùng bộ tiêu chí mới nhất tại lúc tạo.</p>
    </Section>
  )
}
