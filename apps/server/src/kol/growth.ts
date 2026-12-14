// Tab Growth của trang KOL. KOL (nhân vật cast) không có kênh riêng: lấy mọi thương hiệu có KOL trong brand.kolIds,
// gộp kênh của các thương hiệu đó rồi tính như tab Growth của Freedom OS (src/kol/metrics.ts computeGrowth).
// Phần tính là hàm thuần (buildKolGrowth), phần đọc DB ở loadKolGrowth.
import type {
  KolGrowthBreakdown, KolGrowthChannel, KolGrowthDay, KolGrowthDto, KolGrowthPost, KolGrowthTotals,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getCast } from '../cast/service.js';
import { safeCatalog } from '../channels/profiles.js';
import { formatOf, interactions, latestSnap, loadFacts, localParts, type PostFact } from '../marketing/channel/data.js';
import { windowOf } from '../marketing/channel/dashboard.js';
import { dayRange } from '../marketing/util.js';

const DAY = 86_400_000;
const VIDEO_FORMATS = new Set(['video', 'reel']);
const TOP_POSTS = 50;

export interface DailyRow { day: string; followers: number | null; follows_gained: number | null; views: number | null; reach: number | null; engagements: number | null }
export interface ChannelInput {
  id: string; platform: string; name: string; brandName: string | null;
  /** Người theo dõi mới nhất, kể cả trước kỳ. */
  followers: number | null;
  daily: DailyRow[];
  /** Bài đăng từ đầu kỳ trước tới nay. */
  facts: PostFact[];
}
export interface GrowthInput {
  kol: KolGrowthDto['kol'];
  brands: KolGrowthDto['brands'];
  days: number;
  now: Date;
  channels: ChannelInput[];
}

const n = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));

interface PostRow { fact: PostFact; channel: ChannelInput; format: string; day: string; hour: number }

/** Số đo một bài: lần chụp mới nhất (cộng dồn cả đời bài). */
function measure(p: PostFact, platform: string) {
  const s = latestSnap(p);
  const inter = interactions(s);
  const base = platform === 'youtube' ? s?.views ?? null : s?.reach ?? null;
  return {
    views: s?.views ?? null, reach: s?.reach ?? null, likes: s?.reactions ?? null, comments: s?.comments ?? null, shares: s?.shares ?? null,
    inter, base, er: inter !== null && base ? inter / base : null,
  };
}

function totalsOf(rows: PostRow[]): KolGrowthTotals {
  const t: KolGrowthTotals = { posts: rows.length, videos: 0, views: 0, reach: 0, likes: 0, comments: 0, shares: 0, interactions: 0, engagementRate: null };
  let erNum = 0;
  let erDen = 0;
  for (const r of rows) {
    const m = measure(r.fact, r.channel.platform);
    if (VIDEO_FORMATS.has(r.format)) t.videos++;
    t.views += m.views ?? 0; t.reach += m.reach ?? 0; t.likes += m.likes ?? 0; t.comments += m.comments ?? 0; t.shares += m.shares ?? 0;
    t.interactions += m.inter ?? 0;
    if (m.inter !== null && m.base) { erNum += m.inter; erDen += m.base; }
  }
  t.engagementRate = erDen > 0 ? erNum / erDen : null;
  return t;
}

function breakdown(rows: PostRow[], keyOf: (r: PostRow) => string): KolGrowthBreakdown[] {
  const groups = new Map<string, PostRow[]>();
  for (const r of rows) groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);
  return [...groups.entries()]
    .map(([key, list]) => { const t = totalsOf(list); return { key, posts: t.posts, views: t.views, interactions: t.interactions, engagementRate: t.engagementRate }; })
    .sort((a, b) => b.views - a.views || b.posts - a.posts);
}

