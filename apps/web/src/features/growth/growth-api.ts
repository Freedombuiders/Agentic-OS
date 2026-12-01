// Dữ liệu 10X Growth OS: cả kho nạp một lần (giống plugin), sửa thì cập nhật bộ đệm ngay rồi ghi xuống vault.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  GROWTH_KINDS,
  GROWTH_REGISTRY,
  GROWTH_SETTINGS_DEFAULT,
  growthTitle,
  type GrowthAllResponse,
  type GrowthAuditEvent,
  type GrowthBackupFile,
  type GrowthFields,
  type GrowthKind,
  type GrowthRecord,
  type GrowthRestoreResult,
  type GrowthSettings,
} from '@aios/shared'
import { ApiError, api } from '@/lib/api'

export const ALL_KEY = ['growth', 'all'] as const
export const SETTINGS_KEY = ['growth', 'settings'] as const

export interface GrowthSettingsResponse {
  settings: GrowthSettings & { rootDir: string }
  root: string
  vaultRoot: string
}

export type BatchOp =
  | { op: 'create'; kind: GrowthKind; data?: GrowthFields; isDemo?: boolean; origin?: string; id?: string; ref?: string }
  | { op: 'save'; kind: GrowthKind; record: GrowthRecord; force?: boolean }
  | { op: 'delete'; kind: GrowthKind; id: string; reason?: string }
  | { op: 'restore'; kind: GrowthKind; id: string }
  | { op: 'purge'; kind: GrowthKind; id: string }

export interface BatchResult {
  op: string
  kind: GrowthKind
  record?: GrowthRecord
  id?: string
}

const json = (b: unknown): RequestInit => ({ body: JSON.stringify(b) })

export const growthApi = {
  all: () => api<GrowthAllResponse>('/growth/all'),
  init: () => api<GrowthAllResponse>('/growth/init', { method: 'POST' }),
  create: (kind: GrowthKind, data: GrowthFields = {}, opts: { isDemo?: boolean; origin?: string; summary?: string; id?: string } = {}) =>
    api<{ record: GrowthRecord }>(`/growth/records/${kind}`, { method: 'POST', ...json({ data, ...opts }) }).then((r) => r.record),
  save: (kind: GrowthKind, record: GrowthRecord, opts: { force?: boolean; summary?: string; action?: string } = {}) =>
    api<{ record: GrowthRecord }>(`/growth/records/${kind}/${encodeURIComponent(record.id)}`, { method: 'PUT', ...json({ record, ...opts }) }).then((r) => r.record),
  softDelete: (kind: GrowthKind, id: string, reason = '') =>
    api<{ record: GrowthRecord }>(`/growth/records/${kind}/${encodeURIComponent(id)}/delete`, { method: 'POST', ...json({ reason }) }).then((r) => r.record),
  restore: (kind: GrowthKind, id: string) =>
    api<{ record: GrowthRecord }>(`/growth/records/${kind}/${encodeURIComponent(id)}/restore`, { method: 'POST' }).then((r) => r.record),
  purge: (kind: GrowthKind, id: string) => api<{ ok: true }>(`/growth/records/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  batch: (ops: BatchOp[], summary?: string) => api<{ results: BatchResult[] }>('/growth/batch', { method: 'POST', ...json({ ops, summary }) }).then((r) => r.results),
  audit: (days = 14) => api<{ events: GrowthAuditEvent[] }>(`/growth/audit?days=${days}`).then((r) => r.events),
  logAudit: (ev: { action?: string; kind?: string; recordId?: string; summary: string; isDemo?: boolean }) =>
    api<{ ok: true }>('/growth/audit', { method: 'POST', ...json(ev) }),
  settings: () => api<GrowthSettingsResponse>('/growth/settings'),
  saveSettings: (patch: Partial<GrowthSettings & { rootDir: string }>) => api<GrowthSettingsResponse>('/growth/settings', { method: 'PUT', ...json(patch) }),
  snapshot: () => api<GrowthBackupFile>('/growth/snapshot'),
  backups: () => api<{ backups: string[] }>('/growth/backups').then((r) => r.backups),
  backup: (reason: string) => api<{ path: string }>('/growth/backups', { method: 'POST', ...json({ reason }) }).then((r) => r.path),
  readBackup: (name: string) => api<GrowthBackupFile>(`/growth/backups/${encodeURIComponent(name)}`),
  restoreBackup: (body: { name?: string; backup?: GrowthBackupFile; mode: 'merge' | 'replace'; demo?: boolean }) =>
    api<GrowthRestoreResult & { backupBefore: string }>('/growth/restore', { method: 'POST', ...json(body) }),
  /** Ghi tệp vào <gốc>/Exports hoặc <gốc>/Reports trong vault. */
  writeOutput: (path: string, content: string, base64 = false) =>
    api<{ path: string }>('/growth/output', { method: 'POST', ...json({ path, content, base64 }) }).then((r) => r.path),
  /** Mở tệp trong Obsidian (vaultPath) hoặc thư mục dữ liệu (không truyền). */
  open: (vaultPath?: string, folder = false) => api<{ ok: boolean }>('/growth/open', { method: 'POST', ...json({ path: vaultPath, folder }) }),
  upload: async (recordId: string, file: File, prefix = 'tep'): Promise<string> => {
    const fd = new FormData()
    fd.set('file', file)
    fd.set('recordId', recordId)
    fd.set('prefix', prefix)
    const res = await fetch('/api/growth/files', { method: 'POST', body: fd })
    const body = (await res.json().catch(() => null)) as { path?: string; error?: string } | null
    if (!res.ok || !body?.path) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`)
    return body.path
  },
}

