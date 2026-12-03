import { Link } from 'react-router'
import { marketingI18n } from '@/i18n/marketing'
import { useInsightsStatus, platformName, fmtCompact } from './marketing-api'
import { PlatformBadge } from './post-ui'
import { PlatformAvatar } from './mkt-common'
import type { useChannelStrip } from './channel-api'

type Item = ReturnType<typeof useChannelStrip>['items'][number]

/** Dải kênh nằm ngang: avatar, tên, nền tảng, người theo dõi, trạng thái nối. Bấm để chọn kênh. */
export function ChannelStrip({ items, value, onChange }: { items: Item[]; value: string; onChange: (id: string) => void }) {
  const t = marketingI18n.useT()
  const ins = useInsightsStatus()
  const pages = new Map((ins.data?.pages ?? []).map((p) => [p.channelId, p.connected]))
  return (
    <div className="overflow-x-auto pb-1" role="radiogroup" aria-label={t('strip.chooseAria')}>
      <div className="flex w-max gap-2">
        {items.map(({ channel: c, followers }) => {
          const on = c.id === value
          const fbOff = c.platform === 'facebook' && pages.get(c.id) === false
          const isOk = c.status === 'active' && !fbOff
          const state = c.status !== 'active' ? t('strip.needsReconnect') : fbOff ? t('strip.composioNotLinked') : t('strip.connected')
          return (
            <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(c.id)}
              className={`flex w-52 shrink-0 items-center gap-2.5 rounded-[14px] border bg-card shadow-xs p-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? 'border-primary bg-tint ring-2 ring-primary/40' : ''}`}>
              <PlatformAvatar url={c.avatarUrl} name={c.label || c.name} size="size-9" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><span className="truncate text-sm font-medium">{c.label || c.name}</span></span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <PlatformBadge platform={c.platform} />
                  <span className="tabular-nums">{followers === null ? '—' : fmtCompact(followers)}</span>
                  <span className="truncate" title={platformName(c.platform)}>{c.platform === 'youtube' ? t('strip.subscribers') : t('strip.followers')}</span>
                </span>
                <span className={`mt-0.5 flex items-center gap-1 text-[11px] ${isOk ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400'}`}>
                  <span className={`size-1.5 rounded-full ${isOk ? 'bg-emerald-500' : 'bg-amber-500'}`} />{state}
                </span>
              </span>
            </button>
          )
        })}
        <Link to="/settings?tab=integrations" className="flex w-28 shrink-0 items-center justify-center rounded-[14px] border border-dashed p-2.5 text-center text-xs text-muted-foreground hover:bg-muted/50">{t('strip.connectChannel')}</Link>
      </div>
    </div>
  )
}
