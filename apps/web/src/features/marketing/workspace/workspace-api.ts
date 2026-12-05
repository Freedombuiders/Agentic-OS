import { useQuery } from '@tanstack/react-query'
import type { BrainRef, MarketingBrand, MarketingPersona, MarketingWorkspace, VideoBrief, VideoBriefInput, VideoContext, VideoSelection, WorkspaceVoiceCatalog } from '@aios/shared'
import { api } from '@/lib/api'
import { marketingI18n } from '@/i18n/marketing'

export interface BrandSuggestion { positioning?: string; audience?: string; voice?: string; cta?: string; pillars?: string[]; lastDabs?: string[]; keepEnglish?: string[] }
const base = '/marketing/workspace'
const body = (value: unknown) => JSON.stringify(value)
export const workspaceKey = ['marketing-workspace'] as const
export const workspaceVoicesKey = (apiBaseUrl = '') => ['marketing-workspace-voices', apiBaseUrl] as const
export const workspaceApi = {
  get: () => api<{ workspace: MarketingWorkspace; canImportTony: boolean }>(base),
  voices: (apiBaseUrl?: string) => api<WorkspaceVoiceCatalog>(`${base}/voices${apiBaseUrl ? `?apiBaseUrl=${encodeURIComponent(apiBaseUrl)}` : ''}`),
  storage: (folderId: string) => api<{ workspace: MarketingWorkspace }>(`${base}/storage`, { method: 'PUT', body: body({ folderId }) }),
  saveBrand: (w: Pick<MarketingWorkspace, 'folderId' | 'hash'>, brand: MarketingBrand, create: boolean) =>
    api<{ workspace: MarketingWorkspace }>(`${base}/brands${create ? '' : `/${brand.id}`}`, { method: create ? 'POST' : 'PUT', body: body({ folderId: w.folderId, expectHash: w.hash, brand }) }),
  deleteBrand: (w: Pick<MarketingWorkspace, 'folderId' | 'hash'>, id: string) =>
    api<{ workspace: MarketingWorkspace }>(`${base}/brands/${encodeURIComponent(id)}`, { method: 'DELETE', body: body({ folderId: w.folderId, expectHash: w.hash }) }),
  savePersona: (w: Pick<MarketingWorkspace, 'folderId' | 'hash'>, persona: MarketingPersona, create: boolean) =>
    api<{ workspace: MarketingWorkspace }>(`${base}/personas${create ? '' : `/${persona.id}`}`, { method: create ? 'POST' : 'PUT', body: body({ folderId: w.folderId, expectHash: w.hash, persona }) }),
  importTony: (w: MarketingWorkspace) => api<{ workspace: MarketingWorkspace; added: string[] }>(`${base}/import-tony`, { method: 'POST', body: body({ folderId: w.folderId, expectHash: w.hash }) }),
  context: (selection: VideoSelection) => api<{ context: VideoContext }>(`${base}/video/context`, { method: 'POST', body: body(selection) }).then((r) => r.context),
  createBrief: (input: VideoBriefInput) => api<{ item: VideoBrief }>(`${base}/video/briefs`, { method: 'POST', body: body(input) }).then((r) => r.item),
  briefs: (folderId: string, brandId?: string) => api<{ items: Omit<VideoBrief, 'input' | 'context' | 'script'>[] }>(`${base}/video/briefs?folderId=${encodeURIComponent(folderId)}${brandId ? `&brandId=${encodeURIComponent(brandId)}` : ''}`).then((r) => r.items),
  brief: (folderId: string, id: string) => api<{ item: VideoBrief }>(`${base}/video/briefs/${id}?folderId=${encodeURIComponent(folderId)}`).then((r) => r.item),
  toContent: (item: VideoBrief) => api<{ item: { id: string }; created: boolean }>(`${base}/video/briefs/${item.id}/content`, { method: 'POST', body: body({ folderId: item.folderId, expectHash: item.hash }) }),
  voiceSample: (brand: MarketingBrand) => api<{ text: string; mix: { feelings: number; facts: number; fun: number } | null }>(`${base}/brands/${brand.id}/voice-sample`, { method: 'POST', body: body({ brand }) }),
  suggest: (folderId: string, brand: MarketingBrand) => api<{ suggestion: BrandSuggestion; fields: string[] }>(`${base}/brands/${brand.id}/suggest`, { method: 'POST', body: body({ folderId, brand }) }),
  saveVieneuKey: (apiKey: string | null) => api<{ hasKey: boolean }>(`${base}/vieneu-key`, { method: 'PUT', body: body({ apiKey }) }),
  /** Trả về blob âm thanh để phát thử; lỗi trả JSON {error}. */
  async previewVoice(input: { provider: 'vieneu' | 'vieneu-local'; voiceId: string; apiBaseUrl?: string; model?: string }): Promise<Blob> {
    const r = await fetch(`/api${base}/voices/preview`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body(input) })
    if (!r.ok) {
      const data = await r.json().catch(() => ({})) as { error?: string }
      throw new Error(data.error ?? marketingI18n.t('ws.previewError'))
    }
    return r.blob()
  },
  async upload(folderId: string, file: File): Promise<BrainRef> {
    const form = new FormData()
    form.set('folderId', folderId); form.set('file', file)
    const r = await fetch(`/api${base}/asset`, { method: 'POST', body: form })
    const data = await r.json() as { ref: BrainRef; error?: string }
    if (!r.ok) throw new Error(data.error ?? marketingI18n.t('ws.uploadError'))
    return data.ref
  },
}
export const useMarketingWorkspace = () => useQuery({ queryKey: workspaceKey, queryFn: workspaceApi.get })
export const useWorkspaceVoices = (apiBaseUrl?: string) =>
  useQuery({ queryKey: workspaceVoicesKey(apiBaseUrl ?? ''), queryFn: () => workspaceApi.voices(apiBaseUrl), staleTime: 30_000 })
export const assetUrl = (ref: BrainRef) => `/api${base}/asset?folderId=${encodeURIComponent(ref.folderId)}&path=${encodeURIComponent(ref.path)}`
export const noteUrl = (folder: string, path: string) => `/brain?folder=${encodeURIComponent(folder)}&note=${encodeURIComponent(path)}`
export const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
