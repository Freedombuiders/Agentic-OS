// Gọi /api/daily-ops/* + hook react-query. Ghi xong thì làm mới cả nhánh ['daily-ops'].
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { DopsBlocker, DopsCalSettings, DopsDay, DopsEvent, DopsEventCreate, DopsGoogleStatus, DopsOverview, DopsPrepItem, DopsResendResult, DopsSendLog, DopsSettings, DopsStaff, DopsStaffCreate, DopsStaffPatch, DopsTelegramStatus, DopsWeek } from '@aios/shared'
import { dailyOpsI18n } from '@/i18n/daily-ops'
import { api } from '@/lib/api'

const B = '/daily-ops'
const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : dailyOpsI18n.t('api.error'))

export const useDopsOverview = (date?: string) =>
  useQuery({ queryKey: ['daily-ops', 'overview', date ?? 'today'], queryFn: () => api<DopsOverview>(`${B}/overview${date ? `?date=${date}` : ''}`), refetchInterval: 30_000 })
export const useDopsWeek = (start?: string) =>
  useQuery({ queryKey: ['daily-ops', 'week', start ?? 'this'], queryFn: () => api<DopsWeek>(`${B}/week${start ? `?start=${start}` : ''}`) })
export const useDopsBlockers = (status?: 'open') =>
  useQuery({ queryKey: ['daily-ops', 'blockers', status ?? 'all'], queryFn: () => api<DopsBlocker[]>(`${B}/blockers${status ? `?status=${status}` : ''}`), refetchInterval: 30_000 })
export const useDopsStaff = () => useQuery({ queryKey: ['daily-ops', 'staff'], queryFn: () => api<DopsStaff[]>(`${B}/staff`) })
export const useDopsDay = (staffId: string | null, date: string) =>
  useQuery({ queryKey: ['daily-ops', 'day', staffId, date], queryFn: () => api<DopsDay | null>(`${B}/day/${staffId}/${date}`), enabled: !!staffId })
export const useDopsSettings = () => useQuery({ queryKey: ['daily-ops', 'settings'], queryFn: () => api<DopsSettings>(`${B}/settings`) })
export const useDopsTelegram = () => useQuery({ queryKey: ['daily-ops', 'telegram'], queryFn: () => api<DopsTelegramStatus>(`${B}/telegram`), refetchInterval: 15_000 })

function useDopsMutation<V, R>(fn: (v: V) => Promise<R>, ok?: string | ((r: R) => string | null)) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['daily-ops'] })
      const m = typeof ok === 'function' ? ok(r) : ok ?? null
      if (m) toast.success(m)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
}

export const useResolveBlocker = () => useDopsMutation((v: { id: number; note: string }) => api<DopsBlocker>(`${B}/blockers/${v.id}/resolve`, send('POST', { note: v.note })))
export const useCreateStaff = () => useDopsMutation((v: DopsStaffCreate) => api<DopsStaff>(`${B}/staff`, send('POST', v)), dailyOpsI18n.t('settings.saved'))
export const usePatchStaff = () => useDopsMutation((v: { id: string; patch: DopsStaffPatch }) => api<DopsStaff>(`${B}/staff/${v.id}`, send('PATCH', v.patch)))
export const useNewCode = () => useDopsMutation((id: string) => api<DopsStaff>(`${B}/staff/${id}/link-code`, send('POST')))
export const useUnlink = () => useDopsMutation((id: string) => api<DopsStaff>(`${B}/staff/${id}/unlink`, send('POST')))
export const useSaveDopsSettings = () => useDopsMutation((s: DopsSettings) => api<DopsSettings>(`${B}/settings`, send('PUT', s)), dailyOpsI18n.t('settings.saved'))
export const useSaveToken = () => useDopsMutation((token: string) => api<DopsTelegramStatus>(`${B}/telegram`, send('PUT', { token })))
export const useRemoveToken = () => useDopsMutation(() => api<DopsTelegramStatus>(`${B}/telegram`, send('DELETE')))
export const useTestToken = () => useDopsMutation(() => api<{ ok: boolean; username: string | null; error?: string }>(`${B}/telegram/test`, send('POST')), (r) => (r.ok ? `@${r.username}` : null))
export const useSendNow = () =>
  useDopsMutation((kind: 'morning' | 'evening') => api<{ sent: number }>(`${B}/send-now`, send('POST', { kind })), (r) => dailyOpsI18n.t('settings.sent', { n: r.sent }))

