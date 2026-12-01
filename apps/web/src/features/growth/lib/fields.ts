// Định nghĩa trường form — cùng hình dạng với mảng trường trong plugin (key, label, type, section, guide…)
// để port nguyên các mảng trường từ main.js sang. Vẽ bằng <FieldForm> trong ui/field-form.tsx.
import type { GrowthKind } from '@aios/shared'

export type FieldType =
  | 'text' // một dòng
  | 'longtext' // nhiều dòng
  | 'int'
  | 'number'
  | 'money' // VND, gõ "150tr", "3 tỷ" đều được
  | 'date' // YYYY-MM-DD
  | 'datetime' // ISO
  | 'select' // options {value,label}, lưu value
  | 'choice' // chip chọn một trong choices, có "+ Khác…" gõ tay; lưu chuỗi
  | 'multichoice' // chip chọn nhiều, lưu chuỗi nối " + "
  | 'bool'
  | 'score' // 0–10
  | 'files' // mảng đường dẫn vault, tải lên Attachments/<mã>
  | 'ref' // mã bản ghi loại refKind
  | 'refs' // mảng mã bản ghi loại refKind

/** Hướng dẫn điền (Me() trong plugin). */
export interface FieldGuide {
  meaning?: string
  who?: string
  how?: string
  example?: string
  source?: string
  valid?: string
  warn?: string
}

export interface FieldOption {
  value: string
  label: string
}

export interface FieldDef {
  key: string
  label: string
  type: FieldType
  required?: boolean
  /** Hiện ở chế độ "cơ bản". */
  essential?: boolean
  section?: string
  hint?: string
  placeholder?: string
  options?: FieldOption[]
  choices?: string[]
  /** Gợi ý thêm các giá trị đã gõ ở bản ghi khác cùng loại. */
  choicesFromRecords?: boolean
  refKind?: GrowthKind
  min?: number
  max?: number
  /** int: hiện tuổi bên cạnh năm sinh. */
  showAge?: boolean
  accept?: string
  maxFiles?: number
  filePrefix?: string
  /** Chỉ hiện khi trường key có giá trị nằm trong oneOf (hoặc truthy). */
  showIf?: { key: string; oneOf?: unknown[]; truthy?: boolean }
  guide?: FieldGuide
  /** Tên cột thay thế khi nhập CSV/XLSX. */
  aliases?: string[]
  rows?: number
  /** Chiếm cả hàng trong lưới 2 cột. */
  wide?: boolean
}

export const guide = (
  meaning: string,
  who?: string,
  how?: string,
  example?: string,
  source?: string,
  valid?: string,
  warn?: string,
): FieldGuide => ({ meaning, who, how, example, source, valid, warn })

export function isVisible(f: FieldDef, rec: Record<string, unknown>): boolean {
  if (!f.showIf) return true
  const v = rec[f.showIf.key]
  if (f.showIf.oneOf) return f.showIf.oneOf.includes(v)
  if (f.showIf.truthy) return !!v
  return true
}

/** Giá trị coi là "đã điền". */
export function isFilled(v: unknown): boolean {
  if (v == null) return false
  if (typeof v === 'string') return v.trim() !== ''
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'number') return Number.isFinite(v)
  return true
}

/** % trường thiết yếu đã điền. */
export function completeness(fields: FieldDef[], rec: Record<string, unknown>): { filled: number; total: number; ratio: number } {
  const list = fields.filter((f) => f.essential && isVisible(f, rec))
  const filled = list.filter((f) => isFilled(rec[f.key])).length
  return { filled, total: list.length, ratio: list.length ? filled / list.length : 1 }
}

export function sectionsOf(fields: FieldDef[]): string[] {
  const out: string[] = []
  for (const f of fields) {
    const s = f.section ?? ''
    if (!out.includes(s)) out.push(s)
  }
  return out
}

/** Bảng nhãn từ danh sách lựa chọn {value: label}. */
export const optionsOf = (labels: Record<string, string>): FieldOption[] => Object.entries(labels).map(([value, label]) => ({ value, label }))
