// Tab "Nhập / Xuất": xuất CSV, nhập CSV có ánh xạ cột, nhập từ 10X (Obsidian).
import { useMemo, useState } from 'react'
import type { CrmImport10xResult, CrmImportResult } from '@aios/shared'
import { Download, FolderInput, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { crmApi, useInvalidateCrm, type CrmExportKind, type CrmImportKind } from '../../crm-api'
import { Callout, Section } from '../../ui/common'
import { norm } from '../../lib/format'
import { parseCsv } from './csv'

const EXPORTS: { kind: CrmExportKind; label: string }[] = [
  { kind: 'contacts', label: 'Khách hàng' },
  { kind: 'companies', label: 'Công ty' },
  { kind: 'deals', label: 'Cơ hội bán' },
  { kind: 'contracts', label: 'Hợp đồng' },
  { kind: 'payments', label: 'Đợt thanh toán' },
  { kind: 'tasks', label: 'Việc cần làm' },
]

// Trường nhập theo loại: [tên trường, nhãn, các tên cột gợi ý (đã bỏ dấu, chữ thường)]
type FieldDef = [string, string, string[]]
const FIELDS: Record<CrmImportKind, FieldDef[]> = {
  contacts: [
    ['name', 'Họ tên', ['ho ten', 'ho va ten', 'ten', 'ten khach', 'ten khach hang', 'name', 'full name', 'fullname', 'customer']],
    ['phone', 'Số điện thoại', ['sdt', 'so dien thoai', 'dien thoai', 'phone', 'mobile', 'tel', 'so dt']],
    ['email', 'Email', ['email', 'e-mail', 'mail', 'thu dien tu']],
    ['zalo', 'Zalo', ['zalo']],
    ['companyName', 'Công ty', ['cong ty', 'ten cong ty', 'company', 'organization', 'doanh nghiep']],
    ['position', 'Chức vụ', ['chuc vu', 'position', 'title', 'job title']],
    ['lifecycle', 'Vòng đời', ['vong doi', 'giai doan', 'lifecycle', 'status', 'trang thai']],
    ['source', 'Nguồn', ['nguon', 'nguon khach', 'source']],
    ['owner', 'Người phụ trách', ['nguoi phu trach', 'phu trach', 'owner', 'sale', 'nhan vien']],
    ['tags', 'Nhãn', ['nhan', 'tags', 'tag', 'phan loai']],
    ['address', 'Địa chỉ', ['dia chi', 'address']],
    ['birthday', 'Ngày sinh', ['ngay sinh', 'sinh nhat', 'birthday', 'birth', 'nam sinh']],
    ['gender', 'Giới tính', ['gioi tinh', 'gender', 'sex']],
    ['website', 'Website', ['website', 'web']],
    ['notes', 'Ghi chú', ['ghi chu', 'note', 'notes', 'mo ta']],
  ],
  companies: [
    ['name', 'Tên công ty', ['ten cong ty', 'cong ty', 'ten', 'name', 'company']],
    ['taxCode', 'Mã số thuế', ['ma so thue', 'mst', 'tax code', 'tax']],
    ['industry', 'Ngành nghề', ['nganh', 'nganh nghe', 'linh vuc', 'industry']],
    ['size', 'Quy mô', ['quy mo', 'size', 'so nhan vien']],
    ['website', 'Website', ['website', 'web']],
    ['phone', 'Số điện thoại', ['sdt', 'so dien thoai', 'dien thoai', 'phone']],
    ['email', 'Email', ['email', 'mail']],
    ['address', 'Địa chỉ', ['dia chi', 'address']],
    ['owner', 'Người phụ trách', ['nguoi phu trach', 'phu trach', 'owner']],
    ['tags', 'Nhãn', ['nhan', 'tags', 'tag']],
    ['notes', 'Ghi chú', ['ghi chu', 'note', 'notes']],
  ],
  deals: [
    ['title', 'Tên cơ hội', ['ten co hoi', 'co hoi', 'ten', 'title', 'deal', 'name']],
    ['contactName', 'Khách', ['khach', 'ten khach', 'khach hang', 'contact', 'customer']],
    ['companyName', 'Công ty', ['cong ty', 'company']],
    ['stage', 'Giai đoạn', ['giai doan', 'stage', 'trang thai', 'status']],
    ['valueVnd', 'Giá trị', ['gia tri', 'gia', 'doanh thu', 'value', 'amount', 'so tien']],
    ['expectedClose', 'Ngày dự kiến chốt', ['ngay chot', 'du kien chot', 'han chot', 'expected close', 'close date']],
    ['product', 'Sản phẩm', ['san pham', 'dich vu', 'product']],
    ['source', 'Nguồn', ['nguon', 'source']],
    ['owner', 'Người phụ trách', ['nguoi phu trach', 'phu trach', 'owner', 'sale']],
    ['notes', 'Ghi chú', ['ghi chu', 'note', 'notes']],
  ],
  contracts: [
    ['code', 'Mã hợp đồng', ['ma hop dong', 'so hop dong', 'ma', 'code', 'contract no']],
    ['title', 'Tên hợp đồng', ['ten hop dong', 'hop dong', 'ten', 'title', 'name']],
    ['contactName', 'Khách', ['khach', 'ten khach', 'khach hang', 'contact', 'customer']],
    ['companyName', 'Công ty', ['cong ty', 'company']],
    ['seller', 'Người bán', ['nguoi ban', 'sale', 'seller', 'nhan vien']],
    ['signedAt', 'Ngày ký', ['ngay ky', 'signed', 'signed at']],
    ['startAt', 'Ngày bắt đầu', ['bat dau', 'ngay bat dau', 'start']],
    ['endAt', 'Ngày kết thúc', ['ket thuc', 'ngay ket thuc', 'het han', 'end']],
    ['valueVnd', 'Giá trị', ['gia tri', 'gia', 'tong tien', 'value', 'amount']],
    ['status', 'Trạng thái', ['trang thai', 'status']],
    ['notes', 'Ghi chú', ['ghi chu', 'note', 'notes']],
  ],
}
const KIND_LABEL: Record<CrmImportKind, string> = { contacts: 'Khách hàng', companies: 'Công ty', deals: 'Cơ hội bán', contracts: 'Hợp đồng' }
const SKIP = '__skip'
const DEFAULT_10X = '~/Developer/GitHub/tony-brain/95 BUSINESS/10X Tony Business Growth OS'

function guess(kind: CrmImportKind, headers: string[]): string[] {
  const used = new Set<string>()
  return headers.map((h) => {
    const n = norm(h).replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim()
    const hit = FIELDS[kind].find(([key, , alias]) => !used.has(key) && (alias.includes(n) || key.toLowerCase() === n))
    if (hit) used.add(hit[0])
    return hit ? hit[0] : SKIP
  })
}

function ImportCsv() {
  const invalidate = useInvalidateCrm()
  const [kind, setKind] = useState<CrmImportKind>('contacts')
  const [file, setFile] = useState('')
  const [rows, setRows] = useState<string[][]>([])
  const [map, setMap] = useState<string[]>([])
  const [mode, setMode] = useState<'skip' | 'update'>('skip')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<CrmImportResult | null>(null)

  const headers = rows[0] ?? []
  const data = useMemo(() => rows.slice(1), [rows])
  const mapped = map.filter((m) => m !== SKIP)
  const keyField = kind === 'deals' || kind === 'contracts' ? 'title' : 'name'
  const missingKey = rows.length > 0 && !mapped.includes(keyField) && !(kind === 'contracts' && mapped.includes('code'))

  const load = async (f: File | undefined) => {
    if (!f) return
    const parsed = parseCsv(await f.text())
    if (parsed.length < 2) return void toast.error('File không có dòng dữ liệu nào.')
    setFile(f.name)
    setRows(parsed)
    setMap(guess(kind, parsed[0]!))
    setResult(null)
  }
  const changeKind = (k: CrmImportKind) => {
    setKind(k)
    if (rows.length) setMap(guess(k, rows[0]!))
    setResult(null)
  }
  const run = async () => {
    setBusy(true)
    try {
      const payload = data.map((r) => {
        const o: Record<string, string> = {}
        map.forEach((f, i) => { if (f !== SKIP && (r[i] ?? '').trim() !== '') o[f] = r[i]!.trim() })
        return o
      })
      const res = await crmApi.importRows(kind, payload, mode)
      setResult(res)
      invalidate()
      toast.success(`Đã nhập: ${res.created} mới, ${res.updated} cập nhật.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Nhập thất bại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Nhập từ file CSV" description="Dùng file xuất từ Excel / Google Sheets (CSV, phân cách , hoặc ;).">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={kind} onValueChange={(v) => changeKind(v as CrmImportKind)}>
            <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(KIND_LABEL) as CrmImportKind[]).map((k) => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}</SelectContent>
          </Select>
          <Input type="file" accept=".csv,text/csv,.txt" className="h-8 w-64" onChange={(e) => void load(e.target.files?.[0])} />
          {file && <span className="text-xs text-muted-foreground">{file} · {data.length} dòng</span>}
        </div>

        {rows.length > 0 && (
          <>
            <div>
              <p className="mb-1.5 text-xs font-medium">Ánh xạ cột → trường</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {headers.map((h, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-32 shrink-0 truncate" title={h}>{h || `Cột ${i + 1}`}</span>
                    <span>→</span>
                    <Select value={map[i] ?? SKIP} onValueChange={(v) => setMap((m) => m.map((x, j) => (j === i ? v : x)))}>
                      <SelectTrigger className="h-8 flex-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SKIP}>(bỏ qua)</SelectItem>
                        {FIELDS[kind].map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
            {missingKey && <Callout tone="warn">Cần ánh xạ ít nhất một cột cho “{FIELDS[kind].find(([k]) => k === keyField)?.[1]}”.</Callout>}

            <div>
              <p className="mb-1.5 text-xs font-medium">Xem trước {Math.min(20, data.length)} / {data.length} dòng</p>
              <div className="max-h-72 overflow-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted">
                    <tr>{headers.map((h, i) => <th key={i} className="px-2 py-1 text-left font-medium">{map[i] === SKIP ? <span className="text-muted-foreground line-through">{h}</span> : FIELDS[kind].find(([k]) => k === map[i])?.[1]}</th>)}</tr>
                  </thead>
                  <tbody>
                    {data.slice(0, 20).map((r, ri) => (
                      <tr key={ri} className="border-t">
                        {headers.map((_, i) => <td key={i} className={`max-w-48 truncate px-2 py-1 ${map[i] === SKIP ? 'text-muted-foreground/50' : ''}`}>{r[i] ?? ''}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs">Khi trùng (SĐT / email / mã / tên):</span>
              <Select value={mode} onValueChange={(v) => setMode(v as 'skip' | 'update')}>
                <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="skip">Bỏ qua dòng trùng</SelectItem>
                  <SelectItem value="update">Cập nhật bản ghi cũ</SelectItem>
                </SelectContent>
              </Select>
              <Button size="sm" disabled={busy || missingKey} onClick={() => void run()}><Upload className="size-4" /> Nhập {data.length} dòng</Button>
            </div>
          </>
        )}

        {result && (
          <Callout tone={result.errors.length ? 'warn' : 'ok'}>
            <p>Mới: <b>{result.created}</b> · Cập nhật: <b>{result.updated}</b> · Bỏ qua: <b>{result.skipped}</b> · Lỗi: <b>{result.errors.length}</b></p>
            {result.errors.length > 0 && (
              <ul className="mt-1 max-h-40 list-disc space-y-0.5 overflow-auto pl-4">
                {result.errors.map((e, i) => <li key={i}>Dòng {e.row}: {e.message}</li>)}
              </ul>
            )}
          </Callout>
        )}
      </div>
    </Section>
  )
}

function Import10x() {
  const invalidate = useInvalidateCrm()
  const [dir, setDir] = useState(DEFAULT_10X)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<CrmImport10xResult | null>(null)
  const run = async () => {
    setBusy(true)
    try {
      setRes(await crmApi.import10x(dir.trim()))
      invalidate()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Nhập thất bại.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title="Nhập từ 10X Tony Business Growth OS (Obsidian)" description="Đọc dữ liệu khách, công ty, hợp đồng, cơ hội từ thư mục plugin cũ.">
      <div className="space-y-3">
        <Callout tone="info">Chỉ đọc: không sửa hay xoá gì trong thư mục Obsidian. Nhập lại nhiều lần không tạo trùng (mỗi bản ghi nhớ mã gốc, lần sau chỉ cập nhật).</Callout>
        <div className="flex flex-wrap gap-2">
          <Input className="min-w-64 flex-1" value={dir} onChange={(e) => setDir(e.target.value)} />
          <Button disabled={busy || !dir.trim()} onClick={() => void run()}><FolderInput className="size-4" /> {busy ? 'Đang nhập…' : 'Nhập'}</Button>
        </div>
        {res && (
          <Callout tone="ok">
            <p>Công ty {res.companies} · Khách {res.contacts} · Hợp đồng {res.contracts} · Cơ hội {res.deals} · Hoạt động {res.activities} · Bỏ qua {res.skipped}</p>
            {res.messages.length > 0 && <ul className="mt-1 max-h-40 list-disc overflow-auto pl-4">{res.messages.map((m, i) => <li key={i}>{m}</li>)}</ul>}
          </Callout>
        )}
      </div>
    </Section>
  )
}

export function IoScreen() {
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
      <Section title="Xuất CSV" description="Tải về dạng UTF-8 có BOM, mở thẳng bằng Excel.">
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map((e) => (
            <Button key={e.kind} asChild size="sm" variant="outline">
              <a href={crmApi.exportUrl(e.kind)} download><Download className="size-4" /> {e.label}</a>
            </Button>
          ))}
        </div>
      </Section>
      <ImportCsv />
      <Import10x />
    </div>
  )
}
