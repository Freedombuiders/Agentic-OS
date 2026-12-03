import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ACTION_LABEL, useActivity, type ActivityFilter } from './care-api'

const fmt = (at: string) => new Date(at.includes('T') ? at : at.replace(' ', 'T') + 'Z').toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })

export function ActivityTab() {
  const [filter, setFilter] = useState<ActivityFilter>('all')
  const q = useActivity(filter)
  const rows = q.data?.pages.flatMap((p) => p.activity) ?? []
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="w-48 shrink-0">
        <Select value={filter} onValueChange={(v) => setFilter(v as ActivityFilter)}>
          <SelectTrigger aria-label="Lọc theo hành động"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi hành động</SelectItem>
            {(['sent', 'draft', 'skip', 'handoff', 'error'] as const).map((k) => <SelectItem key={k} value={k}>{ACTION_LABEL[k]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
        {q.isLoading ? <p className="text-sm text-muted-foreground">Đang tải…</p> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có hoạt động nào.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Thời điểm</TableHead><TableHead>Nick</TableHead><TableHead>Hội thoại</TableHead><TableHead>Bot</TableHead>
                <TableHead>Nguồn chọn bot</TableHead><TableHead>Hành động</TableHead><TableHead>Lý do</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="whitespace-nowrap">{fmt(a.at)}</TableCell>
                  <TableCell>{a.account ?? '—'}</TableCell>
                  <TableCell>{a.thread ?? '—'}</TableCell>
                  <TableCell>{a.botName ?? '—'}</TableCell>
                  <TableCell>{a.botSource ?? '—'}</TableCell>
                  <TableCell><Badge variant={a.action === 'error' ? 'destructive' : 'outline'}>{ACTION_LABEL[a.action]}</Badge></TableCell>
                  <TableCell className="max-w-xs whitespace-normal">{a.reason || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {q.hasNextPage ? (
          <Button variant="outline" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage}>{q.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm'}</Button>
        ) : null}
      </div>
    </div>
  )
}
