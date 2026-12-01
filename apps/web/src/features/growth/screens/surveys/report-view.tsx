// Vẽ các khối báo cáo (tiêu đề, đoạn, bảng, gạch đầu dòng) — dùng cho Bước 2 và Bước 3.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Block } from '../../domain/surveys-report'

export function ReportView({ title, subtitle, blocks }: { title: string; subtitle?: string; blocks: Block[] }) {
  return (
    <div className="space-y-2 text-sm">
      <h2 className="text-base font-semibold">{title}</h2>
      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      {blocks.map((b, i) => {
        if (b.t === 'h2') return <h3 key={i} className="pt-2 font-semibold">{b.text}</h3>
        if (b.t === 'h3') return <h4 key={i} className="pt-1 text-xs font-semibold uppercase text-muted-foreground">{b.text}</h4>
        if (b.t === 'p') return <p key={i}>{b.text}</p>
        if (b.t === 'note') return <p key={i} className="text-xs text-muted-foreground">{b.text}</p>
        if (b.t === 'bullets')
          return (
            <ul key={i} className="list-disc space-y-0.5 pl-5">
              {b.items.map((x, j) => <li key={j}>{x}</li>)}
            </ul>
          )
        if (b.t !== 'table') return null
        return (
          <div key={i} className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>{b.head.map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {b.rows.map((r, j) => (
                  <TableRow key={j}>{r.map((c, k) => <TableCell key={k} className="whitespace-normal">{c}</TableCell>)}</TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      })}
    </div>
  )
}
