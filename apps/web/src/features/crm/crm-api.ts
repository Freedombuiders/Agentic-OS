// Gọi /api/crm/* + hook react-query. Mọi màn CRM dùng file này; ghi xong thì làm mới cả nhánh ['crm'].
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  CRM_SETTINGS_DEFAULT,
  type CrmActivity,
  type CrmActivityInput,
  type CrmCompany,
  type CrmCompanyDetail,
  type CrmCompanyInput,
  type CrmContact,
  type CrmContactDetail,
  type CrmContactInput,
  type CrmContract,
  type CrmContractInput,
  type CrmDeal,
  type CrmDealInput,
  type CrmImport10xResult,
  type CrmImportResult,
  type CrmList,
  type CrmPancakeContact,
  type CrmPancakeConversation,
  type CrmPancakeLinkInput,
  type CrmPancakeStatus,
  type CrmSettings,
  type CrmStats,
  type CrmTask,
  type CrmTaskInput,
} from '@aios/shared'
import { api } from '@/lib/api'
import { crmI18n } from '@/i18n/crm'

const qs = (p: Record<string, string | number | boolean | null | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '' && v !== false) q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}
const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })

export interface ContactQuery {
  q?: string
  lifecycle?: string
  owner?: string
  tag?: string
  source?: string
  pancake?: boolean
  companyId?: number
  deleted?: boolean
  sort?: 'updated' | 'name' | 'created' | 'lastActivity'
  limit?: number
  offset?: number
}
export interface CompanyQuery {
  q?: string
  owner?: string
  tag?: string
  deleted?: boolean
  limit?: number
  offset?: number
}
export interface DealQuery {
  q?: string
  stage?: string
  owner?: string
  contactId?: number
  companyId?: number
  status?: 'open' | 'won' | 'lost' | 'all'
  deleted?: boolean
}
export interface ContractQuery {
  q?: string
  status?: string
  contactId?: number
  companyId?: number
  overdue?: boolean
  deleted?: boolean
}
export interface ActivityQuery {
  contactId?: number
  companyId?: number
  dealId?: number
  contractId?: number
  type?: string
  limit?: number
  before?: string
}
export interface TaskQuery {
  scope?: 'open' | 'overdue' | 'today' | 'upcoming' | 'done' | 'all'
  owner?: string
  contactId?: number
  dealId?: number
  companyId?: number
}

export type CrmExportKind = 'contacts' | 'companies' | 'deals' | 'contracts' | 'payments' | 'tasks'
export type CrmImportKind = 'contacts' | 'companies' | 'deals' | 'contracts'

