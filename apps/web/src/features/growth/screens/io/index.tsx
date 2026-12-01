// Nhập / Xuất: nhập CSV · JSON (ánh xạ cột, xem trước, xác nhận, sao lưu trước), xuất CSV/JSON vào Exports/, sao lưu & khôi phục.
import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { GrowthBackupFile, GrowthKind } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ALL_KEY, growthApi, useGrowthActions, useGrowthDb } from '../../growth-api'
import { autoMap, backupInfo, buildPreview, exportCsv, exportFileName, guessKind, IO_KIND_LABELS, IO_KINDS, importOps, importSummary, parseCsv, safeFile, stamp, type ImportRow, type IoKind } from '../../domain/io'
import { IO_FIELDS } from '../../domain/io-fields'
import { MR_CRITERIA_DEFAULT, MR_SCORE_CRITERIA } from '@aios/shared'
import { Callout, Section, useConfirm } from '../../ui/common'
import { dateTimeVi } from '../../lib/format'

const SKIP = '__skip'

/** Chỉ giữ bản ghi cùng chế độ dữ liệu (thật/demo) — như plugin; server chỉ lọc ở chế độ thay thế. */
const scoped = (b: GrowthBackupFile, demo: boolean): GrowthBackupFile => ({ ...b, records: b.records.filter((r) => r.record.isDemo === demo) })