/** URL xem tệp trong vault (ảnh đính kèm). */
export const fileUrl = (vaultPath: string) => `/api/growth/file?path=${encodeURIComponent(vaultPath)}`

// ---------- bộ đệm ----------

function putRecords(qc: QueryClient, items: { kind: GrowthKind; record: GrowthRecord }[], removeIds: string[] = []) {
  qc.setQueryData<GrowthAllResponse>(ALL_KEY, (prev) => {
    if (!prev) return prev
    const records = { ...prev.records }
    for (const { kind, record } of items) {
      const list = records[kind] ?? []
      const i = list.findIndex((r) => r.id === record.id)
      records[kind] = i >= 0 ? list.map((r, j) => (j === i ? record : r)) : [...list, record]
    }
    if (removeIds.length) for (const k of GROWTH_KINDS) records[k] = (records[k] ?? []).filter((r) => !removeIds.includes(r.id))
    return { ...prev, records }
  })
}

// patch nối đuôi theo từng bản ghi: lần sau đọc bộ đệm SAU khi lần trước lưu xong → không tự gây sửa chồng (409).
const patchQueue = new Map<string, Promise<unknown>>()
function enqueue<T>(id: string, job: () => Promise<T>): Promise<T> {
  const prev = patchQueue.get(id) ?? Promise.resolve()
  const next = prev.catch(() => undefined).then(job)
  patchQueue.set(id, next)
  void next.finally(() => patchQueue.get(id) === next && patchQueue.delete(id)).catch(() => undefined)
  return next
}

export function useGrowthAll() {
  return useQuery({ queryKey: ALL_KEY, queryFn: growthApi.all, refetchOnWindowFocus: true, staleTime: 5_000 })
}

export function useGrowthSettings() {
  const q = useQuery({ queryKey: SETTINGS_KEY, queryFn: growthApi.settings })
  return { ...q, settings: q.data?.settings ?? { ...GROWTH_SETTINGS_DEFAULT, rootDir: '' } }
}

export interface ListOpts {
  /** Lấy cả bản ghi đã xoá mềm. */
  deleted?: boolean
  /** Bỏ lọc demo/thật. */
  anyDemo?: boolean
}

export interface GrowthDb {
  raw: GrowthAllResponse
  /** Đang xem dữ liệu demo? (Cài đặt). Mọi danh sách mặc định chỉ lấy đúng loại dữ liệu này. */
  demo: boolean
  settings: GrowthSettings
  list: <K extends GrowthKind>(kind: K, opts?: ListOpts) => GrowthRecord[]
  get: (kind: GrowthKind, id: string | null | undefined) => GrowthRecord | undefined
  /** Tìm theo mã ở mọi loại. */
  find: (id: string | null | undefined) => { kind: GrowthKind; record: GrowthRecord } | undefined
  title: (kind: GrowthKind, rec: GrowthRecord | undefined | null) => string
  /** Bản ghi meta (trạng thái hệ thống, brief Market Research…). */
  meta: GrowthRecord | undefined
  readOnly: (id: string) => boolean
}

