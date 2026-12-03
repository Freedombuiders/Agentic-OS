// Tab "Nhập / Xuất": xuất CSV, nhập CSV có ánh xạ cột, nhập từ 10X (Obsidian).
import { useMemo, useState } from 'react'
import type { CrmImport10xResult, CrmImportResult } from '@aios/shared'
import { Download, FolderInput, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { crmI18n } from '@/i18n/crm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { crmApi, useInvalidateCrm, type CrmExportKind, type CrmImportKind } from '../../crm-api'
import { Callout, Section } from '../../ui/common'
import { norm } from '../../lib/format'
import { parseCsv } from './csv'

type CrmKey = keyof typeof crmI18n.messages

const EXPORTS: { kind: CrmExportKind; labelKey: CrmKey }[] = [
  { kind: 'contacts', labelKey: 'io.kind.contacts' },
  { kind: 'companies', labelKey: 'io.kind.companies' },
  { kind: 'deals', labelKey: 'io.kind.deals' },
  { kind: 'contracts', labelKey: 'io.kind.contracts' },
  { kind: 'payments', labelKey: 'io.kind.payments' },
  { kind: 'tasks', labelKey: 'io.kind.tasks' },
]

// Trường nhập theo loại: [tên trường, khóa nhãn i18n, các tên cột gợi ý (đã bỏ dấu, chữ thường)]
type FieldDef = [string, CrmKey, string[]]
const FIELDS: Record<CrmImportKind, FieldDef[]> = {
  contacts: [
    ['name', 'field.fullName', ['ho ten', 'ho va ten', 'ten', 'ten khach', 'ten khach hang', 'name', 'full name', 'fullname', 'customer']],
    ['phone', 'field.phone', ['sdt', 'so dien thoai', 'dien thoai', 'phone', 'mobile', 'tel', 'so dt']],
    ['email', 'field.email', ['email', 'e-mail', 'mail', 'thu dien tu']],
    ['zalo', 'field.zalo', ['zalo']],
    ['companyName', 'field.company', ['cong ty', 'ten cong ty', 'company', 'organization', 'doanh nghiep']],
    ['position', 'field.position', ['chuc vu', 'position', 'title', 'job title']],
    ['lifecycle', 'field.lifecycle', ['vong doi', 'giai doan', 'lifecycle', 'status', 'trang thai']],
    ['source', 'field.sourceShort', ['nguon', 'nguon khach', 'source']],
    ['owner', 'field.owner', ['nguoi phu trach', 'phu trach', 'owner', 'sale', 'nhan vien']],
    ['tags', 'field.tags', ['nhan', 'tags', 'tag', 'phan loai']],
    ['address', 'field.address', ['dia chi', 'address']],
    ['birthday', 'field.birthday', ['ngay sinh', 'sinh nhat', 'birthday', 'birth', 'nam sinh']],
    ['gender', 'field.gender', ['gioi tinh', 'gender', 'sex']],
    ['website', 'field.website', ['website', 'web']],
    ['notes', 'field.notes', ['ghi chu', 'note', 'notes', 'mo ta']],
  ],
  companies: [
    ['name', 'field.companyName', ['ten cong ty', 'cong ty', 'ten', 'name', 'company']],
    ['taxCode', 'field.taxId', ['ma so thue', 'mst', 'tax code', 'tax']],
    ['industry', 'field.industry', ['nganh', 'nganh nghe', 'linh vuc', 'industry']],
    ['size', 'field.size', ['quy mo', 'size', 'so nhan vien']],
    ['website', 'field.website', ['website', 'web']],
    ['phone', 'field.phone', ['sdt', 'so dien thoai', 'dien thoai', 'phone']],
    ['email', 'field.email', ['email', 'mail']],
    ['address', 'field.address', ['dia chi', 'address']],
    ['owner', 'field.owner', ['nguoi phu trach', 'phu trach', 'owner']],
    ['tags', 'field.tags', ['nhan', 'tags', 'tag']],
    ['notes', 'field.notes', ['ghi chu', 'note', 'notes']],
  ],
  deals: [
    ['title', 'io.field.dealName', ['ten co hoi', 'co hoi', 'ten', 'title', 'deal', 'name']],
    ['contactName', 'field.contact', ['khach', 'ten khach', 'khach hang', 'contact', 'customer']],
    ['companyName', 'field.company', ['cong ty', 'company']],
    ['stage', 'field.stage', ['giai doan', 'stage', 'trang thai', 'status']],
    ['valueVnd', 'field.value', ['gia tri', 'gia', 'doanh thu', 'value', 'amount', 'so tien']],
    ['expectedClose', 'field.expectedClose', ['ngay chot', 'du kien chot', 'han chot', 'expected close', 'close date']],
    ['product', 'field.product', ['san pham', 'dich vu', 'product']],
    ['source', 'field.sourceShort', ['nguon', 'source']],
    ['owner', 'field.owner', ['nguoi phu trach', 'phu trach', 'owner', 'sale']],
    ['notes', 'field.notes', ['ghi chu', 'note', 'notes']],
  ],
  contracts: [
    ['code', 'io.field.contractCode', ['ma hop dong', 'so hop dong', 'ma', 'code', 'contract no']],
    ['title', 'io.field.contractTitle', ['ten hop dong', 'hop dong', 'ten', 'title', 'name']],
    ['contactName', 'field.contact', ['khach', 'ten khach', 'khach hang', 'contact', 'customer']],
    ['companyName', 'field.company', ['cong ty', 'company']],
    ['seller', 'contracts.seller', ['nguoi ban', 'sale', 'seller', 'nhan vien']],
    ['signedAt', 'contracts.signedOn', ['ngay ky', 'signed', 'signed at']],
    ['startAt', 'io.field.startDate', ['bat dau', 'ngay bat dau', 'start']],
    ['endAt', 'io.field.endDate', ['ket thuc', 'ngay ket thuc', 'het han', 'end']],
    ['valueVnd', 'field.value', ['gia tri', 'gia', 'tong tien', 'value', 'amount']],
    ['status', 'field.status', ['trang thai', 'status']],
    ['notes', 'field.notes', ['ghi chu', 'note', 'notes']],
  ],
}
const KIND_LABEL_KEY: Record<CrmImportKind, CrmKey> = {
  contacts: 'io.kind.contacts',
  companies: 'io.kind.companies',
  deals: 'io.kind.deals',
  contracts: 'io.kind.contracts',
}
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
  const t = crmI18n.useT()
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
  const keyFieldDef = FIELDS[kind].find(([k]) => k === keyField)

  const load = async (f: File | undefined) => {
    if (!f) return
    const parsed = parseCsv(await f.text())
    if (parsed.length < 2) return void toast.error(t('io.noRowsToast'))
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
      toast.success(t('io.importedToast', { created: res.created, updated: res.updated }))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('io.importErrorToast'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={t('io.importTitle')} description={t('io.importDesc')}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={kind} onValueChange={(v) => changeKind(v as CrmImportKind)}>
            <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(KIND_LABEL_KEY) as CrmImportKind[]).map((k) => <SelectItem key={k} value={k}>{t(KIND_LABEL_KEY[k])}</SelectItem>)}</SelectContent>
          </Select>
          <Input type="file" accept=".csv,text/csv,.txt" className="h-8 w-64" onChange={(e) => void load(e.target.files?.[0])} />
          {file && <span className="text-xs text-muted-foreground">{t('io.fileSummary', { file, count: data.length })}</span>}
        </div>

        {rows.length > 0 && (
          <>
            <div>
              <p className="mb-1.5 text-xs font-medium">{t('io.mapColumns')}</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {headers.map((h, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-32 shrink-0 truncate" title={h}>{h || t('io.columnN', { n: i + 1 })}</span>
                    <span>→</span>
                    <Select value={map[i] ?? SKIP} onValueChange={(v) => setMap((m) => m.map((x, j) => (j === i ? v : x)))}>
                      <SelectTrigger className="h-8 flex-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SKIP}>{t('io.skip')}</SelectItem>
                        {FIELDS[kind].map(([k, lk]) => <SelectItem key={k} value={k}>{t(lk)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
            {missingKey && keyFieldDef && <Callout tone="warn">{t('io.missingKey', { field: t(keyFieldDef[1]) })}</Callout>}

            <div>
              <p className="mb-1.5 text-xs font-medium">{t('io.preview', { shown: Math.min(20, data.length), total: data.length })}</p>
              <div className="max-h-72 overflow-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted">
                    <tr>
                      {headers.map((h, i) => {
                        const fieldDef = FIELDS[kind].find(([k]) => k === map[i])
                        return (
                          <th key={i} className="px-2 py-1 text-left font-medium">
                            {map[i] === SKIP ? <span className="text-muted-foreground line-through">{h}</span> : fieldDef ? t(fieldDef[1]) : ''}
                          </th>
                        )
                      })}
                    </tr>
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
              <span className="text-xs">{t('io.onDuplicate')}</span>
              <Select value={mode} onValueChange={(v) => setMode(v as 'skip' | 'update')}>
                <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="skip">{t('io.modeSkip')}</SelectItem>
                  <SelectItem value="update">{t('io.modeUpdate')}</SelectItem>
                </SelectContent>
              </Select>
              <Button size="sm" disabled={busy || missingKey} onClick={() => void run()}><Upload className="size-4" /> {t('io.importBtn', { count: data.length })}</Button>
            </div>
          </>
        )}

        {result && (
          <Callout tone={result.errors.length ? 'warn' : 'ok'}>
            <p>
              {t('io.resultNew')} <b>{result.created}</b> · {t('io.resultUpdated')} <b>{result.updated}</b> · {t('io.resultSkipped')} <b>{result.skipped}</b> · {t('io.resultErrors')} <b>{result.errors.length}</b>
            </p>
            {result.errors.length > 0 && (
              <ul className="mt-1 max-h-40 list-disc space-y-0.5 overflow-auto pl-4">
                {result.errors.map((e, i) => <li key={i}>{t('io.resultRowError', { row: e.row, message: e.message })}</li>)}
              </ul>
            )}
          </Callout>
        )}
      </div>
    </Section>
  )
}

function Import10x() {
  const t = crmI18n.useT()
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
      toast.error(e instanceof Error ? e.message : t('io.importErrorToast'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title={t('io.10xTitle')} description={t('io.10xDesc')}>
      <div className="space-y-3">
        <Callout tone="info">{t('io.10xCallout')}</Callout>
        <div className="flex flex-wrap gap-2">
          <Input className="min-w-64 flex-1" value={dir} onChange={(e) => setDir(e.target.value)} />
          <Button disabled={busy || !dir.trim()} onClick={() => void run()}><FolderInput className="size-4" /> {busy ? t('io.importing') : t('io.import')}</Button>
        </div>
        {res && (
          <Callout tone="ok">
            <p>
              {t('io.10xResult', {
                companies: res.companies,
                contacts: res.contacts,
                contracts: res.contracts,
                deals: res.deals,
                activities: res.activities,
                skipped: res.skipped,
              })}
            </p>
            {res.messages.length > 0 && <ul className="mt-1 max-h-40 list-disc overflow-auto pl-4">{res.messages.map((m, i) => <li key={i}>{m}</li>)}</ul>}
          </Callout>
        )}
      </div>
    </Section>
  )
}

export function IoScreen() {
  const t = crmI18n.useT()
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-6">
      <Section title={t('io.exportTitle')} description={t('io.exportDesc')}>
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map((e) => (
            <Button key={e.kind} asChild size="sm" variant="outline">
              <a href={crmApi.exportUrl(e.kind)} download><Download className="size-4" /> {t(e.labelKey)}</a>
            </Button>
          ))}
        </div>
      </Section>
      <ImportCsv />
      <Import10x />
    </div>
  )
}
