// Gọi /api/ke-toan/* + hook react-query. Ghi xong thì làm mới cả nhánh ['ke-toan'].
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  AgentTask,
  KtAsk,
  KtForecast,
  KtImport,
  KtImportCommit,
  KtImportPreview,
  KtImportResult,
  KtOverview,
  KtPayable,
  KtReceivables,
  KtRecurring,
  KtRecurringInput,
  KtReminder,
  KtReminderInput,
  KtReminderStatus,
  KtRisk,
  KtSettings,
  KtTeamMember,
  KtTransaction,
  KtTransactionInput,
  KtTransactionList,
  KtTransactionPatch,
  KtTransactionQuery,
} from '@aios/shared'
import { keToanI18n, type KeToanKey } from '@/i18n/ke-toan'
import { ApiError, api } from '@/lib/api'

const B = '/accounting'
const qs = (p: Record<string, string | number | undefined | null>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}
const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : keToanI18n.t('api.errorGeneric'))

export const useKtSettings = () => useQuery({ queryKey: ['ke-toan', 'settings'], queryFn: () => api<KtSettings>(`${B}/settings`) })
export const useKtOverview = (month: string) => useQuery({ queryKey: ['ke-toan', 'overview', month], queryFn: () => api<KtOverview>(`${B}/overview${qs({ month })}`) })
export const useKtForecast = () => useQuery({ queryKey: ['ke-toan', 'forecast'], queryFn: () => api<KtForecast>(`${B}/forecast`) })
export const useKtRisks = () => useQuery({ queryKey: ['ke-toan', 'risks'], queryFn: () => api<KtRisk[]>(`${B}/risks`) })
export const useKtReceivables = () => useQuery({ queryKey: ['ke-toan', 'receivables'], queryFn: () => api<KtReceivables>(`${B}/receivables`) })
export const useKtPayables = (days = 30) => useQuery({ queryKey: ['ke-toan', 'payables', days], queryFn: () => api<KtPayable[]>(`${B}/payables${qs({ days })}`) })
export const useKtTransactions = (query: Partial<KtTransactionQuery>) =>
  useQuery({ queryKey: ['ke-toan', 'transactions', query], queryFn: () => api<KtTransactionList>(`${B}/transactions${qs(query)}`), placeholderData: (p) => p })
export const useKtRecurring = () => useQuery({ queryKey: ['ke-toan', 'recurring'], queryFn: () => api<KtRecurring[]>(`${B}/recurring`) })
export const useKtImports = () => useQuery({ queryKey: ['ke-toan', 'imports'], queryFn: () => api<KtImport[]>(`${B}/imports`) })
export const useKtReminders = (status?: KtReminderStatus) => useQuery({ queryKey: ['ke-toan', 'reminders', status ?? 'all'], queryFn: () => api<KtReminder[]>(`${B}/reminders${qs({ status })}`) })
export const useKtTeam = () => useQuery({ queryKey: ['ke-toan', 'team'], queryFn: () => api<KtTeamMember[]>(`${B}/team`), refetchInterval: 20000 })

/** Mutation chung: làm mới ['ke-toan'], báo lỗi bằng toast. */
function useKtMutation<V, R>(fn: (v: V) => Promise<R>, ok?: KeToanKey | ((r: R) => string | null)) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['ke-toan'] })
      const m = typeof ok === 'function' ? ok(r) : ok ? keToanI18n.t(ok) : null
      if (m) toast.success(m)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
}

export const useSaveSettings = () => useKtMutation((s: KtSettings) => api<KtSettings>(`${B}/settings`, send('PUT', s)), 'api.toast.settingsSaved')
export const useAddTransaction = () => useKtMutation((i: KtTransactionInput) => api<KtTransaction>(`${B}/transactions`, send('POST', i)), 'api.toast.entryAdded')
export const usePatchTransaction = () => useKtMutation((v: { id: number; patch: KtTransactionPatch }) => api<KtTransaction>(`${B}/transactions/${v.id}`, send('PATCH', v.patch)))
export const useDeleteTransaction = () => useKtMutation((id: number) => api<unknown>(`${B}/transactions/${id}`, send('DELETE')), 'api.toast.entryDeleted')
export const useAddRecurring = () => useKtMutation((i: KtRecurringInput) => api<KtRecurring>(`${B}/recurring`, send('POST', i)), 'api.toast.recurringAdded')
export const usePatchRecurring = () => useKtMutation((v: { id: number; patch: Partial<KtRecurringInput> }) => api<KtRecurring>(`${B}/recurring/${v.id}`, send('PATCH', v.patch)))
export const useDeleteRecurring = () => useKtMutation((id: number) => api<unknown>(`${B}/recurring/${id}`, send('DELETE')), 'api.toast.recurringDeleted')
export const useCommitImport = () => useKtMutation((c: KtImportCommit) => api<KtImportResult>(`${B}/imports/commit`, send('POST', c)))
export const useDeleteImport = () => useKtMutation((id: number) => api<unknown>(`${B}/imports/${id}`, send('DELETE')), 'api.toast.importDeleted')
export const useAddReminder = () => useKtMutation((i: KtReminderInput) => api<KtReminder>(`${B}/reminders`, send('POST', i)), 'api.toast.reminderDraftSaved')
export const useSendReminder = () =>
  useKtMutation((id: number) => api<unknown>(`${B}/reminders/${id}/send-to-care`, send('POST')), 'api.toast.sentToCare')
export const useDiscardReminder = () => useKtMutation((id: number) => api<unknown>(`${B}/reminders/${id}/discard`, send('POST')), 'api.toast.draftSkipped')
export const useAsk = () => useKtMutation((a: KtAsk) => api<AgentTask>(`${B}/ask`, send('POST', a)), 'api.toast.taskAssigned')

/** Tải file lên để xem trước (multipart; `api` chỉ gửi JSON nên dùng fetch). */
export async function previewImport(file: File, opts: { sheet?: string; headerRow?: number } = {}): Promise<KtImportPreview> {
  const fd = new FormData()
  fd.append('file', file)
  const res = await fetch(`/api${B}/imports/preview${qs({ sheet: opts.sheet, headerRow: opts.headerRow })}`, { method: 'POST', body: fd })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
  }
  return (await res.json()) as KtImportPreview
}

export const chatUrl = (botId: string, thread: string | null): string => {
  const q = new URLSearchParams({ bot: botId })
  if (thread) q.set('thread', thread)
  return `/genbot?${q.toString()}`
}