/** Kho đã nạp + hàm tra cứu. undefined khi đang nạp. */
export function useGrowthDb(): GrowthDb | undefined {
  const { data } = useGrowthAll()
  const { settings } = useGrowthSettings()
  return useMemo(() => {
    if (!data) return undefined
    const demo = !!settings.demoMode
    const index = new Map<string, { kind: GrowthKind; record: GrowthRecord }>()
    for (const k of GROWTH_KINDS) for (const r of data.records[k] ?? []) index.set(r.id, { kind: k, record: r })
    const ro = new Set(data.readOnlyIds)
    const meta = (data.records.meta ?? []).filter((r) => !r.deletedAt).sort((a, b) => a.id.localeCompare(b.id))[0]
    return {
      raw: data,
      demo,
      settings,
      list: (kind, opts = {}) =>
        (data.records[kind] ?? []).filter((r) => (opts.deleted || !r.deletedAt) && (opts.anyDemo || kind === 'meta' || r.isDemo === demo)),
      get: (_kind, id) => (id ? index.get(id)?.record : undefined),
      find: (id) => (id ? index.get(id) : undefined),
      title: (kind, rec) => (rec ? growthTitle(kind, rec) : ''),
      meta,
      readOnly: (id) => ro.has(id),
    } satisfies GrowthDb
  }, [data, settings])
}

