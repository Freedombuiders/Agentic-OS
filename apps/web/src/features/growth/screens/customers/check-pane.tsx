import { Callout, Empty, Stat } from '../../ui/common'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useGrowthDb } from '../../growth-api'
import { SIGNED_STATUSES, contractFinance, customerDuplicates, customerName, customerWarnings } from '../../domain/customers'

export function CheckPane({ onOpen }: { onOpen: (id: string) => void }) {
  const db = useGrowthDb()
  if (!db) return null
  const customers = db.list('customer')
  const contracts = db.list('contract')
  const basis = db.settings.defaultRevenueBasis
  const rows = customers
    .map((c) => {
      const issues = [...customerWarnings(c)]
      const dups = customerDuplicates(c, customers)
      if (dups.length) issues.push(`Có thể trùng ${dups.map((d) => d.id).join(', ')}.`)
      if (!String(c.anonymousName ?? '').trim()) issues.push('Chưa có tên ẩn danh — báo cáo và AI sẽ thấy họ tên thật.')
      const cs = contracts.filter((k) => k.customerId === c.id)
      if (!cs.length) issues.push('Chưa có hợp đồng tư vấn.')
      for (const k of cs) {
        const m = contractFinance(k, basis).missing
        if (m.length) issues.push(`${k.id} thiếu: ${[...new Set(m.map((x) => x.label))].join(', ')}.`)
      }
      return { c, issues }
    })
    .filter((r) => r.issues.length)
  const signed = customers.filter((c) => contracts.some((k) => k.customerId === c.id && SIGNED_STATUSES.includes(k.contractStatus))).length
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Khách hàng" value={customers.length} />
        <Stat label="Hồ sơ cần bổ sung" value={rows.length} tone={rows.length ? 'warn' : 'good'} />
        <Stat label="Đã ký hợp đồng" value={signed} />
      </div>
      {rows.length === 0 ? (
        <Callout tone="ok">✔ Mọi hồ sơ khách đều đủ dữ liệu cơ bản</Callout>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-36">Mã</TableHead>
              <TableHead>Khách</TableHead>
              <TableHead>Cần bổ sung</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ c, issues }) => (
              <TableRow key={c.id} className="cursor-pointer" onClick={() => onOpen(c.id)}>
                <TableCell>
                  <code className="text-xs">{c.id}</code>
                </TableCell>
                <TableCell className="font-medium">{customerName(c)}</TableCell>
                <TableCell>
                  <ul className="space-y-0.5 text-xs">
                    {issues.map((i) => (
                      <li key={i}>⚠ {i}</li>
                    ))}
                  </ul>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {customers.length === 0 && <Empty>Chưa có khách hàng.</Empty>}
    </div>
  )
}
