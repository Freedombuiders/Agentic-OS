// Bộ lọc phạm vi dùng chung cho các màn Marketing: brand / kênh / người phụ trách, lưu trên địa chỉ trang (?brand=&channel=&owner=)
// để gửi link cho người khác vẫn mở đúng phạm vi. Màn nào cần lọc thì gọi useScope() và truyền giá trị cho API hoặc lọc phía client.
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { ChannelOverview } from '@aios/shared'
import { useChannels } from '@/features/channels/channels-api'
import { createI18n } from '@/lib/i18n'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const scopeI18n = createI18n({
  'scope.label': { en: 'Working on', vi: 'Đang xem' },
  'scope.allBrands': { en: 'All brands', vi: 'Mọi thương hiệu' },
  'scope.allChannels': { en: 'All channels', vi: 'Mọi kênh' },
  'scope.everyone': { en: 'Everyone', vi: 'Mọi người' },
  'scope.brand': { en: 'Brand', vi: 'Thương hiệu' },
  'scope.channel': { en: 'Channel', vi: 'Kênh' },
  'scope.owner': { en: 'Owner', vi: 'Phụ trách' },
})

const ALL = '__all'

export interface Scope {
  brandId: string | null
  channelId: string | null
  ownerId: string | null
}

export function useScope(): Scope & { setScope: (p: Partial<Scope>) => void; matches: (c: Pick<ChannelOverview, 'brandId' | 'channel' | 'profile'>) => boolean } {
  const [params, setParams] = useSearchParams()
  const brandId = params.get('brand')
  const channelId = params.get('channel')
  const ownerId = params.get('owner')
  return useMemo(() => ({
    brandId, channelId, ownerId,
    setScope: (p: Partial<Scope>) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev)
        const put = (k: string, v: string | null | undefined) => (v ? next.set(k, v) : next.delete(k))
        if ('brandId' in p) { put('brand', p.brandId); if (p.brandId !== brandId) next.delete('channel') }
        if ('channelId' in p) put('channel', p.channelId)
        if ('ownerId' in p) put('owner', p.ownerId)
        return next
      }, { replace: true })
    },
    /** Kênh có thuộc phạm vi đang chọn không. */
    matches: (c) => (!brandId || c.brandId === brandId) && (!channelId || c.channel.id === channelId) && (!ownerId || c.profile.ownerId === ownerId),
  }), [brandId, channelId, ownerId, setParams])
}

/** Tập id kênh thuộc phạm vi đang chọn; null = không lọc (mọi kênh). */
export function useScopedChannelIds(): Set<string> | null {
  const scope = useScope()
  const { data } = useChannels()
  return useMemo(() => {
    if (!scope.brandId && !scope.channelId && !scope.ownerId) return null
    return new Set((data?.channels ?? []).filter(scope.matches).map((c) => c.channel.id))
  }, [data, scope])
}

/** Thanh "Đang xem: Brand ▾ Kênh ▾ Phụ trách ▾". hide: bỏ bớt ô không cần ở màn đó. */
export function ScopeBar({ hide = [], className = '' }: { hide?: Array<'brand' | 'channel' | 'owner'>; className?: string }) {
  const t = scopeI18n.useT()
  const scope = useScope()
  const { data } = useChannels()
  const brands = data?.brands ?? []
  const channels = (data?.channels ?? []).filter((c) => !scope.brandId || c.brandId === scope.brandId)
  const people = data?.people ?? []
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-xs font-medium text-muted-foreground">{t('scope.label')}</span>
      {!hide.includes('brand') && (
        <Select value={scope.brandId ?? ALL} onValueChange={(v) => scope.setScope({ brandId: v === ALL ? null : v })}>
          <SelectTrigger size="sm" className="min-w-40" aria-label={t('scope.brand')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('scope.allBrands')}</SelectItem>
            {brands.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {!hide.includes('channel') && (
        <Select value={scope.channelId ?? ALL} onValueChange={(v) => scope.setScope({ channelId: v === ALL ? null : v })}>
          <SelectTrigger size="sm" className="min-w-44" aria-label={t('scope.channel')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('scope.allChannels')}</SelectItem>
            {channels.map((c) => <SelectItem key={c.channel.id} value={c.channel.id}>{c.channel.name} · {c.channel.platform}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {!hide.includes('owner') && (
        <Select value={scope.ownerId ?? ALL} onValueChange={(v) => scope.setScope({ ownerId: v === ALL ? null : v })}>
          <SelectTrigger size="sm" className="min-w-36" aria-label={t('scope.owner')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('scope.everyone')}</SelectItem>
            {people.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </div>
  )
}
