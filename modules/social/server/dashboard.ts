// Read models of the social screens. Every comparison stays inside one platform and one milestone: a post is only
// compared with the same channel's posts measured at the same age. YouTube has no reach, so it has no ER: its
// er stays null ("không biết") and the screens use views and a views-based rate, labelled as such.
import { SOCIAL_PLATFORMS, type SocialPlatform } from '../../_lib/social-stats/index.js';
import type { PostRow, Social, StatRow } from './service.js';
import { FIXED_MILESTONES, type ChannelPageDto, type KpiDto, type Milestone, type OverviewDto, type PostRowDto } from './types.js';

const DAY = 86400;
export const RANGES = [7, 28, 90];

export function clampDays(v: unknown): number {
  const n = Math.round(Number(v));
  return RANGES.includes(n) ? n : 28;
}

export function parseMilestone(v: unknown): Milestone {
  return (FIXED_MILESTONES as readonly string[]).includes(String(v)) ? (String(v) as Milestone) : 'latest';
}

const sum = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};

/** (likes + comments) ÷ views × 100, null without views. Not ER: YouTube has no reach. */
export function viewRateOf(s: Pick<StatRow, 'views' | 'likes' | 'comments'> | undefined): number | null {
  if (!s || s.views === null || s.views <= 0) return null;
  const i = sum([s.likes, s.comments]);
  return i === null ? null : (i / s.views) * 100;
}

function postsOf(social: Social, accountId: string): PostRow[] {
  return social.db.prepare('SELECT * FROM social_posts WHERE account_id = ? ORDER BY published_at DESC').all(accountId) as PostRow[];
}

function statsOf(social: Social, accountId: string): Map<number, Map<string, StatRow>> {
  const rows = social.db.prepare(
    'SELECT s.* FROM social_video_stats s JOIN social_posts p ON p.id = s.post_id WHERE p.account_id = ?',
  ).all(accountId) as StatRow[];
  const out = new Map<number, Map<string, StatRow>>();
  for (const r of rows) {
    const m = out.get(r.post_id) ?? new Map<string, StatRow>();
    m.set(r.milestone, r);
    out.set(r.post_id, m);
  }
  return out;
}

/** Followers now minus the first recorded day inside the range; null without an earlier day. */
function followersDelta(social: Social, accountId: string, days: number): number | null {
  const t = social.now();
  const rows = social.db.prepare('SELECT day, followers FROM social_account_daily WHERE account_id = ? AND captured_at >= ? AND followers IS NOT NULL ORDER BY day')
    .all(accountId, t - days * DAY) as { day: string; followers: number }[];
  if (rows.length < 2) return null;
  return rows[rows.length - 1]!.followers - rows[0]!.followers;
}

/** Posts per week over the 12 latest posts (null with fewer than 2). */
function cadence(posts: PostRow[]): number | null {
  const last = posts.slice(0, 12);
  if (last.length < 2) return null;
  const span = (last[0]!.published_at - last[last.length - 1]!.published_at) / (7 * DAY);
  return span > 0 ? Math.round(((last.length - 1) / span) * 10) / 10 : null;
}

export function overview(social: Social, daysIn: unknown): OverviewDto {
  const days = clampDays(daysIn);
  const since = social.now() - days * DAY;
  const kit = social.kit();
  return {
    days,
    composio: social.channelStatus('youtube').state !== 'no-key',
    budgetStoppedUntil: social.budgetStoppedUntil(),
    channels: SOCIAL_PLATFORMS.map((platform) => {
      const status = social.channelStatus(platform);
      const row = social.accountFor(platform);
      let erMedian: number | null = null;
      let postsInRange = 0;
      if (row) {
        const posts = postsOf(social, row.id).filter((p) => p.published_at >= since);
        postsInRange = posts.length;
        if (platform === 'instagram' && kit) {
          const stats = statsOf(social, row.id);
          const ers = posts.map((p) => stats.get(p.id)?.get('latest')?.er ?? null).filter((x): x is number => x !== null);
          erMedian = kit.median(ers);
        }
      }
      return { ...status, erMedian, postsInRange };
    }),
  };
}

