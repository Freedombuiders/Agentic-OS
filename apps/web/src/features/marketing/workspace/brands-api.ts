import { useQuery } from '@tanstack/react-query'
import type { BrandAssetKind, BrandAssetsResponse, BrandPublishTargets, PublishRequest, PublishTarget } from '@aios/shared'
import { api } from '@/lib/api'

// /api/brands: đường đăng từng kênh, kho tài sản, nhật ký đăng (docs/BRAND-PUBLISHING.md).
export const brandsApi = {
  routes: () => api<{ routes: Record<string, PublishTarget> }>('/brands/routes').then((r) => r.routes),
  targets: (brandId: string) => api<BrandPublishTargets>(`/brands/${encodeURIComponent(brandId)}/targets`),
  assets: (brandId: string, kind?: BrandAssetKind) => api<BrandAssetsResponse>(`/brands/${encodeURIComponent(brandId)}/assets${kind ? `?kind=${kind}` : ''}`),
  log: (brandId: string) => api<{ requests: PublishRequest[] }>(`/brands/${encodeURIComponent(brandId)}/publish-log?limit=20`).then((r) => r.requests),
}

export const useChannelRoutes = () => useQuery({ queryKey: ['brands', 'routes'], queryFn: brandsApi.routes, staleTime: 30_000 })
export const useBrandAssets = (brandId: string | null) =>
  useQuery({ queryKey: ['brands', 'assets', brandId], queryFn: () => brandsApi.assets(brandId!), enabled: !!brandId })
export const usePublishLog = (brandId: string | null) =>
  useQuery({ queryKey: ['brands', 'log', brandId], queryFn: () => brandsApi.log(brandId!), enabled: !!brandId })

export const assetFileUrl = (brandId: string, path: string) => `/api/brands/${encodeURIComponent(brandId)}/asset-file?path=${encodeURIComponent(path)}`
