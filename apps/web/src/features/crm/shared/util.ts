// Tiện ích nhỏ dùng chung trong khối CRM "khách".
import type { CrmLifecycle } from '@aios/shared'
import { crmI18n } from '@/i18n/crm'

/** ISO → giá trị cho <input type="datetime-local"> (giờ máy). */
export function toLocalInput(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date()
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/** Giá trị datetime-local → ISO. */
export function fromLocalInput(v: string): string {
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
}

export const LIFECYCLE_TONE: Record<CrmLifecycle, string> = {
  lead: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  'tiem-nang': 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'khach-hang': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'khach-cu': 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  ngung: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : crmI18n.t('common.unknownError')
}
