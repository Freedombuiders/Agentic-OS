// Mẫu trả lời nhanh mà agent đọc được: mẫu của từng page giao cho agent (đồng bộ từ Pancake + mẫu tạo trong AIOS)
// và mẫu dùng chung mọi page. Đúng như agent nhận qua GET /api/hooks/agent/quick-replies?account=<page>.
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ImageIcon, RefreshCw, Search } from 'lucide-react'
import type { CareAgent } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { careAgentsI18n } from '@/i18n/care-agents'
import { intlLocale, useLocale } from '@/lib/i18n'
import { usePancakeMutations, usePancakePages, useQuickReplies } from './care-api'

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

export function AgentQuickRepliesTab({ agent }: { agent: CareAgent }) {
  const t = careAgentsI18n.useT()
  const locale = useLocale()
  const pages = usePancakePages()
  const m = usePancakeMutations()
  const [picked, setPicked] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const account = picked ?? agent.accountIds[0] ?? null
  const list = useQuickReplies(account)
  const all = useMemo(() => list.data?.quickReplies ?? [], [list.data])
  const page = pages.data?.pages.find((p) => p.accountId === account)
  const labelOf = (id: string) => pages.data?.pages.find((p) => p.accountId === id)?.label ?? id
  const items = useMemo(() => {
    if (!q.trim()) return all
    const want = fold(q.trim())
    return all.filter((r) => fold(`${r.shortcut} ${r.topic} ${r.text}`).includes(want))
  }, [all, q])
  const counts = useMemo(() => {
    return { pancake: all.filter((r) => r.source === 'pancake').length, local: all.filter((r) => r.source === 'local' && r.accountId).length, shared: all.filter((r) => !r.accountId).length }
  }, [all])

  if (!agent.accountIds.length) return <p className="pt-2 text-sm text-muted-foreground">{t('qr.noPages')}</p>
  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-muted-foreground">{t('qr.hint')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={account ?? ''} onValueChange={setPicked}>
          <SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
          <SelectContent>{agent.accountIds.map((id) => <SelectItem key={id} value={id}>{labelOf(id)}</SelectItem>)}</SelectContent>
        </Select>
        {page ? (
          <>
            <span className="text-xs text-muted-foreground">
              {page.metaSyncedAt ? t('qr.syncedAt', { at: new Date(page.metaSyncedAt).toLocaleString(intlLocale(locale), { dateStyle: 'short', timeStyle: 'short' }) }) : t('qr.neverSynced')}
            </span>
            <Button size="sm" variant="outline" disabled={m.syncMeta.isPending} onClick={() => m.syncMeta.mutate(page.accountId, { onSuccess: () => { toast.success(t('qr.synced')); void list.refetch() }, onError: (e) => toast.error(e.message) })}>
              <RefreshCw className={m.syncMeta.isPending ? 'animate-spin' : undefined} />{t('qr.sync')}
            </Button>
          </>
        ) : null}
      </div>
      {page?.metaError ? <p className="text-sm text-destructive">{page.metaError}</p> : null}
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge variant="secondary">{t('qr.countPancake', { n: counts.pancake })}</Badge>
        <Badge variant="secondary">{t('qr.countLocal', { n: counts.local })}</Badge>
        <Badge variant="secondary">{t('qr.countShared', { n: counts.shared })}</Badge>
      </div>
      {!list.isLoading && !all.length ? <p className="text-sm text-amber-700 dark:text-amber-400">{t('qr.empty')}</p> : null}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('qr.search')} />
      </div>
      <div className="divide-y rounded-md border">
        {items.map((r) => {
          const imgs = r.parts.reduce((n, p) => n + p.images.length, 0)
          return (
            <div key={r.id} className="space-y-1 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <code className="text-sm font-medium">/{r.shortcut || '—'}</code>
                <Badge variant="outline" className="text-[11px]">{!r.accountId ? t('qr.srcShared') : r.source === 'pancake' ? t('qr.srcPancake') : t('qr.srcLocal')}</Badge>
                {r.topic ? <span className="text-xs text-muted-foreground">{r.topic}</span> : null}
                {imgs ? <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground"><ImageIcon className="size-3.5" />{imgs}</span> : null}
              </div>
              <p className="line-clamp-3 whitespace-pre-wrap text-[13px] text-muted-foreground">{r.text}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
