import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  BrainBotAccess, BrainBotAccessInput, BrainChanged, BrainFile, BrainFileSave, BrainFolderInput, BrainFolderPatch, BrainFolderView,
  BrainGraph, BrainHit, BrainNoteInfo, BrainTreeNode, BrainUsage, DirListing,
} from '@aios/shared'
import { api } from '@/lib/api'
import { intlLocale, type Locale } from '@/lib/i18n'
import { brainI18n } from '@/i18n/brain'

const e = encodeURIComponent
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })
const put = (body: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body) })

export const brainApi = {
  folders: () => api<{ items: BrainFolderView[] }>('/brain/folders').then((r) => r.items),
  createFolder: (b: BrainFolderInput) => api<BrainFolderView>('/brain/folders', post(b)),
  updateFolder: (id: string, b: BrainFolderPatch) => api<BrainFolderView>(`/brain/folders/${e(id)}`, put(b)),
  deleteFolder: (id: string) => api<{ ok: true }>(`/brain/folders/${e(id)}`, { method: 'DELETE' }),
  dirs: (path?: string) => api<DirListing>(`/brain/dirs${path ? `?path=${e(path)}` : ''}`),
  tree: (folder: string) => api<{ items: BrainTreeNode[] }>(`/brain/tree?folder=${e(folder)}`).then((r) => r.items),
  file: (folder: string, path: string) => api<BrainFile>(`/brain/file?folder=${e(folder)}&path=${e(path)}`),
  saveFile: (b: BrainFileSave) => api<BrainFile>('/brain/file', put(b)),
  search: (q: string, folders: string[], limit = 30) =>
    api<{ items: BrainHit[] }>(`/brain/search?q=${e(q)}&folders=${e(folders.join(','))}&limit=${limit}`).then((r) => r.items),
  graph: (folder: string) => api<BrainGraph>(`/brain/graph?folder=${e(folder)}`),
  usage: (day: string, folder: string) => api<BrainUsage>(`/brain/usage?day=${e(day)}&folder=${e(folder)}`),
  noteInfo: (folder: string, path: string) => api<BrainNoteInfo>(`/brain/note-info?folder=${e(folder)}&path=${e(path)}`),
  revert: (folder: string, path: string, hash: string) => api<BrainFile>('/brain/revert', post({ folder, path, hash })),
  reindex: (folderId?: string, full?: boolean) => api<{ indexed: number; removed: number }>('/brain/reindex', post({ folderId, full })),
  access: () => api<{ items: BrainBotAccess[] }>('/brain/access').then((r) => r.items),
  setAccess: (botId: string, b: BrainBotAccessInput) => api<BrainBotAccess>(`/brain/access/${e(botId)}`, put(b)),
}

export const brainKeys = {
  folders: ['brain', 'folders'] as const,
  tree: (f: string) => ['brain', 'tree', f] as const,
  file: (f: string, p: string) => ['brain', 'file', f, p] as const,
  graph: (f: string) => ['brain', 'graph', f] as const,
  noteInfo: (f: string, p: string) => ['brain', 'note-info', f, p] as const,
  access: ['brain', 'access'] as const,
}

export const today = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const useFolders = () => useQuery({ queryKey: brainKeys.folders, queryFn: brainApi.folders })
export const useTree = (folder: string | null) =>
  useQuery({ queryKey: brainKeys.tree(folder ?? ''), queryFn: () => brainApi.tree(folder!), enabled: !!folder })
export const useFile = (folder: string | null, path: string | null) =>
  useQuery({ queryKey: brainKeys.file(folder ?? '', path ?? ''), queryFn: () => brainApi.file(folder!, path!), enabled: !!folder && !!path, retry: false })
export const useGraph = (folder: string | null) =>
  useQuery({ queryKey: brainKeys.graph(folder ?? ''), queryFn: () => brainApi.graph(folder!), enabled: !!folder })
export const useUsage = (folder: string | null, enabled = true) =>
  useQuery({ queryKey: ['brain', 'usage', folder ?? '', today()], queryFn: () => brainApi.usage(today(), folder!), enabled: !!folder && enabled })
export const useNoteInfo = (folder: string | null, path: string | null) =>
  useQuery({ queryKey: brainKeys.noteInfo(folder ?? '', path ?? ''), queryFn: () => brainApi.noteInfo(folder!, path!), enabled: !!folder && !!path, retry: false })
export const useAccess = () => useQuery({ queryKey: brainKeys.access, queryFn: brainApi.access })

export function useSearch(q: string, folders: string[]) {
  const text = q.trim()
  return useQuery({
    queryKey: ['brain', 'search', text, folders.join(',')],
    queryFn: () => brainApi.search(text, folders),
    enabled: text.length >= 2 && folders.length > 0,
  })
}

/** Mở EventSource tới /api/brain/events; khi ghi chú đổi thì làm mới cây, ghi chú, đồ thị, thông tin ghi chú. */
export function useBrainEvents() {
  const qc = useQueryClient()
  useEffect(() => {
    if (typeof EventSource === 'undefined') return
    const es = new EventSource('/api/brain/events')
    const onChanged = (ev: MessageEvent<string>) => {
      let c: BrainChanged
      try {
        c = JSON.parse(ev.data) as BrainChanged
      } catch {
        return
      }
      void qc.invalidateQueries({ queryKey: brainKeys.tree(c.folderId) })
      void qc.invalidateQueries({ queryKey: brainKeys.graph(c.folderId) })
      void qc.invalidateQueries({ queryKey: brainKeys.folders })
      for (const p of c.paths) {
        void qc.invalidateQueries({ queryKey: brainKeys.file(c.folderId, p) })
        void qc.invalidateQueries({ queryKey: brainKeys.noteInfo(c.folderId, p) })
      }
      if (c.paths.length === 0) {
        void qc.invalidateQueries({ queryKey: ['brain', 'file', c.folderId] })
        void qc.invalidateQueries({ queryKey: ['brain', 'note-info', c.folderId] })
      }
    }
    es.addEventListener('changed', onChanged as EventListener)
    return () => es.close()
  }, [qc])
}

export function useSaveFile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: brainApi.saveFile,
    onSuccess: (f) => {
      qc.setQueryData(brainKeys.file(f.folder, f.path), f)
      void qc.invalidateQueries({ queryKey: brainKeys.tree(f.folder) })
      void qc.invalidateQueries({ queryKey: brainKeys.graph(f.folder) })
      void qc.invalidateQueries({ queryKey: brainKeys.noteInfo(f.folder, f.path) })
    },
  })
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : brainI18n.t('common.somethingWrong'))
export const fmtDateTime = (iso: string, locale?: Locale) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' })
}