export function buildKolGrowth(input: GrowthInput): KolGrowthDto {
  const w = windowOf(input.now, input.days);
  const all: PostRow[] = input.channels.flatMap((channel) => channel.facts.map((fact) => {
    const lp = localParts(fact.publishedAt);
    return { fact, channel, format: formatOf(fact), day: lp.day, hour: lp.hour };
  }));
  const cur = all.filter((r) => r.day >= w.start && r.day <= w.end);
  const prev = all.filter((r) => r.day >= w.prevStart && r.day <= w.prevEnd);

  const channels: KolGrowthChannel[] = input.channels.map((c) => ({
    id: c.id, platform: c.platform, name: c.name, brandName: c.brandName, followers: c.followers,
    series: c.daily.filter((d) => d.day >= w.start && d.day <= w.end && n(d.followers) !== null)
      .map((d) => ({ day: d.day, followers: n(d.followers)! })).sort((a, b) => a.day.localeCompare(b.day)),
  }));

  const daily: KolGrowthDay[] = dayRange(w.start, w.end).map((day) => {
    const rows = input.channels.flatMap((c) => c.daily.filter((d) => d.day === day));
    const sum = (k: keyof DailyRow) => rows.reduce((a, r) => a + (n(r[k]) ?? 0), 0);
    return { day, posts: cur.filter((r) => r.day === day).length, views: sum('views'), reach: sum('reach'), engagements: sum('engagements'), followsGained: sum('follows_gained') };
  });

  const hours = Array.from({ length: 24 }, (_, hour) => {
    const list = cur.filter((r) => r.hour === hour);
    const vals = list.map((r) => measure(r.fact, r.channel.platform).inter).filter((v): v is number => v !== null);
    return { hour, posts: list.length, avgInteractions: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
  });

  const topPosts: KolGrowthPost[] = cur.map((r) => {
    const m = measure(r.fact, r.channel.platform);
    return {
      id: r.fact.id, title: r.fact.title, channelName: r.channel.name, platform: r.channel.platform, format: r.format,
      permalink: r.fact.permalink, thumbUrl: r.fact.thumb, publishedAt: r.fact.publishedAt,
      views: m.views, reach: m.reach, likes: m.likes, comments: m.comments, shares: m.shares, engagementRate: m.er,
    };
  }).sort((a, b) => (b.views ?? -1) - (a.views ?? -1) || (b.reach ?? -1) - (a.reach ?? -1)).slice(0, TOP_POSTS);

  const snaps = all.flatMap((r) => r.fact.snaps.map((s) => s.capturedAt));
  return {
    kol: input.kol, brands: input.brands, days: input.days, start: w.start, end: w.end,
    channels, totals: totalsOf(cur), previous: totalsOf(prev), daily,
    platforms: breakdown(cur, (r) => r.channel.platform), formats: breakdown(cur, (r) => r.format),
    hours, topPosts, updatedAt: snaps.length ? snaps.sort().at(-1)! : null,
  };
}

/** Đọc DB rồi tính. Kỳ: days ngày tính tới hôm nay (giờ Việt Nam), so với kỳ liền trước. */
export async function loadKolGrowth(ctx: ServerContext, kolId: string, days: number, now = new Date()): Promise<KolGrowthDto> {
  const kol = await getCast(ctx, kolId);
  const { catalog } = await safeCatalog(ctx);
  const brands = catalog.brands.filter((b) => b.kolIds.includes(kolId));
  const brandOf = new Map<string, string>();
  for (const b of brands) for (const id of b.channelIds) if (!brandOf.has(id)) brandOf.set(id, b.name);
  const w = windowOf(now, days);
  const from = new Date(Date.parse(`${w.prevStart}T00:00:00Z`) - DAY).toISOString();
  const to = new Date(now.getTime() + DAY).toISOString();

  const channels: ChannelInput[] = [];
  for (const id of brandOf.keys()) {
    const row = (await ctx.db.prepare('SELECT id, platform, name FROM mkt_channels WHERE id = ?').get(id)) as { id: string; platform: string; name: string } | undefined;
    if (!row) continue;
    const latest = (await ctx.db.prepare('SELECT followers FROM mkt_channel_daily WHERE channel_id = ? AND followers IS NOT NULL ORDER BY day DESC LIMIT 1').get(id)) as { followers: unknown } | undefined;
    const daily = (await ctx.db.prepare(
      'SELECT day, followers, follows_gained, views, reach, engagements FROM mkt_channel_daily WHERE channel_id = ? AND day >= ? AND day <= ? ORDER BY day',
    ).all(id, w.start, w.end)) as DailyRow[];
    channels.push({ id, platform: row.platform, name: row.name, brandName: brandOf.get(id) ?? null, followers: n(latest?.followers), daily, facts: await loadFacts(ctx, id, from, to) });
  }
  return buildKolGrowth({
    kol: { id: kol.id, name: kol.name, role: kol.role, hasImage: kol.hasImage },
    brands: brands.map((b) => ({ id: b.id, name: b.name, main: b.defaultKolId === kolId })),
    days, now, channels,
  });
}
