import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { CreateProductRequest, ProductCoverJob, Product, ProductKnowledgeResponse, ProductListResponse } from '@aios/shared'
import { productsI18n } from '@/i18n/products'
import { ApiError, api } from '@/lib/api'
import { getLocale, intlLocale, type Locale } from '@/lib/i18n'

export const productsApi = {
  list: () => api<ProductListResponse>('/products'),
  knowledge: () => api<ProductKnowledgeResponse>('/products/knowledge'),
  get: (slug: string) => api<{ product: Product }>(`/products/${encodeURIComponent(slug)}`).then((r) => r.product),
  create: (body: CreateProductRequest) =>
    api<{ product: Product }>('/products', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.product),
  save: (slug: string, raw: string) =>
    api<{ product: Product }>(`/products/${encodeURIComponent(slug)}`, { method: 'PUT', body: JSON.stringify({ raw }) }).then((r) => r.product),
  coverJob: (slug: string) => api<{ job: ProductCoverJob }>(`/products/${encodeURIComponent(slug)}/cover`).then((r) => r.job),
  startCover: (slug: string, ghiChu?: string) =>
    api<{ job: ProductCoverJob }>(`/products/${encodeURIComponent(slug)}/cover`, { method: 'POST', body: JSON.stringify(ghiChu ? { ghiChu } : {}) }).then((r) => r.job),
  /** Gắn sản phẩm vào brand (khoá `brand` trong frontmatter); null = bỏ gắn. */
  setBrand: (slug: string, brandId: string | null) =>
    api<{ product: Product }>(`/products/${encodeURIComponent(slug)}/brand`, { method: 'PUT', body: JSON.stringify({ brandId }) }).then((r) => r.product),
  open: (slug?: string) => api<{ ok: true }>('/products/open', { method: 'POST', body: JSON.stringify({ slug }) }),
}

export const errMsg = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : productsI18n.t('products.errorGeneric'))

export const productKeys = {
  all: ['products'] as const,
  list: ['products', 'list'] as const,
  one: (slug: string) => ['products', 'one', slug] as const,
  knowledge: ['products', 'knowledge'] as const,
  cover: (slug: string) => ['products', 'cover', slug] as const,
}

export function useProducts() {
  return useQuery({ queryKey: productKeys.list, queryFn: productsApi.list, refetchOnWindowFocus: 'always' })
}

export function useProduct(slug: string | null) {
  return useQuery({
    queryKey: productKeys.one(slug ?? ''),
    queryFn: () => productsApi.get(slug as string),
    enabled: !!slug,
    refetchOnWindowFocus: 'always',
  })
}

export function useKnowledge(enabled: boolean) {
  return useQuery({ queryKey: productKeys.knowledge, queryFn: productsApi.knowledge, enabled, staleTime: 0 })
}

/**
 * Trạng thái tạo ảnh bìa của một sản phẩm. Chỉ hỏi server khi đã bắt đầu trong phiên này
 * (cache đang 'running') hoặc khi `always` (khung chi tiết mở ra, để thấy việc đang chạy sẵn).
 * Chuyển sang xong/lỗi được xử lý ngay trong queryFn nên chỉ báo một lần dù nhiều nơi dùng hook.
 */
export function useCoverJob(slug: string | null, always = false) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: productKeys.cover(slug ?? ''),
    queryFn: async () => {
      const key = productKeys.cover(slug as string)
      const was = qc.getQueryData<ProductCoverJob>(key)?.status
      const job = await productsApi.coverJob(slug as string)
      if (was === 'running' && job.status === 'done') {
        toast.success(productsI18n.t('products.coverReady'))
        void qc.invalidateQueries({ queryKey: productKeys.list })
        void qc.invalidateQueries({ queryKey: productKeys.one(slug as string) })
      } else if (was === 'running' && job.status === 'error') {
        toast.error(job.error ?? productsI18n.t('products.coverError'))
      }
      return job
    },
    enabled: (q) => !!slug && (always || q.state.data?.status === 'running'),
    refetchInterval: (q) => (q.state.data?.status === 'running' ? 2000 : false),
    refetchOnWindowFocus: false,
    staleTime: 0,
  })
}

export function useStartCover() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ slug, ghiChu }: { slug: string; ghiChu?: string }) => productsApi.startCover(slug, ghiChu),
    onSuccess: (job, { slug }) => { qc.setQueryData(productKeys.cover(slug), job) },
    onError: (e) => toast.error(errMsg(e)),
  })
}

export const discountPct = (gia: number | null, giaGoc: number | null) =>
  gia !== null && giaGoc !== null && giaGoc > gia ? Math.round((1 - gia / giaGoc) * 100) : 0

export const fmtVnd = (n: number | null, locale: Locale = getLocale()) =>
  n === null ? '—' : `${new Intl.NumberFormat(intlLocale(locale)).format(n)}đ`

/** Giá theo tiền tệ của sản phẩm (frontmatter `tien_te`). */
export const fmtPrice = (n: number | null, currency: string = 'VND', locale: Locale = getLocale()) =>
  n === null ? '—' : currency === 'VND' ? fmtVnd(n, locale) : new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency }).format(n)