export const crmApi = {
  settings: () => api<CrmSettings>('/crm/settings'),
  saveSettings: (s: Partial<CrmSettings>) => api<CrmSettings>('/crm/settings', json('PUT', s)),
  stats: (p: { from?: string; to?: string } = {}) => api<CrmStats>(`/crm/stats${qs(p)}`),

  contacts: (p: ContactQuery = {}) => api<CrmList<CrmContact>>(`/crm/contacts${qs({ ...p })}`),
  contact: (id: number) => api<CrmContactDetail>(`/crm/contacts/${id}`),
  createContact: (b: CrmContactInput) => api<CrmContact>('/crm/contacts', json('POST', b)),
  updateContact: (id: number, b: CrmContactInput) => api<CrmContact>(`/crm/contacts/${id}`, json('PATCH', b)),
  deleteContact: (id: number) => api<{ ok: true }>(`/crm/contacts/${id}`, json('DELETE')),
  restoreContact: (id: number) => api<CrmContact>(`/crm/contacts/${id}/restore`, json('POST')),
  mergeContacts: (keepId: number, mergeId: number) => api<CrmContact>('/crm/contacts/merge', json('POST', { keepId, mergeId })),
  duplicates: (p: { phone?: string; email?: string; excludeId?: number }) => api<CrmContact[]>(`/crm/contacts/duplicates${qs(p)}`),
  addLink: (id: number, b: { channel: string; accountId?: string; peerId: string }) => api<{ ok: true }>(`/crm/contacts/${id}/links`, json('POST', b)),
  removeLink: (id: number, b: { channel: string; accountId?: string; peerId: string }) => api<{ ok: true }>(`/crm/contacts/${id}/links`, json('DELETE', b)),
  pancakeStatus: (careId: number) => api<CrmPancakeStatus>(`/crm/pancake/conversations/${careId}`),
  searchPancake: (q: string) => api<CrmPancakeConversation[]>(`/crm/pancake/conversations${qs({ q })}`),
  linkPancake: (careId: number, b: CrmPancakeLinkInput) => api<CrmPancakeContact>(`/crm/pancake/conversations/${careId}/link`, json('POST', b)),

  companies: (p: CompanyQuery = {}) => api<CrmList<CrmCompany>>(`/crm/companies${qs({ ...p })}`),
  company: (id: number) => api<CrmCompanyDetail>(`/crm/companies/${id}`),
  createCompany: (b: CrmCompanyInput) => api<CrmCompany>('/crm/companies', json('POST', b)),
  updateCompany: (id: number, b: CrmCompanyInput) => api<CrmCompany>(`/crm/companies/${id}`, json('PATCH', b)),
  deleteCompany: (id: number) => api<{ ok: true }>(`/crm/companies/${id}`, json('DELETE')),
  restoreCompany: (id: number) => api<CrmCompany>(`/crm/companies/${id}/restore`, json('POST')),

  deals: (p: DealQuery = {}) => api<CrmList<CrmDeal>>(`/crm/deals${qs({ ...p })}`),
  deal: (id: number) => api<CrmDeal>(`/crm/deals/${id}`),
  createDeal: (b: CrmDealInput) => api<CrmDeal>('/crm/deals', json('POST', b)),
  updateDeal: (id: number, b: CrmDealInput) => api<CrmDeal>(`/crm/deals/${id}`, json('PATCH', b)),
  deleteDeal: (id: number) => api<{ ok: true }>(`/crm/deals/${id}`, json('DELETE')),
  restoreDeal: (id: number) => api<CrmDeal>(`/crm/deals/${id}/restore`, json('POST')),

  contracts: (p: ContractQuery = {}) => api<CrmList<CrmContract>>(`/crm/contracts${qs({ ...p })}`),
  contract: (id: number) => api<CrmContract>(`/crm/contracts/${id}`),
  createContract: (b: CrmContractInput) => api<CrmContract>('/crm/contracts', json('POST', b)),
  updateContract: (id: number, b: CrmContractInput) => api<CrmContract>(`/crm/contracts/${id}`, json('PATCH', b)),
  deleteContract: (id: number) => api<{ ok: true }>(`/crm/contracts/${id}`, json('DELETE')),
  restoreContract: (id: number) => api<CrmContract>(`/crm/contracts/${id}/restore`, json('POST')),
  /** Ghi nhận collected một đợt (paidVnd mặc định = số phải thu). */
  payPayment: (paymentId: number, b: { paidAt?: string; paidVnd?: number | null } = {}) => api<CrmContract>(`/crm/payments/${paymentId}/pay`, json('POST', b)),
  unpayPayment: (paymentId: number) => api<CrmContract>(`/crm/payments/${paymentId}/unpay`, json('POST')),

  activities: (p: ActivityQuery = {}) => api<CrmActivity[]>(`/crm/activities${qs({ ...p })}`),
  createActivity: (b: CrmActivityInput) => api<CrmActivity>('/crm/activities', json('POST', b)),
  updateActivity: (id: number, b: CrmActivityInput) => api<CrmActivity>(`/crm/activities/${id}`, json('PATCH', b)),
  deleteActivity: (id: number) => api<{ ok: true }>(`/crm/activities/${id}`, json('DELETE')),

  tasks: (p: TaskQuery = {}) => api<CrmTask[]>(`/crm/tasks${qs({ ...p })}`),
  createTask: (b: CrmTaskInput) => api<CrmTask>('/crm/tasks', json('POST', b)),
  updateTask: (id: number, b: CrmTaskInput) => api<CrmTask>(`/crm/tasks/${id}`, json('PATCH', b)),
  deleteTask: (id: number) => api<{ ok: true }>(`/crm/tasks/${id}`, json('DELETE')),

  /** URL tải CSV (UTF-8 có BOM, mở được bằng Excel). */
  exportUrl: (kind: CrmExportKind) => `/api/crm/export/${kind}.csv`,
  /** rows: mỗi dòng đã ánh xạ sang tên trường (camelCase của loại đó). */
  importRows: (kind: CrmImportKind, rows: Record<string, string>[], mode: 'skip' | 'update' = 'skip') =>
    api<CrmImportResult>(`/crm/import/${kind}`, json('POST', { rows, mode })),
  import10x: (dir: string) => api<CrmImport10xResult>('/crm/import/10x', json('POST', { dir })),
}