function download(name: string, content: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function IoScreen() {
  return (
    <div className="space-y-4">
      <ImportSection />
      <ExportSection />
      <BackupSection />
    </div>
  )
}

type Loaded = { name: string; rows: string[][] } | { name: string; backup: GrowthBackupFile }

function ImportSection() {
  const db = useGrowthDb()
  const actions = useGrowthActions()
  const { ask, dialog } = useConfirm()
  const qc = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [kind, setKind] = useState<IoKind>('customer')
  const [headerRow, setHeaderRow] = useState(0)
  const [mapping, setMapping] = useState<string[]>([])
  const [preview, setPreview] = useState<ImportRow[] | null>(null)
  const [report, setReport] = useState<string[] | null>(null)
  const [jsonMsg, setJsonMsg] = useState('')
  if (!db) return null

  const reset = () => {
    setPreview(null)
    setReport(null)
    setJsonMsg('')
  }
  const applyMap = (rows: string[][], k: IoKind) => {
    const m = autoMap(rows, k)
    setKind(k)
    setHeaderRow(m.headerRow)
    setMapping(m.mapping)
    setPreview(null)
  }
  const onFile = async (f: File) => {
    reset()
    const ext = f.name.toLowerCase().split('.').pop()
    try {
      if (ext === 'json') {
        const b = JSON.parse(await f.text()) as GrowthBackupFile
        if (b.format !== 'kwho-backup' || !Array.isArray(b.records)) throw new Error('Không phải tệp JSON sao lưu của 10X Growth OS.')
        setLoaded({ name: f.name, backup: b })
      } else if (ext === 'csv' || ext === 'txt') {
        const rows = parseCsv(await f.text())
        if (!rows.length) throw new Error('Tệp trống.')
        setLoaded({ name: f.name, rows })
        applyMap(rows, guessKind(f.name, rows))
      } else if (ext === 'xlsx') throw new Error('Chưa hỗ trợ .xlsx trong app — mở bằng Excel, lưu dạng CSV UTF-8 rồi nhập lại.')
      else throw new Error('Chỉ hỗ trợ .csv và .json.')
    } catch (e) {
      setLoaded(null)
      toast.error(e instanceof Error ? e.message : 'Không đọc được tệp.')
    }
  }

  const table = loaded && 'rows' in loaded ? loaded : null
  const fields = IO_FIELDS[kind]
  const stats = preview && {
    create: preview.filter((x) => x.action === 'create').length,
    update: preview.filter((x) => x.action === 'update').length,
    skip: preview.filter((x) => x.action === 'skip').length,
    err: preview.filter((x) => x.errors.length).length,
  }
  const ctx = { demo: db.demo, get: (k: string, id: string) => db.get(k as GrowthKind, id), list: (k: string) => db.list(k as GrowthKind) }

  const runImport = async () => {
    if (!preview || !table) return
    const ok = await ask({
      title: 'Xác nhận nhập?',
      description: `Tạo mới ${stats!.create}, cập nhật ${stats!.update} bản ghi. Hệ thống sao lưu toàn bộ dữ liệu trước khi nhập. Dòng cập nhật chỉ ghi các ô có giá trị.`,
      confirmText: 'Sao lưu & nhập',
    })
    if (!ok) return
    try {
      const backup = await growthApi.backup(`truoc-nhap-${kind}`)
      const { ops, rowOf } = importOps(kind, preview, (id) => db.get(kind, id))
      const failed: string[] = []
      let created = 0
      let updated = 0
      // Chia lô 100 dòng; lô lỗi thì thử lại từng dòng để biết dòng nào hỏng.
      for (let i = 0; i < ops.length; i += 100) {
        const chunk = ops.slice(i, i + 100)
        try {
          await actions.batch(chunk, '')
          chunk.forEach((o) => (o.op === 'create' ? created++ : updated++))
        } catch {
          for (let j = 0; j < chunk.length; j++) {
            try {
              await actions.batch([chunk[j]], '')
              chunk[j].op === 'create' ? created++ : updated++
            } catch (e) {
              failed.push(`Dòng ${rowOf[i + j]}: ${e instanceof Error ? e.message : 'lỗi'}`)
            }
          }
        }
      }
      const skipped = preview.length - ops.length
      await actions.log(importSummary(table.name, created, updated, skipped, failed.length, backup), { action: 'nhap-tep', kind })
      setReport([`Tạo ${created} · cập nhật ${updated} · bỏ qua ${skipped} · lỗi ${failed.length}. Sao lưu trước khi nhập: ${backup}`, ...failed])
      setPreview(null)
      void qc.invalidateQueries({ queryKey: ALL_KEY })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Nhập không thành công.')
    }
  }

  const runJson = async (mode: 'merge' | 'replace') => {
    if (!loaded || !('backup' in loaded)) return
    const ok = await ask({
      title: mode === 'replace' ? 'Khôi phục THAY THẾ?' : 'Nhập / gộp JSON?',
      danger: mode === 'replace',
      description: `${mode === 'replace' ? 'Bản ghi cùng chế độ dữ liệu KHÔNG có trong tệp sẽ bị xoá mềm (vào thùng rác, khôi phục được). ' : ''}Bản ghi trùng mã sẽ được ghi đè bằng bản trong tệp. Sao lưu toàn bộ trước khi thực hiện.`,
      confirmText: 'Sao lưu & thực hiện',
    })
    if (!ok) return
    try {
      const r = await growthApi.restoreBackup({ backup: scoped(loaded.backup, db.demo), mode, demo: db.demo })
      setJsonMsg(`Tạo ${r.created} · cập nhật ${r.updated} · xoá mềm ${r.softDeleted}. Sao lưu: ${r.backupBefore}`)
      void qc.invalidateQueries({ queryKey: ALL_KEY })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không khôi phục được.')
    }
  }

  const info = loaded && 'backup' in loaded ? backupInfo(loaded.backup, (id) => !!db.find(id), db.demo) : null
  const shown = mapping.filter((m) => m && m !== 'id')

  return (
    <Section title="Nhập dữ liệu (CSV · JSON)" description="Chọn tệp → ánh xạ cột → xem trước & kiểm tra → xác nhận (tự sao lưu trước) → báo cáo nhập.">
      {dialog}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv,.txt,.json,.xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onFile(f) }} />
          <Button size="sm" onClick={() => fileRef.current?.click()}>Chọn tệp…</Button>
          {loaded && <span className="text-sm">{loaded.name}</span>}
        </div>
        <p className="text-xs text-muted-foreground">Chưa hỗ trợ Excel (.xlsx) và Word (.docx): mở Excel, lưu dạng CSV UTF-8 rồi nhập.</p>
        {db.demo && <Callout tone="warn">Đang ở chế độ DEMO — dữ liệu nhập sẽ thành dữ liệu demo. Về “Dữ liệu thật” trước khi nhập dữ liệu thật.</Callout>}

        {info && loaded && 'backup' in loaded && (
          <div className="space-y-2 text-sm">
            <p>
              Tệp JSON ({loaded.backup.reason}, lập {dateTimeVi(loaded.backup.createdAt)}): <b>{info.total}</b> bản ghi — {Object.entries(info.byKind).map(([k, n]) => `${k} ${n}`).join(', ')}. Trùng mã hiện có: <b>{info.existing}</b>.
              {info.wrongMode ? ` ${info.wrongMode} bản ghi thuộc chế độ dữ liệu khác sẽ bị bỏ qua.` : ''}
            </p>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void runJson('merge')}>Gộp (giữ mã & quan hệ)</Button>
              <Button size="sm" variant="destructive" onClick={() => void runJson('replace')}>Khôi phục thay thế…</Button>
            </div>
            {jsonMsg && <Callout tone="info">{jsonMsg}</Callout>}
          </div>
        )}

        {table && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <label className="space-y-1">
                <span>Loại dữ liệu</span>
                <Select value={kind} onValueChange={(v) => applyMap(table.rows, v as IoKind)}>
                  <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
                  <SelectContent>{IO_KINDS.map((k) => <SelectItem key={k} value={k}>{IO_KIND_LABELS[k]}</SelectItem>)}</SelectContent>
                </Select>
              </label>
              <label className="space-y-1">
                <span>Dòng tiêu đề</span>
                <Select value={String(headerRow)} onValueChange={(v) => { setHeaderRow(Number(v)); setMapping(table.rows[Number(v)].map(() => SKIP)); setPreview(null) }}>
                  <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
                  <SelectContent>{table.rows.slice(0, 10).map((r, i) => <SelectItem key={i} value={String(i)}>{`Dòng ${i + 1}: ${r.slice(0, 3).join(' | ').slice(0, 40)}`}</SelectItem>)}</SelectContent>
                </Select>
              </label>
            </div>
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader><TableRow><TableHead>Cột trong tệp</TableHead><TableHead>Ví dụ</TableHead><TableHead>Trường đích</TableHead></TableRow></TableHeader>
                <TableBody>
                  {(table.rows[headerRow] ?? []).map((h, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-xs">{h}</TableCell>
                      <TableCell className="max-w-48 truncate text-xs text-muted-foreground">{table.rows[headerRow + 1]?.[i] ?? ''}</TableCell>
                      <TableCell>
                        <Select value={mapping[i] || SKIP} onValueChange={(v) => { const m = [...mapping]; m[i] = v === SKIP ? '' : v; setMapping(m); setPreview(null) }}>
                          <SelectTrigger className="h-8 w-60 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value={SKIP}>— Bỏ qua cột —</SelectItem>
                            <SelectItem value="id">Mã (cập nhật bản ghi đã có)</SelectItem>
                            {fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.label + (f.required ? ' *' : '')}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Button size="sm" onClick={() => { setReport(null); setPreview(buildPreview(ctx, kind, table.rows, headerRow, mapping)) }}>Xem trước & kiểm tra</Button>
          </div>
        )}

        {preview && stats && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" variant="secondary">Tạo mới {stats.create}</Badge>
              <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300" variant="secondary">Cập nhật {stats.update}</Badge>
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300" variant="secondary">Bỏ qua {stats.skip}</Badge>
              <Badge variant="destructive">Có lỗi {stats.err}</Badge>
            </div>
            <div className="max-h-96 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dòng</TableHead>
                    <TableHead>Hành động</TableHead>
                    {shown.map((k) => <TableHead key={k}>{fields.find((f) => f.key === k)?.label}</TableHead>)}
                    <TableHead>Lỗi / cảnh báo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.slice(0, 200).map((x, i) => (
                    <TableRow key={x.rowNum} className={x.errors.length ? 'bg-destructive/5' : ''}>
                      <TableCell className="text-xs">{x.rowNum}</TableCell>
                      <TableCell>
                        <Select value={x.action} disabled={x.errors.length > 0} onValueChange={(v) => { const p = [...preview]; p[i] = { ...x, action: v as ImportRow['action'] }; setPreview(p) }}>
                          <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {x.existingId && db.get(kind, x.existingId) ? <SelectItem value="update">Cập nhật</SelectItem> : <SelectItem value="create">Tạo mới</SelectItem>}
                            <SelectItem value="skip">Bỏ qua</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      {shown.map((k) => <TableCell key={k} className="max-w-40 truncate text-xs">{x.values[k] === null || x.values[k] === undefined ? '' : String(x.values[k])}</TableCell>)}
                      <TableCell className="text-xs">
                        {x.errors.map((e) => <div key={e} className="text-destructive">✕ {e}</div>)}
                        {x.warnings.map((e) => <div key={e}>⚠ {e}</div>)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {preview.length > 200 && <p className="text-xs text-muted-foreground">Hiện 200/{preview.length} dòng đầu; các dòng còn lại vẫn được nhập theo hành động mặc định.</p>}
            <Button size="sm" disabled={!stats.create && !stats.update} onClick={() => void runImport()}>Nhập dữ liệu…</Button>
          </div>
        )}

        {report && (
          <Callout tone="info">
            <b>Báo cáo nhập:</b> {report[0]}
            {report.slice(1).map((r) => <div key={r} className="text-destructive">{r}</div>)}
          </Callout>
        )}
      </div>
    </Section>
  )
}

function ExportSection() {
  const db = useGrowthDb()
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState('')
  if (!db) return null

  const save = async (base: string, ext: string, content: string, mime: string) => {
    setBusy(true)
    try {
      const file = exportFileName(base, db.demo, ext)
      const path = await growthApi.writeOutput(`Exports/${stamp()} ${safeFile(file)}`, content)
      download(file, content, mime)
      await growthApi.logAudit({ action: 'xuat-tep', kind: 'system', summary: path, isDemo: db.demo })
      setLast(path)
      toast.success(`Đã xuất: ${path}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không xuất được.')
    } finally {
      setBusy(false)
    }
  }

  const mrTotals = () => {
    const crit = (db.meta?.mrCriteria?.length ? db.meta.mrCriteria[db.meta.mrCriteria.length - 1] : MR_CRITERIA_DEFAULT) as typeof MR_CRITERIA_DEFAULT
    return (r: Record<string, unknown>) => {
      let n = 0
      let w = 0
      let k = 0
      for (const c of MR_SCORE_CRITERIA) {
        const v = r[`score_${c.key}`]
        if (typeof v !== 'number') continue
        k++
        const h = crit.weights[c.key] ?? 1
        n += v * h
        w += h
      }
      const total = k === MR_SCORE_CRITERIA.length && w > 0 ? Math.round((n / w) * MR_SCORE_CRITERIA.length * 10) / 10 : null
      return { total, rank: total === null ? '' : total >= crit.thresholdA ? 'A' : total >= crit.thresholdB ? 'B' : 'C' }
    }
  }
  const csv = (kind: IoKind, base: string) =>
    save(base, 'csv', exportCsv(kind, db.list(kind), { huntSourceName: (id) => db.get('huntSource', id)?.name ?? '', mrTotal: mrTotals() as never }), 'text/csv;charset=utf-8')
  const json = async () => {
    const snap = await growthApi.snapshot()
    const records = snap.records.filter((r) => r.record.isDemo === db.demo)
    const counts: Record<string, number> = {}
    for (const r of records) counts[r.kind] = (counts[r.kind] ?? 0) + 1
    await save('10X-Tony-Business-Growth-OS', 'json', JSON.stringify({ ...snap, reason: 'xuat-json', records, counts }, null, 1), 'application/json')
  }

  return (
    <Section title="Xuất dữ liệu" description={`Tệp lưu vào ${db.raw.rootInVault || db.raw.root}/Exports và tải về máy.${db.demo ? ' Đang ở chế độ demo — chỉ xuất dữ liệu demo (tên tệp có -DEMO).' : ''}`}>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void json()}>JSON đầy đủ (nhập lại được)</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void csv('customer', 'Khach-hang')}>CSV khách hàng</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void csv('contract', 'Hop-dong')}>CSV hợp đồng</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void csv('lead', 'Lead')}>CSV lead</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void csv('researchProfile', 'Market-Research')}>CSV Market Research</Button>
        <Button size="sm" variant="outline" disabled title="Chưa hỗ trợ">Excel / Word (chưa hỗ trợ)</Button>
      </div>
      {last && <p className="mt-2 text-xs text-muted-foreground">Vừa xuất: <code>{last}</code></p>}
      <p className="mt-2 text-xs text-muted-foreground">Báo cáo Markdown: tab Báo cáo. Excel (.xlsx) và Word (.docx) chưa hỗ trợ — CSV mở được bằng Excel.</p>
    </Section>
  )
}

function BackupSection() {
  const db = useGrowthDb()
  const qc = useQueryClient()
  const { ask, dialog } = useConfirm()
  const q = useQuery({ queryKey: ['growth', 'backups'], queryFn: growthApi.backups })
  const [asking, setAsking] = useState<string | null>(null)
  if (!db) return null

  const restore = async (name: string, mode: 'merge' | 'replace') => {
    const ok = await ask({
      title: mode === 'replace' ? `Khôi phục THAY THẾ ${name}?` : `Khôi phục (gộp) ${name}?`,
      danger: mode === 'replace',
      description: `Hệ thống sao lưu trạng thái hiện tại trước khi khôi phục.${mode === 'replace' ? ' Bản ghi cùng chế độ dữ liệu không có trong bản sao lưu sẽ bị xoá mềm.' : ''}`,
      confirmText: 'Khôi phục',
    })
    if (!ok) return
    try {
      const r = await growthApi.restoreBackup({ backup: scoped(await growthApi.readBackup(name), db.demo), mode, demo: db.demo })
      toast.success(`Khôi phục xong: tạo ${r.created}, cập nhật ${r.updated}, xoá mềm ${r.softDeleted}.`)
      void qc.invalidateQueries({ queryKey: ALL_KEY })
      void q.refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không khôi phục được.')
    }
    setAsking(null)
  }
  const dl = async (name: string) => {
    try {
      download(name, JSON.stringify(await growthApi.readBackup(name), null, 1), 'application/json')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tải được.')
    }
  }
  const list = q.data ?? []
  return (
    <Section
      title="Sao lưu & khôi phục"
      actions={
        <Button size="xs" onClick={() => void growthApi.backup('thu-cong').then(() => { toast.success('Đã sao lưu'); void q.refetch() }).catch((e: Error) => toast.error(e.message))}>
          Sao lưu ngay
        </Button>
      }
      description="Hệ thống tự sao lưu trước: nhập tệp, khôi phục, xoá demo, xoá vĩnh viễn. Bản sao lưu là JSON ở thư mục Backups."
    >
      {dialog}
      {list.length ? (
        <ul className="space-y-1 text-sm">
          {list.slice(0, 30).map((n) => (
            <li key={n} className="flex flex-wrap items-center gap-2">
              <code className="text-xs">{n}</code>
              <Button size="xs" variant="ghost" onClick={() => void dl(n)}>Tải xuống</Button>
              {asking === n ? (
                <>
                  <Button size="xs" variant="outline" onClick={() => void restore(n, 'merge')}>Gộp</Button>
                  <Button size="xs" variant="destructive" onClick={() => void restore(n, 'replace')}>Thay thế</Button>
                  <Button size="xs" variant="ghost" onClick={() => setAsking(null)}>Huỷ</Button>
                </>
              ) : (
                <Button size="xs" variant="ghost" onClick={() => setAsking(n)}>Khôi phục…</Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có bản sao lưu.</p>
      )}
    </Section>
  )
}
