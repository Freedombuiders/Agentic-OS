// Tab Báo cáo: chọn báo cáo, xem trên màn, xuất Markdown vào Reports/ trong vault hoặc tải xuống.
import { useMemo, useState } from 'react'
import { Download, FileText, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useSearchParams } from 'react-router'
import { growthApi, useGrowthActions, useGrowthDb } from '../../growth-api'
import { addDays, today } from '../../lib/format'
import { Callout, Section } from '../../ui/common'
import { REPORT_OPTIONS, blocksToMarkdown, buildReport, reportFileName, type Block, type ReportDoc, type ReportId } from '../../domain/reports'

function ReportView({ doc }: { doc: ReportDoc }) {
  return (
    <div className="space-y-3 text-sm">
      <h2 className="text-lg font-semibold">{doc.title}</h2>
      <p className="text-muted-foreground">{doc.subtitle}</p>
      {doc.blocks.map((b: Block, i) => {
        switch (b.t) {
          case 'h1':
            return <h2 key={i} className="mt-4 border-t pt-3 text-base font-semibold">{b.text}</h2>
          case 'h2':
            return <h3 key={i} className="mt-3 text-sm font-semibold">{b.text}</h3>
          case 'h3':
            return <h4 key={i} className="text-sm font-medium">{b.text}</h4>
          case 'p':
            return <p key={i}>{b.text}</p>
          case 'note':
            return <Callout key={i} tone="info">{b.text}</Callout>
          case 'warn':
            return <Callout key={i} tone="warn">{b.text}</Callout>
          case 'bullets':
            return (
              <ul key={i} className="list-disc space-y-0.5 pl-5">
                {b.items.map((it, k) => (
                  <li key={k} className={it.startsWith('  ') ? 'ml-4' : ''}>{it.trim()}</li>
                ))}
              </ul>
            )
          case 'table':
            return (
              <div key={i} className="overflow-x-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-left">
                    <tr>{b.head.map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.length ? (
                      b.rows.map((r, k) => (
                        <tr key={k} className="border-t align-top">
                          {r.map((c, j) => <td key={j} className="px-2 py-1.5">{c}</td>)}
                        </tr>
                      ))
                    ) : (
                      <tr><td colSpan={b.head.length} className="px-2 py-1.5 text-muted-foreground">(chưa có)</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )
        }
      })}
    </div>
  )
}

function ReportsTab() {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const [report, setReport] = useState<ReportId>('full')
  const [busy, setBusy] = useState(false)
  const to = today()
  const from = addDays(to, -89)
  const doc = useMemo(() => (db ? buildReport(db, report, from, to) : null), [db, report, from, to])
  if (!db || !doc) return <Loader2 className="size-4 animate-spin" />

  const exportMd = async () => {
    setBusy(true)
    try {
      const d = buildReport(db, report, from, to)
      const path = await growthApi.writeOutput(`Reports/${reportFileName(d)}`, blocksToMarkdown(d))
      void act.log(`Xuất báo cáo ${path}`, { action: 'xuat-bao-cao', kind: 'system' })
      toast.success('Đã xuất Markdown vào thư mục Reports', { description: path })
      void growthApi.open(path).catch(() => undefined)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không xuất được.')
    } finally {
      setBusy(false)
    }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([blocksToMarkdown(doc)], { type: 'text/markdown;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = reportFileName(doc)
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <Section
        title="Chọn báo cáo"
        actions={
          <>
            <Button size="sm" onClick={() => void exportMd()} disabled={busy}>
              <FileText /> Xuất Markdown
            </Button>
            <Button size="sm" variant="outline" onClick={download}>
              <Download /> Tải xuống
            </Button>
          </>
        }
      >
        <Select value={report} onValueChange={(v) => setReport(v as ReportId)}>
          <SelectTrigger className="w-full sm:w-72"><SelectValue /></SelectTrigger>
          <SelectContent>
            {REPORT_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="mt-2 text-xs text-muted-foreground">
          Markdown lưu vào thư mục <code>Reports</code> trong vault (Obsidian đọc được, dùng Export to PDF của Obsidian nếu cần PDF). Xuất Word (.docx) và Excel (.xlsx): chưa hỗ trợ.
        </p>
      </Section>
      <Section><ReportView doc={doc} /></Section>
    </div>
  )
}

function AiNote() {
  return (
    <Section title="Trợ lý AI (tuỳ chọn)">
      <Callout tone="info">
        Trợ lý AI (xem trước dữ liệu gửi đi, chọn tác vụ, duyệt kết quả thành bằng chứng) chưa hỗ trợ trong bản web này. Mọi báo cáo, tính toán và xếp hạng vẫn chạy đầy đủ không cần AI.
      </Callout>
    </Section>
  )
}

export function ReportsScreen() {
  const [params, setParams] = useSearchParams()
  const sub = params.get('sub') === 'ai' ? 'ai' : 'reports'
  return (
    <Tabs value={sub} onValueChange={(v) => setParams((p) => { const n = new URLSearchParams(p); n.set('sub', v); return n }, { replace: true })} className="gap-4">
      <TabsList>
        <TabsTrigger value="reports">Báo cáo</TabsTrigger>
        <TabsTrigger value="ai">Trợ lý AI (tuỳ chọn)</TabsTrigger>
      </TabsList>
      <TabsContent value="reports"><ReportsTab /></TabsContent>
      <TabsContent value="ai"><AiNote /></TabsContent>
    </Tabs>
  )
}