// ---------- hook ----------

export const CRM_KEY = ['crm'] as const

export function useCrmSettings() {
  const q = useQuery({ queryKey: [...CRM_KEY, 'settings'], queryFn: crmApi.settings, staleTime: 60_000 })
  return { ...q, settings: q.data ?? CRM_SETTINGS_DEFAULT }
}

export const useCrmStats = (p: { from?: string; to?: string } = {}) => useQuery({ queryKey: [...CRM_KEY, 'stats', p], queryFn: () => crmApi.stats(p) })
export const useContacts = (p: ContactQuery = {}) => useQuery({ queryKey: [...CRM_KEY, 'contacts', p], queryFn: () => crmApi.contacts(p) })
export const useContact = (id: number | null | undefined) =>
  useQuery({
    queryKey: [...CRM_KEY, 'contact', id], queryFn: () => crmApi.contact(id!), enabled: !!id,
    // Thẻ và người phụ trách có thể vừa thay đổi ở Chăm sóc.
    refetchOnMount: (q) => q.state.data?.links.some((l) => l.channel === 'pancake') ? 'always' : true,
  })
export const useCompanies = (p: CompanyQuery = {}) => useQuery({ queryKey: [...CRM_KEY, 'companies', p], queryFn: () => crmApi.companies(p) })
export const useCompany = (id: number | null | undefined) =>
  useQuery({ queryKey: [...CRM_KEY, 'company', id], queryFn: () => crmApi.company(id!), enabled: !!id })
export const useDeals = (p: DealQuery = {}) => useQuery({ queryKey: [...CRM_KEY, 'deals', p], queryFn: () => crmApi.deals(p) })
export const useContracts = (p: ContractQuery = {}) => useQuery({ queryKey: [...CRM_KEY, 'contracts', p], queryFn: () => crmApi.contracts(p) })
export const useActivities = (p: ActivityQuery = {}, enabled = true) =>
  useQuery({ queryKey: [...CRM_KEY, 'activities', p], queryFn: () => crmApi.activities(p), enabled })
export const useTasks = (p: TaskQuery = {}) => useQuery({ queryKey: [...CRM_KEY, 'tasks', p], queryFn: () => crmApi.tasks(p) })

/**
 * Bọc một thao tác ghi: báo lỗi bằng toast, xong thì làm mới mọi query CRM.
 * const save = useCrmMutation(crmApi.updateContact); save.mutate([id, patch])
 */
export function useCrmMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>, opts: { success?: string } = {}) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: A) => fn(...args),
    onSuccess: () => {
      if (opts.success) toast.success(opts.success)
      void qc.invalidateQueries({ queryKey: CRM_KEY })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : crmI18n.t('common.unknownError')),
  })
}

export function useInvalidateCrm() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: CRM_KEY })
}