// ---------- lịch chung ----------
export const useDopsEvents = (from?: string, to?: string) =>
  useQuery({ queryKey: ['daily-ops', 'events', from ?? 'today', to ?? ''], queryFn: () => api<DopsEvent[]>(`${B}/calendar/events?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) })}`), refetchInterval: 60_000 })
export const useCalSettings = () => useQuery({ queryKey: ['daily-ops', 'cal-settings'], queryFn: () => api<DopsCalSettings>(`${B}/calendar/settings`) })
export const useGoogleStatus = () => useQuery({ queryKey: ['daily-ops', 'google'], queryFn: () => api<DopsGoogleStatus>(`${B}/google`), refetchInterval: 30_000 })

export const useCreateEvent = () => useDopsMutation((v: DopsEventCreate) => api<DopsEvent>(`${B}/calendar/events`, send('POST', v)), dailyOpsI18n.t('cal.created'))
export const useCancelEvent = () => useDopsMutation((id: number) => api<DopsEvent>(`${B}/calendar/events/${id}`, send('DELETE')), dailyOpsI18n.t('cal.cancelled'))
export const useResendEvent = () =>
  useDopsMutation(
    (v: { id: number; telegram: boolean; email: boolean }) => api<DopsResendResult>(`${B}/calendar/events/${v.id}/resend`, send('POST', { telegram: v.telegram, email: v.email })),
    (r) => {
      const t = dailyOpsI18n.t
      const parts = [t('cal.resend.done', { n: r.sent })]
      if (r.failed.length) parts.push(t('cal.resend.failed', { n: r.failed.length }))
      if (r.unlinked.length) parts.push(t('cal.resend.unlinked', { n: r.unlinked.length }))
      if (r.email === 'queued') parts.push(t('cal.resend.email'))
      if (r.email === 'no-google') parts.push(t('cal.resend.noGoogle'))
      return parts.join(' · ')
    },
  )
export const useEventLog = (id: number, enabled: boolean) =>
  useQuery({ queryKey: ['daily-ops', 'event-log', id], queryFn: () => api<DopsSendLog[]>(`${B}/calendar/events/${id}/log`), enabled })
export const useAddPrep = () => useDopsMutation((v: { eventId: number; label: string; ownerId: string | null }) => api<DopsPrepItem>(`${B}/calendar/events/${v.eventId}/prep`, send('POST', { label: v.label, ownerId: v.ownerId })))
export const useTogglePrep = () => useDopsMutation((v: { id: number; done: boolean }) => api<DopsPrepItem>(`${B}/calendar/prep/${v.id}`, send('PATCH', { done: v.done })))
export const useDeletePrep = () => useDopsMutation((id: number) => api<{ ok: boolean }>(`${B}/calendar/prep/${id}`, send('DELETE')))
export const useSaveCalSettings = () => useDopsMutation((s: DopsCalSettings) => api<DopsCalSettings>(`${B}/calendar/settings`, send('PUT', s)), dailyOpsI18n.t('settings.saved'))
export const useSaveGoogleClient = () => useDopsMutation((v: { clientId: string; clientSecret: string }) => api<DopsGoogleStatus>(`${B}/google/client`, send('PUT', v)), dailyOpsI18n.t('settings.saved'))
export const useGoogleAuth = () =>
  useMutation({
    mutationFn: () => api<{ url: string }>(`${B}/google/auth`, send('POST', { origin: window.location.origin })),
    onSuccess: (r) => {
      window.location.href = r.url
    },
    onError: (e) => toast.error(errMsg(e)),
  })
export const useGoogleDisconnect = () => useDopsMutation(() => api<DopsGoogleStatus>(`${B}/google`, send('DELETE')))
export const useGoogleSync = () => useDopsMutation(() => api<{ pushed: number; pulled: number }>(`${B}/google/sync`, send('POST')), (r) => dailyOpsI18n.t('google.synced', { p: r.pushed, q: r.pulled }))
export const useGoogleShare = () =>
  useDopsMutation(() => api<{ added: string[]; failed: string[] }>(`${B}/google/share`, send('POST')), (r) => dailyOpsI18n.t('google.shared', { n: r.added.length, f: r.failed.length }))