export function channelPage(social: Social, platform: SocialPlatform, daysIn: unknown, milestoneIn: unknown): ChannelPageDto {
  const days = clampDays(daysIn);
  const milestone = parseMilestone(milestoneIn);
  const status = social.channelStatus(platform);
  const mainMetric = platform === 'youtube' ? 'views' : 'er';
  const base: ChannelPageDto = {
    ...status, days, milestone, mainMetric, median: null, medianPosts: 0, kpis: [], bars: [], rows: [],
    lastSyncAt: status.account?.lastSyncAt ?? null, refreshWaitSec: social.refreshWaitSec(), budgetStoppedUntil: social.budgetStoppedUntil(),
  };
  const row = social.accountFor(platform);
  if (!row) return base;
  const kit = social.kit();
  const median = (xs: number[]) => (kit ? kit.median(xs) : null);
  const all = postsOf(social, row.id);
  const stats = statsOf(social, row.id);
  const since = social.now() - days * DAY;
  const inRange = all.filter((p) => p.published_at >= since);
  const main = (s: StatRow | undefined) => (s ? (mainMetric === 'views' ? s.views : s.er) : null);

  // channel median at this milestone: the same platform, the same account, posts measured at the same age
  let channelMedian: number | null = null;
  let medianPosts = 0;
  if (milestone !== 'latest') {
    const values = all.map((p) => main(stats.get(p.id)?.get(milestone))).filter((x): x is number => x !== null);
    medianPosts = values.length;
    channelMedian = values.length >= 3 ? median(values) : null;
  }

  const rows: PostRowDto[] = inRange.map((p) => {
    const s = stats.get(p.id)?.get(milestone);
    const value = main(s);
    return {
      id: p.id, externalId: p.external_id, title: p.title || '(không có tiêu đề)', permalink: p.permalink, thumbUrl: p.thumb_url, format: p.format,
      durationS: p.duration_s, publishedAt: p.published_at, capturedAt: s?.captured_at ?? null,
      views: s?.views ?? null, likes: s?.likes ?? null, comments: s?.comments ?? null, shares: s?.shares ?? null, saves: s?.saves ?? null,
      reach: platform === 'youtube' ? null : s?.reach ?? null,
      er: platform === 'youtube' ? null : s?.er ?? null,
      viewRate: viewRateOf(s),
      vsMedian: value !== null && channelMedian !== null && channelMedian > 0 ? Math.round((value / channelMedian) * 100) / 100 : null,
    };
  });

  const latest = (p: PostRow) => stats.get(p.id)?.get('latest');
  const bars = all.slice(0, 12).reverse().map((p) => ({
    id: p.id, title: p.title || '(không có tiêu đề)', publishedAt: p.published_at,
    value: platform === 'youtube' ? latest(p)?.views ?? null : latest(p)?.reach ?? null,
  }));

  const kpis: KpiDto[] = [];
  const delta = followersDelta(social, row.id, days);
  const perWeek = cadence(all);
  if (platform === 'youtube') {
    const avg = row.views !== null && row.posts !== null && row.posts > 0 ? Math.round(row.views / row.posts) : null;
    const lat = inRange.map(latest);
    const views = sum(lat.map((s) => s?.views ?? null));
    const inter = sum(lat.map((s) => (s ? sum([s.likes, s.comments]) : null)));
    kpis.push(
      { key: 'followers', label: 'Người đăng ký', value: row.followers, unit: 'count', delta, note: row.followers === null ? 'Kênh ẩn số người đăng ký.' : 'Số công khai của kênh' },
      { key: 'views', label: 'Tổng lượt xem', value: row.views, unit: 'count', note: row.views === null ? 'YouTube chưa trả số này.' : 'Từ khi lập kênh' },
      { key: 'avgViews', label: 'Xem trung bình mỗi video', value: avg, unit: 'count', note: avg === null ? 'Cần tổng lượt xem và số video của kênh.' : `${row.views!.toLocaleString('vi-VN')} lượt chia ${row.posts} video` },
      {
        key: 'viewRate', label: 'Tương tác trên lượt xem', unit: 'pct',
        value: views !== null && views > 0 && inter !== null ? Math.round((inter / views) * 1000) / 10 : null,
        note: `(thích + bình luận) chia lượt xem, ${inRange.length} video trong ${days} ngày. Không phải ER: YouTube không có reach.`,
      },
      { key: 'cadence', label: 'Nhịp đăng', value: perWeek, unit: 'perWeek', note: perWeek === null ? 'Cần ít nhất 2 video.' : 'Tính trên 12 video gần nhất' },
    );
  } else {
    const lat = inRange.map(latest);
    const reaches = lat.map((s) => s?.reach ?? null).filter((x): x is number => x !== null);
    const ers = lat.map((s) => s?.er ?? null).filter((x): x is number => x !== null);
    kpis.push(
      { key: 'followers', label: 'Người theo dõi', value: row.followers, unit: 'count', delta, note: 'Số của tài khoản' },
      { key: 'posts', label: 'Bài viết', value: row.posts, unit: 'count', note: 'Tổng số bài của tài khoản' },
      { key: 'reach', label: 'Reach trung vị mỗi bài', value: median(reaches), unit: 'count', note: reaches.length ? `${reaches.length} bài trong ${days} ngày có reach` : 'Chưa có bài nào có reach (cần quyền insights).' },
      { key: 'er', label: 'ER trung vị', value: ers.length ? Math.round(median(ers)! * 10) / 10 : null, unit: 'pct', note: ers.length ? '(thích + bình luận + chia sẻ) chia reach' : 'Chưa biết: cần reach của bài.' },
      { key: 'cadence', label: 'Nhịp đăng', value: perWeek, unit: 'perWeek', note: perWeek === null ? 'Cần ít nhất 2 bài.' : 'Tính trên 12 bài gần nhất' },
    );
  }
  return { ...base, median: channelMedian, medianPosts, kpis, bars, rows };
}
