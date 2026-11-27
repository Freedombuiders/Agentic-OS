// The YouTube and Instagram cards of Mạng xã hội › Tổng quan (provided to marketing as 'social.overviewCards').
// Each card shows only its own platform's numbers; nothing is compared across platforms.
import { Link } from 'wouter-preact';
import { useFetch } from '@/lib/useFetch';
import { fmtPct } from '@modules/marketing/web/lib/fbstudio';
import { PILL, Stat } from '@modules/marketing/web/components/social/ChannelCards';
import { PLATFORM_LABEL, fmtCount, socialPath, stateTone, type ChannelCardDto, type OverviewDto } from '@modules/social/web/lib/social';

const CARD = 'rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 flex flex-col gap-2.5 no-underline text-[var(--color-text)] hover:bg-[var(--color-elevated)]';

function stats(c: ChannelCardDto) {
  const a = c.account;
  if (c.platform === 'youtube') {
    return [
      { v: fmtCount(a?.followers), l: 'Đăng ký' },
      { v: fmtCount(a?.views), l: 'Lượt xem' },
      { v: fmtCount(a?.posts), l: 'Video' },
    ];
  }
  return [
    { v: fmtCount(a?.followers), l: 'Theo dõi' },
    { v: fmtCount(a?.posts), l: 'Bài viết' },
    c.erMedian === null ? { v: '–', l: 'Chưa có reach' } : { v: fmtPct(c.erMedian), l: 'ER trung vị' },
  ];
}

function Card({ c }: { c: ChannelCardDto }) {
  const tone = stateTone(c.state);
  const linked = !!c.account;
  const name = c.account ? `${c.label} · ${c.account.handle || c.account.displayName}` : c.label;
  return (
    <Link href={socialPath(c.platform)} class={`${CARD} ${linked ? '' : 'border-dashed'}`}>
      <span class="flex items-center gap-2">
        <span class="flex-1 min-w-0 truncate font-semibold text-[15px]">{name}</span>
        <span class={PILL} style={{ background: tone.bg, color: tone.fg }}>{c.stateText}</span>
      </span>
      {linked && (
        <span class="grid grid-cols-3 gap-2">
          {stats(c).map((s) => <Stat key={s.l} value={s.v} label={s.l} />)}
        </span>
      )}
      {c.state !== 'connected' && <span class="text-[12px] text-[var(--color-text-muted)]">{c.help}</span>}
      {c.state === 'connected' && !c.account?.lastSyncAt && <span class="text-[12px] text-[var(--color-text-muted)]">Chưa lấy số liệu. Mở trang {c.label} và bấm “Lấy số liệu mới”.</span>}
    </Link>
  );
}

/** Two cards (YouTube, Instagram) as children of marketing's channel grid. */
export function SocialOverviewCards({ days }: { days: number }) {
  const { data, error } = useFetch<OverviewDto>(`/api/m/social/overview?days=${days}`);
  if (!data) {
    return (
      <>
        {(['youtube', 'instagram'] as const).map((p) => (
          <div key={p} class={`${CARD} border-dashed`}>
            <span class="font-semibold text-[15px]">{PLATFORM_LABEL[p]}</span>
            <span class="text-[12px] text-[var(--color-text-muted)]">{error ? 'Chưa đọc được số liệu của module Mạng xã hội.' : 'Đang tải…'}</span>
          </div>
        ))}
      </>
    );
  }
  return <>{data.channels.map((c) => <Card key={c.platform} c={c} />)}</>;
}
