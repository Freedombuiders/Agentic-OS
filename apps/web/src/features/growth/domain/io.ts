// Nhập/xuất CSV · JSON — port từ plugin (d1/_2/lv, ZF/Wk/jT/YF/qT, Ao/Hk, wc/Bf). XLSX/DOCX chưa hỗ trợ (không thêm thư viện).
import type { GrowthFields, GrowthRecord } from '@aios/shared'
import { norm, normPhone, parseMoney, today } from '../lib/format'
import { IO_FIELDS, type IoField } from './io-fields'

export type IoKind = 'customer' | 'contract' | 'lead' | 'researchProfile'
export const IO_KIND_LABELS: Record<IoKind, string> = {
  customer: 'Khách hàng',
  contract: 'Hợp đồng tư vấn',
  lead: 'Lead',
  researchProfile: 'Hồ sơ Market Research (Bước 0)',
}
export const IO_KINDS = Object.keys(IO_KIND_LABELS) as IoKind[]
type R = GrowthRecord

// ---------- CSV ----------

function countDelim(line: string, d: string) {
  let n = 0
  let q = false
  for (const c of line) c === '"' ? (q = !q) : c === d && !q && n++
  return n
}
function detectDelim(text: string) {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const best = [',', ';', '\t'].map((d) => ({ d, n: countDelim(first, d) })).sort((a, b) => b.n - a.n)[0]
  return best.n ? best.d : ','
}

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, '')
  const delim = detectDelim(s)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '"') s[i + 1] === '"' ? ((cell += '"'), i++) : (q = false)
      else cell += c
    } else if (c === '"') q = true
    else if (c === delim) (row.push(cell), (cell = ''))
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) (row.push(cell), rows.push(row))
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const csvCell = (v: unknown) => {
  if (v === null || v === undefined) return ''
  const t = Array.isArray(v) ? v.join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return /[",;\r\n\t]/.test(t) || /^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}
export const toCsv = (rows: unknown[][]) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'

// ---------- xuất ----------

function exportValue(f: IoField, v: unknown): string | number | null {
  if (v === null || v === undefined || v === '') return null
  if (f.type === 'select') return f.options?.find((o) => o.value === v)?.label ?? String(v)
  if (f.type === 'bool') return v ? 'Có' : 'Không'
  return typeof v === 'number' ? v : String(v)
}

/** CSV một loại (Ao). Hồ sơ Market Research thêm cột Tổng /80 và Hạng theo bộ tiêu chí mới nhất. */
export function exportCsv(kind: IoKind, records: R[], opts: { huntSourceName?: (id: string) => string; mrTotal?: (r: R) => { total: number | null; rank: string } } = {}): string {
  const fields = IO_FIELDS[kind]
  if (kind === 'researchProfile') {
    const head = ['Mã', ...fields.map((f) => f.label), 'Tổng /80', 'Hạng']
    return toCsv([
      head,
      ...records.map((r) => {
        const t = opts.mrTotal?.(r) ?? { total: null, rank: '' }
        return [r.id, ...fields.map((f) => exportValue(f, f.key === 'sourceId' ? (opts.huntSourceName?.(r.sourceId) || r.sourceId) : r[f.key])), t.total, t.rank]
      }),
    ])
  }
  return toCsv([['Mã', ...fields.map((f) => f.label)], ...records.map((r) => [r.id, ...fields.map((f) => exportValue(f, r[f.key]))])])
}

export const exportFileName = (base: string, demo: boolean, ext: string) => `${base}${demo ? '-DEMO' : ''}.${ext}`
export function stamp(d = new Date()) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
}
export const safeFile = (s: string) => s.replace(/[\\/:*?"<>|]/g, '-').trim()

// ---------- nhập ----------

export const normHeader = (s: string) => norm(String(s)).replace(/[*:()]/g, ' ').replace(/\s+/g, ' ').trim()

export function mapHeader(h: unknown, fields: IoField[], kind: IoKind): string {
  const i = normHeader(String(h))
  if (!i) return ''
  const idNames = kind === 'customer' ? ['ma khach', 'ma khach hang'] : kind === 'contract' ? ['ma hop dong'] : kind === 'researchProfile' ? ['ma ho so', 'ma nghien cuu'] : ['ma lead']
  if (i === 'ma' || i === 'id' || idNames.includes(i)) return 'id'
  for (const f of fields) {
    if ([f.key.toLowerCase(), norm(f.label), ...(f.aliases ?? [])].map((s) => s.replace(/[*:()]/g, ' ').replace(/\s+/g, ' ').trim()).includes(i)) return f.key
  }
  for (const f of fields) if (norm(f.label).startsWith(i) || i.startsWith(norm(f.label))) return f.key
  return ['ma', 'id', 'ma khach', 'ma hop dong', 'ma lead', 'customerid', 'contractid', 'leadid'].includes(i) ? 'id' : ''
}

/** Tự tìm dòng tiêu đề (trong 10 dòng đầu) và ánh xạ cột (Wk). */
export function autoMap(rows: unknown[][], kind: IoKind) {
  const fields = IO_FIELDS[kind]
  let best = { headerRow: 0, mapping: [] as string[], hits: -1 }
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const mapping = rows[r].map((c) => mapHeader(String(c), fields, kind))
    const hits = mapping.filter(Boolean).length
    if (hits > best.hits) best = { headerRow: r, mapping, hits }
  }
  return { headerRow: best.headerRow, mapping: best.mapping }
}

export function guessKind(name: string, rows: unknown[][]): IoKind {
  const t = norm(name)
  if (t.includes('hop dong') || t.includes('contract')) return 'contract'
  if (t.includes('lead')) return 'lead'
  if (t.includes('market') || t.includes('nghien cuu')) return 'researchProfile'
  if (t.includes('khach') || t.includes('customer')) return 'customer'
  return IO_KINDS.map((k) => ({ k, n: autoMap(rows, k).mapping.filter(Boolean).length })).sort((a, b) => b.n - a.n)[0].k
}

function serialToDate(n: number) {
  return new Date(Math.round((n - 25569) * 86400 * 1000)).toISOString().slice(0, 10)
}

export function coerce(f: IoField, raw: unknown): { value: unknown; error: string } {
  const n = raw === null || raw === undefined ? '' : typeof raw === 'number' ? raw : String(raw).trim()
  if (n === '') {
    if (['int', 'number', 'money', 'score10'].includes(f.type)) return { value: null, error: '' }
    if (f.type === 'bool') return { value: false, error: '' }
    return { value: '', error: f.required ? `${f.label}: bắt buộc.` : '' }
  }
  switch (f.type) {
    case 'int':
    case 'number':
    case 'money':
    case 'score10': {
      const v = parseMoney(n as string | number)
      if (v === null) return { value: null, error: '' }
      if (Number.isNaN(v)) return { value: null, error: `${f.label}: "${n}" không phải số.` }
      if (f.min !== undefined && v < f.min) return { value: null, error: `${f.label}: không được nhỏ hơn ${f.min}.` }
      if (f.max !== undefined && v > f.max) return { value: null, error: `${f.label}: không được lớn hơn ${f.max}.` }
      if (f.type === 'int' && !Number.isInteger(v)) return { value: null, error: `${f.label}: phải là số nguyên.` }
      return { value: v, error: '' }
    }
    case 'date': {
      if (typeof n === 'number') return n > 2e4 && n < 8e4 ? { value: serialToDate(n), error: '' } : { value: '', error: `${f.label}: ngày không hợp lệ.` }
      const a = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(n)
      const b = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(n)
      const [y, m, d] = a ? [a[1], a[2], a[3]] : b ? [b[3], b[2], b[1]] : ['', '', '']
      if (!y) return { value: '', error: `${f.label}: "${n}" không phải ngày (dùng dd/mm/yyyy hoặc yyyy-mm-dd).` }
      const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
      const dt = new Date(`${iso}T00:00:00Z`)
      return Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso ? { value: '', error: `${f.label}: ngày ${n} không tồn tại.` } : { value: iso, error: '' }
    }
    case 'select': {
      const i = norm(String(n))
      const o = f.options?.find((x) => norm(x.value) === i || norm(x.label) === i)
      return o ? { value: o.value, error: '' } : { value: '', error: `${f.label}: "${n}" không nằm trong danh sách (${f.options?.map((x) => x.label).join(', ')}).` }
    }
    case 'bool': {
      const i = norm(String(n))
      if (['co', 'yes', 'true', '1', 'x', 'dong y'].includes(i)) return { value: true, error: '' }
      if (['khong', 'no', 'false', '0'].includes(i)) return { value: false, error: '' }
      return { value: false, error: `${f.label}: "${n}" — dùng Có/Không.` }
    }
    default:
      return { value: String(n), error: '' }
  }
}

/** Trùng khách (wc). */
export function customerDupes(c: { phone: string; fullName: string; landLocation: string }, all: R[]) {
  const out: { id: string; reason: string }[] = []
  const p = normPhone(c.phone)
  const n = norm(c.fullName)
  for (const a of all) {
    if (a.deletedAt) continue
    if (p && p.length >= 9 && normPhone(a.phone ?? '') === p) out.push({ id: a.id, reason: 'Trùng số điện thoại' })
    else if (n && norm(a.fullName ?? '') === n && norm(a.landLocation ?? '') === norm(c.landLocation)) out.push({ id: a.id, reason: 'Trùng họ tên + địa điểm doanh nghiệp' })
  }
  return out
}
const leadKeys = (l: { phone: string; email: string; name: string; area: string }) => {
  const k: string[] = []
  const p = normPhone(l.phone ?? '')
  if (p.length >= 9) k.push(`p:${p}`)
  if ((l.email ?? '').trim()) k.push(`e:${l.email.trim().toLowerCase()}`)
  if (!k.length && (l.name ?? '').trim() && (l.area ?? '').trim()) k.push(`n:${norm(l.name)}|${norm(l.area)}`)
  return k
}
export function leadDupe(l: { phone: string; email: string; name: string; area: string }, all: R[]): R | null {
  const keys = new Set(leadKeys(l))
  if (!keys.size) return null
  return [...all].filter((x) => !x.duplicateOf && !x.deletedAt).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).find((x) => leadKeys(x as never).some((k) => keys.has(k))) ?? null
}

export interface ImportRow {
  rowNum: number
  values: GrowthFields
  errors: string[]
  warnings: string[]
  existingId: string
  duplicateOf: string
  action: 'create' | 'update' | 'skip'
}

export interface ImportCtx {
  demo: boolean
  get: (kind: string, id: string) => R | undefined
  list: (kind: string) => R[]
}

function findCustomer(ctx: ImportCtx, t: string) {
  const n = t.trim()
  if (!n) return ''
  if (ctx.get('customer', n)) return n
  const i = norm(n)
  const m = ctx.list('customer').filter((a) => norm(a.anonymousName ?? '') === i || norm(a.fullName ?? '') === i)
  return m.length === 1 ? m[0].id : ''
}

/** Xem trước & kiểm tra (qT). */
export function buildPreview(ctx: ImportCtx, kind: IoKind, rows: unknown[][], headerRow: number, mapping: string[]): ImportRow[] {
  const fields = IO_FIELDS[kind]
  const out: ImportRow[] = []
  const seen = new Map<string, number>()
  for (let l = headerRow + 1; l < rows.length; l++) {
    const u = rows[l]
    if (!u || u.every((y) => String(y ?? '').trim() === '') || norm(String(u[0] ?? '')).startsWith('case gia lap') || norm(String(u[0] ?? '')).startsWith('vi du')) continue
    const c: GrowthFields = {}
    const errors: string[] = []
    const warnings: string[] = []
    let existingId = ''
    mapping.forEach((key, k) => {
      if (!key) return
      if (key === 'id') {
        existingId = String(u[k] ?? '').trim()
        return
      }
      const f = fields.find((x) => x.key === key)!
      const { value, error } = coerce(f, u[k])
      c[key] = value
      if (error) errors.push(error)
    })
    for (const f of fields.filter((x) => x.required)) if (!mapping.includes(f.key)) errors.push(`Thiếu cột bắt buộc: ${f.label}.`)
    let action: ImportRow['action'] = 'create'
    let dup = ''
    if (existingId) {
      const ex = ctx.get(kind, existingId)
      if (ex) {
        action = 'update'
        warnings.push(`Sẽ CẬP NHẬT bản ghi hiện có ${existingId} (các ô trống không ghi đè).`)
        if (ex.isDemo !== undefined && ex.isDemo !== ctx.demo) errors.push('Mã này thuộc chế độ dữ liệu khác (thật/demo).')
      } else warnings.push(`Mã ${existingId} chưa có — sẽ tạo mới với mã do hệ thống cấp.`)
    }
    if (kind === 'customer') {
      if (!String(c.fullName ?? '').trim() && !String(c.anonymousName ?? '').trim()) errors.push('Cần họ tên hoặc tên ẩn danh.')
      if (action === 'create') {
        const d = customerDupes({ phone: String(c.phone ?? ''), fullName: String(c.fullName ?? ''), landLocation: String(c.landLocation ?? '') }, ctx.list('customer'))
        if (d.length) {
          dup = d[0].id
          action = 'skip'
          warnings.push(`Có thể trùng ${d[0].id} (${d[0].reason}) — mặc định BỎ QUA.`)
        }
        const g = norm(`${c.fullName ?? ''}|${String(c.phone ?? '').replace(/\D/g, '')}`)
        if (g !== '|' && seen.has(g)) {
          if (!dup) dup = `dòng ${seen.get(g)}`
          action = 'skip'
          warnings.push(`Trùng với dòng ${seen.get(g)} trong cùng tệp — mặc định BỎ QUA.`)
        } else seen.set(g, l + 1)
      }
      if (c.phone && !c.phoneConsent) warnings.push("Có số điện thoại nhưng cột 'đồng ý lưu' chưa đánh dấu.")
    }
    if (kind === 'contract') {
      const raw = String(c.customerId ?? '')
      const id = findCustomer(ctx, raw)
      if (raw) id ? (c.customerId = id) : errors.push(`Không tìm thấy đúng một khách khớp "${raw}".`)
      else errors.push('Thiếu khách hàng (mã 10X-CUS-…, tên ẩn danh hoặc họ tên).')
      if (c.signedDesignFee === null || c.signedDesignFee === undefined) warnings.push('Chưa có phí tư vấn đã ký.')
      for (const g of ['directDesignCost', 'additionalServiceCost']) if (c[g] === null || c[g] === undefined) warnings.push(`Thiếu ${fields.find((w) => w.key === g)!.label} — đóng góp sẽ 'chưa đủ dữ liệu'.`)
    }
    if (kind === 'lead') {
      for (const [y, k] of [['campaignId', 'campaign'], ['channelId', 'channel'], ['contentId', 'content']] as const) {
        const g = String(c[y] ?? '')
        if (g && !ctx.get(k, g)) (warnings.push(`${y} "${g}" không tồn tại — để trống.`), (c[y] = ''))
      }
      if (action === 'create') {
        const d = leadDupe({ phone: String(c.phone ?? ''), email: String(c.email ?? ''), name: String(c.name ?? ''), area: String(c.area ?? '') }, ctx.list('lead'))
        if (d) {
          dup = d.id
          warnings.push(`Trùng lead ${d.id} — vẫn nhập nhưng đánh dấu trùng, không tính KPI.`)
        }
      }
    }
    if (kind === 'researchProfile') {
      const y = String(c.sourceId ?? '').trim()
      if (y) {
        const k = ctx.get('huntSource', y) ?? ctx.list('huntSource').find((g) => norm(g.name ?? '') === norm(y))
        if (k) c.sourceId = k.id
        else (warnings.push(`Nguồn săn "${y}" chưa có — để trống (thêm nguồn ở Bước 0 → Bản đồ săn).`), (c.sourceId = ''))
      }
      if (action === 'create') {
        const k = norm(String(c.displayName ?? ''))
        const g = ctx.list('researchProfile').find((w) => norm(w.displayName ?? '') === k || (!!c.profileLink && w.profileLink === c.profileLink))
        if (k && g) {
          dup = g.id
          action = 'skip'
          warnings.push(`Có thể trùng ${g.id} (${g.displayName}) — mặc định BỎ QUA.`)
        } else if (k && seen.has(k)) {
          dup = `dòng ${seen.get(k)}`
          action = 'skip'
          warnings.push(`Trùng với dòng ${seen.get(k)} trong cùng tệp — mặc định BỎ QUA.`)
        } else if (k) seen.set(k, l + 1)
      }
    }
    if (errors.length) action = 'skip'
    out.push({ rowNum: l + 1, values: c, errors, warnings, existingId, duplicateOf: dup, action })
  }
  return out
}

const nonEmpty = (o: GrowthFields) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined))