/** Thao tác ghi; tự cập nhật bộ đệm và báo lỗi bằng toast (trừ khi quiet). */
export function useGrowthActions() {
  const qc = useQueryClient()
  const { settings } = useGrowthSettings()
  const demo = !!settings.demoMode
  const fail = (e: unknown) => {
    toast.error(e instanceof Error ? e.message : 'Lỗi không rõ.')
    throw e
  }
  return useMemo(
    () => ({
      demo,
      /** Tạo bản ghi (theo chế độ demo đang bật). */
      create: (kind: GrowthKind, data: GrowthFields = {}, opts: { summary?: string; origin?: string; isDemo?: boolean } = {}) =>
        growthApi
          .create(kind, data, { isDemo: opts.isDemo ?? demo, origin: opts.origin, summary: opts.summary })
          .then((record) => (putRecords(qc, [{ kind, record }]), record), fail),
      save: (kind: GrowthKind, record: GrowthRecord, opts: { force?: boolean; summary?: string; action?: string } = {}) =>
        growthApi.save(kind, record, opts).then((r) => (putRecords(qc, [{ kind, record: r }]), r), fail),
      /** Sửa vài trường dựa trên bản mới nhất trong bộ đệm. */
      /** patch có thể là hàm (bản mới nhất) → trường cần đổi; các lần gọi cùng bản ghi chạy lần lượt. */
      patch: (kind: GrowthKind, id: string, patch: GrowthFields | ((cur: GrowthRecord) => GrowthFields), opts: { summary?: string; action?: string } = {}) =>
        enqueue(id, () => {
          const cur = qc.getQueryData<GrowthAllResponse>(ALL_KEY)?.records[kind]?.find((r) => r.id === id)
          if (!cur) return Promise.reject(new Error('Không tìm thấy bản ghi.'))
          const p = typeof patch === 'function' ? patch(cur) : patch
          return growthApi.save(kind, { ...cur, ...p } as GrowthRecord, opts).then((r) => (putRecords(qc, [{ kind, record: r }]), r))
        }).catch(fail),
      softDelete: (kind: GrowthKind, id: string, reason = '') =>
        growthApi.softDelete(kind, id, reason).then((r) => (putRecords(qc, [{ kind, record: r }]), r), fail),
      restore: (kind: GrowthKind, id: string) => growthApi.restore(kind, id).then((r) => (putRecords(qc, [{ kind, record: r }]), r), fail),
      purge: (kind: GrowthKind, id: string) => growthApi.purge(kind, id).then(() => putRecords(qc, [], [id]), fail),
      /** Nhiều thao tác một lượt; create theo chế độ demo đang bật nếu không ghi rõ isDemo. */
      batch: (ops: BatchOp[], summary?: string) =>
        growthApi
          .batch(ops.map((o) => (o.op === 'create' && o.isDemo === undefined ? { ...o, isDemo: demo } : o)), summary)
          .then((res) => {
            putRecords(qc, res.filter((r) => r.record).map((r) => ({ kind: r.kind, record: r.record! })), res.filter((r) => r.op === 'purge').map((r) => r.id!))
            return res
          }, fail),
      log: (summary: string, extra: { action?: string; kind?: string; recordId?: string } = {}) =>
        growthApi.logAudit({ summary, isDemo: demo, ...extra }).catch(() => undefined),
      reload: () => qc.invalidateQueries({ queryKey: ALL_KEY }),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc, demo],
  )
}

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict'

/**
 * Sửa một bản ghi với tự lưu sau autosaveMs (mặc định 800ms như plugin).
 * Sửa chồng (plugin Obsidian hoặc tab khác đã lưu trước) → state "conflict", gọi resolve('reload' | 'overwrite').
 */
export function useRecordEditor(kind: GrowthKind, id: string | null | undefined, autosaveMs = 800) {
  const qc = useQueryClient()
  const db = useGrowthDb()
  const server = id ? db?.get(kind, id) : undefined
  const [draft, setDraft] = useState<GrowthRecord | undefined>(server)
  const [state, setState] = useState<SaveState>('idle')
  const base = useRef<GrowthRecord | undefined>(server)
  const draftRef = useRef<GrowthRecord | undefined>(server)
  const dirty = useRef(false)
  const saving = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Đổi bản ghi đang mở → nạp lại. Bản trên server đổi (lưu từ nơi khác) mà mình chưa sửa gì → lấy bản mới.
  useEffect(() => {
    if (!server) {
      base.current = draftRef.current = undefined
      setDraft(undefined)
      return
    }
    if (base.current?.id !== server.id || (!dirty.current && !saving.current && server.revision !== base.current?.revision)) {
      base.current = server
      draftRef.current = server
      dirty.current = false
      setDraft(server)
      setState('idle')
    }
  }, [server])

  const doSave = useCallback(
    async function save(force = false): Promise<void> {
      const d = draftRef.current
      const b = base.current
      if (!d || !b || saving.current) return
      clearTimeout(timer.current)
      saving.current = true
      dirty.current = false
      setState('saving')
      try {
        const saved = await growthApi.save(kind, { ...d, revision: b.revision }, { force })
        base.current = saved
        putRecords(qc, [{ kind, record: saved }])
        if (dirty.current) {
          // Sửa thêm trong lúc lưu: giữ phần sửa, lưu tiếp với revision mới.
          draftRef.current = { ...draftRef.current!, revision: saved.revision, updatedAt: saved.updatedAt }
          timer.current = setTimeout(() => void save(), autosaveMs)
          setState('dirty')
        } else {
          draftRef.current = saved
          setDraft(saved)
          setState('saved')
        }
      } catch (e) {
        dirty.current = true
        if (e instanceof ApiError && e.status === 409) {
          setState('conflict')
          toast.error('Bản ghi vừa được sửa ở nơi khác (Obsidian hoặc tab khác).', {
            description: 'Chọn “Tải bản mới” để bỏ phần đang sửa, hoặc “Ghi đè” để giữ phần của bạn (bản kia được chép vào Backups/conflicts).',
            duration: 15_000,
          })
        } else {
          setState('error')
          toast.error(e instanceof Error ? e.message : 'Không lưu được.')
        }
      } finally {
        saving.current = false
      }
    },
    [kind, qc, autosaveMs],
  )

  const set = useCallback(
    (patch: GrowthFields | ((r: GrowthRecord) => GrowthFields)) => {
      const cur = draftRef.current
      if (!cur) return
      const p = typeof patch === 'function' ? patch(cur) : patch
      const next = { ...cur, ...p } as GrowthRecord
      draftRef.current = next
      dirty.current = true
      setDraft(next)
      setState('dirty')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void doSave(), autosaveMs)
    },
    [doSave, autosaveMs],
  )

  // Rời màn/đổi bản ghi: lưu nốt.
  useEffect(
    () => () => {
      if (dirty.current) void doSave()
      clearTimeout(timer.current)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id],
  )

  const resolve = useCallback(
    async (how: 'reload' | 'overwrite') => {
      if (how === 'overwrite') return doSave(true)
      dirty.current = false
      await qc.invalidateQueries({ queryKey: ALL_KEY })
      const fresh = qc.getQueryData<GrowthAllResponse>(ALL_KEY)?.records[kind]?.find((r) => r.id === id)
      base.current = fresh
      draftRef.current = fresh
      setDraft(fresh)
      setState('idle')
    },
    [doSave, qc, kind, id],
  )

  return {
    record: draft,
    state,
    set,
    flush: () => doSave(),
    resolve,
    readOnly: !!(id && db?.readOnly(id)),
    label: GROWTH_REGISTRY[kind].label,
  }
}