/** Thao tác ghi cho các dòng được nhập (XT): update chỉ ghi ô có giá trị; lead mới ở chặng "dang-ky". */
export function importOps(kind: IoKind, rows: ImportRow[], getExisting: (id: string) => R | undefined) {
  const ops: ({ op: 'create'; kind: IoKind; data: GrowthFields } | { op: 'save'; kind: IoKind; record: R })[] = []
  const rowOf: number[] = []
  for (const s of rows.filter((r) => r.action !== 'skip' && !r.errors.length)) {
    if (s.action === 'update' && s.existingId) {
      const cur = getExisting(s.existingId)
      if (!cur) continue
      ops.push({ op: 'save', kind, record: { ...cur, ...nonEmpty(s.values) } as R })
    } else {
      const data: GrowthFields = kind === 'researchProfile' ? nonEmpty(s.values) : { ...s.values }
      if (kind === 'lead') {
        data.duplicateOf = s.duplicateOf.startsWith('10X-') ? s.duplicateOf : ''
        data.stage = 'dang-ky'
      }
      ops.push({ op: 'create', kind, data })
    }
    rowOf.push(s.rowNum)
  }
  return { ops, rowOf }
}

export const importSummary = (name: string, created: number, updated: number, skipped: number, failed: number, backup: string) =>
  `Nhập ${name}: tạo ${created}, cập nhật ${updated}, bỏ qua ${skipped}, lỗi ${failed}. Sao lưu: ${backup}`

/** Đếm tệp JSON sao lưu so với kho hiện có (zk). */
export function backupInfo(backup: { records: { kind: string; record: R }[] }, has: (id: string) => boolean, demo: boolean) {
  const byKind: Record<string, number> = {}
  let existing = 0
  let wrongMode = 0
  for (const { kind, record } of backup.records) {
    byKind[kind] = (byKind[kind] ?? 0) + 1
    if (has(record.id)) existing++
    if (record.isDemo !== demo) wrongMode++
  }
  return { total: backup.records.length, existing, wrongMode, byKind }
}
export const nowStamp = () => `${today()}`
