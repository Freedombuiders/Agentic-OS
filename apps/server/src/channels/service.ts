// Tổng quan kênh (màn /channels): hồ sơ + brand + nguồn bài (runway) + số đo so với mức nền của chính kênh + sức khoẻ kết nối.
import {
  CHANNEL_GOLD_RATIO, CHANNEL_LOW_DAYS, nextSlots,
  type ChannelHealth, type ChannelOverview, type ChannelPerson, type ChannelProfile, type ChannelRunway, type ChannelStats, type ChannelsResponse, type MktChannel, type MktPlatform,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { brandOfChannels, getProfile, listProfiles, safeCatalog } from './profiles.js';
import { channelBaseline } from '../kane/ranking.js';
import { corePgOf } from '../pg/core.js';
import { addDays, dayIn } from '../marketing/util.js';
import { seqMap } from '../lib/seq.js';

const DAY = 86_400_000;
export const API_PUBLISH_PLATFORMS = new Set(['instagram', 'linkedin']);

interface ChannelRow {
  id: string; platform: MktPlatform; name: string; avatar_url: string | null; external_id: string; url: string | null;
  social_account_id: string | null; inbox_id: string | null; can_publish: number; can_message: number;
  status: MktChannel['status']; status_note: string | null; enabled: number; label: string | null; last_synced_at: string | null;
}
interface PubRow { job_id: string; channel_id: string; status: string; slot_at: string | null; posted_at: string | null; d7: number | null; h72: number | null; h24: number | null; ratio: number | null; stage: string; title: string; updated_at: string; url: string | null }

const toChannel = (r: ChannelRow): MktChannel => ({
  id: r.id, platform: r.platform, name: r.name, avatarUrl: r.avatar_url, externalId: r.external_id, url: r.url,
  socialAccountId: r.social_account_id, inboxId: r.inbox_id, canPublish: !!r.can_publish, canMessage: !!r.can_message,
  status: r.status, statusNote: r.status_note, enabled: !!r.enabled, label: r.label, lastSyncedAt: r.last_synced_at,
});

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

interface SyncedPost { id: string; permalink: string | null; published_at: string; views: number | null }

/** Bài đồng bộ (mkt_posts) của kênh đã đăng từ `since`, kèm lượt xem mới nhất. Bảng thiếu thì trả rỗng. */
async function syncedPosts(ctx: ServerContext, channelId: string, since: string): Promise<SyncedPost[]> {
  try {
    return (await ctx.db.prepare(
          `SELECT p.id, p.permalink, p.published_at,
              (SELECT m.views FROM mkt_post_metrics m WHERE m.post_id = p.id ORDER BY m.captured_at DESC LIMIT 1) AS views
         FROM mkt_posts p WHERE p.channel_id = ? AND p.published_at IS NOT NULL AND p.published_at >= ? AND p.status = 'published'`,
        ).all(channelId, since)) as SyncedPost[];
  } catch {
    return [];
  }
}

/** Loại bài đồng bộ được tính là video. */
const VIDEO_TYPES = ['video', 'reel', 'short', 'shorts'];

type Daily = { day: string; follows_gained: number | string | null; views: number | string | null; reach: number | string | null; engagements: number | string | null };
const localDay = (d: Date | string) => dayIn(d, 'Asia/Ho_Chi_Minh');

function channelTrend(now: Date, days: Daily[], posts: string[]): ChannelStats['trend'] {
  const metric = (['reach', 'views'] as const).find(key => days.filter(d => d[key] != null).length >= 2) ?? 'posts';
  const values = new Map<string, number>();
  if (metric === 'posts') {
    for (const date of posts) {
      const day = localDay(date);
      values.set(day, (values.get(day) ?? 0) + 1);
    }
  } else {
    for (const row of days) if (row[metric] != null) values.set(row.day, Number(row[metric]));
  }
  const today = localDay(now);
  const points = Array.from({ length: 30 }, (_, i) => {
    const day = addDays(today, i - 29);
    return { day, value: values.get(day) ?? (metric === 'posts' ? 0 : null) };
  });
  return { metric, points };
}

interface ChannelTraffic {
  daily: Daily[];
  followers: number | null; followersGained7d: number | null; reach7d: number | null; engagement7d: number | null;
  videosTotal: number; videos30d: number; lastPostAt: string | null;
}

/** Traffic cả kênh 7 ngày (mkt_channel_daily) + số video đồng bộ (mkt_posts, bỏ bài trùng link với bài Kane). Bảng thiếu thì trả rỗng. */
async function channelTraffic(ctx: ServerContext, channelId: string, now: Date, kaneUrls: Set<string>): Promise<ChannelTraffic> {
  const out: ChannelTraffic = { daily: [], followers: null, followersGained7d: null, reach7d: null, engagement7d: null, videosTotal: 0, videos30d: 0, lastPostAt: null };
  const since7 = new Date(now.getTime() - 7 * DAY).toISOString().slice(0, 10);
  try {
    const latest = (await ctx.db.prepare(
      'SELECT followers FROM mkt_channel_daily WHERE channel_id = ? AND followers IS NOT NULL ORDER BY day DESC LIMIT 1',
    ).get(channelId)) as { followers: number | string } | undefined;
    if (latest) out.followers = Number(latest.followers);
    out.daily = (await ctx.db.prepare(
      'SELECT day, follows_gained, views, reach, engagements FROM mkt_channel_daily WHERE channel_id = ? AND day BETWEEN ? AND ?',
    ).all(channelId, localDay(new Date(now.getTime() - 29 * DAY)), localDay(now))) as Daily[];
    const days = out.daily.filter(d => d.day > since7);
    const total = (pick: (d: (typeof days)[number]) => number | string | null): number | null => {
      const v = days.map(pick).filter((x) => x != null).map(Number);
      return v.length ? v.reduce((a, b) => a + b, 0) : null;
    };
    out.followersGained7d = total((d) => d.follows_gained);
    out.reach7d = total((d) => d.reach) ?? total((d) => d.views);
    out.engagement7d = total((d) => d.engagements);
  } catch { /* chưa có bảng insights */ }
  try {
    const since30 = new Date(now.getTime() - 30 * DAY).toISOString();
    const posts = (await ctx.db.prepare(
      `SELECT permalink, published_at, post_type FROM mkt_posts WHERE channel_id = ? AND status = 'published' AND published_at IS NOT NULL`,
    ).all(channelId)) as Array<{ permalink: string | null; published_at: string; post_type: string | null }>;
    for (const p of posts) {
      if (!out.lastPostAt || p.published_at > out.lastPostAt) out.lastPostAt = p.published_at;
      if (!VIDEO_TYPES.includes((p.post_type ?? '').toLowerCase()) || (p.permalink && kaneUrls.has(p.permalink))) continue;
      out.videosTotal++;
      if (p.published_at >= since30) out.videos30d++;
    }
  } catch { /* chưa có bảng mkt_posts */ }
  return out;
}

const pubViews = (p:{ d7: number | null; h72: number | null; h24: number | null }): number | null => p.d7 ?? p.h72 ?? p.h24;

export async function channelOverview(ctx: ServerContext, row: ChannelRow, now: Date, shared: Awaited<ReturnType<typeof sharedInputs>>): Promise<ChannelOverview> {
  const { profile, configured } = shared.profiles.get(row.id) ?? { ...await getProfile(ctx, row.id) };
  const brand = shared.brands.get(row.id) ?? null;
  const pubs = (await ctx.db.prepare(
      `SELECT p.job_id, p.channel_id, p.status, p.slot_at, p.posted_at, p.d7, p.h72, p.h24, p.ratio, p.url, j.stage, j.title, j.updated_at
       FROM kane_publications p JOIN kane_jobs j ON j.id = p.job_id WHERE p.channel_id = ?`,
    ).all(row.id)) as PubRow[];

  // Runway: 7 ngày tới.
  const end = new Date(now.getTime() + 7 * DAY);
  const slots = nextSlots(profile.slots, now, 100).filter((d) => d.getTime() <= end.getTime());
  const inWeek = pubs.filter((p) => p.slot_at && Date.parse(p.slot_at) > now.getTime() && Date.parse(p.slot_at) <= end.getTime());
  const filledPubs = inWeek.filter((p) => p.status === 'posted' || (p.status === 'pending' && (p.stage === 'approved' || p.stage === 'published')));
  const last = filledPubs.reduce((m, p) => Math.max(m, Date.parse(p.slot_at!)), 0);
  const pendingSlots = filledPubs.filter((p) => p.status === 'pending').sort((a, b) => a.slot_at!.localeCompare(b.slot_at!));
  const inProduction = ((await ctx.db.prepare(
      `SELECT COUNT(*) AS n FROM kane_jobs j WHERE j.stage IN ('working','review')
       AND (EXISTS (SELECT 1 FROM kane_publications p WHERE p.job_id = j.id AND p.channel_id = ?)
            OR EXISTS (SELECT 1 FROM json_array_elements_text(j.channel_ids_json::json) e(value) WHERE e.value = ?))`,
    ).get(row.id, row.id)) as { n: number }).n;
  const runway: ChannelRunway = {
    slots: slots.length,
    filled: filledPubs.length,
    daysLeft: !profile.slots.length ? null : last ? Math.max(0, Math.ceil((last - now.getTime()) / DAY)) : 0,
    nextAt: pendingSlots[0]?.slot_at ?? null,
    nextTitle: pendingSlots[0]?.title ?? null,
    approvedUnscheduled: pubs.filter((p) => p.status === 'pending' && p.stage === 'approved' && !p.slot_at).length,
    inProduction,
  };

  // Số đo.
  const d7ago = new Date(now.getTime() - 7 * DAY).toISOString();
  const d30ago = new Date(now.getTime() - 30 * DAY).toISOString();
  const posted = pubs.filter((p) => p.status === 'posted' && p.posted_at).sort((a, b) => b.posted_at!.localeCompare(a.posted_at!));
  const kaneUrls = new Set(posted.map((p) => p.url).filter((u): u is string => !!u));
  const synced = (await syncedPosts(ctx, row.id, new Date(now.getTime() - 60 * DAY).toISOString())).filter((s) => !s.permalink || !kaneUrls.has(s.permalink));
  const recentKane = posted.filter((p) => p.posted_at! >= d7ago);
  const recentSynced = synced.filter((s) => s.published_at >= d7ago);
  const vals7 = [...recentKane.map(pubViews), ...recentSynced.map((s) => s.views)].filter((v): v is number => v != null);
  const views7d = vals7.length ? Math.round(vals7.reduce((a, b) => a + b, 0)) : null;
  // Một định nghĩa mức nền cho mọi màn (Channels, Growth, xếp hạng bài): kane/ranking.ts.
  const baseline = await channelBaseline(ctx, row.id);
  const lift = baseline && vals7.length ? Math.round((vals7.reduce((a, b) => a + b, 0) / vals7.length / baseline) * 100) / 100 : null;
  const k30 = posted.filter((p) => p.posted_at! >= d30ago);
  const s30 = synced.filter((s) => s.published_at >= d30ago);
  const ratios: number[] = k30.map((p) => p.ratio).filter((v): v is number => v != null);
  if (baseline) for (const s of s30) if (s.views != null) ratios.push(s.views / baseline);
  const traffic = await channelTraffic(ctx, row.id, now, kaneUrls);
  const lastKane = posted[0]?.posted_at ?? null;
  const stats: ChannelStats = {
    trend: channelTrend(now, traffic.daily, [...k30.map(p => p.posted_at!), ...s30.map(s => s.published_at)]),
    views7d, baseline, lift,
    winRate: ratios.length ? Math.round((ratios.filter((r) => r >= CHANNEL_GOLD_RATIO).length / ratios.length) * 100) / 100 : null,
    posts30d: k30.length + s30.length,
    followers: traffic.followers, followersGained7d: traffic.followersGained7d, reach7d: traffic.reach7d, engagement7d: traffic.engagement7d,
    videosTotal: posted.length + traffic.videosTotal,
    videos30d: k30.length + traffic.videos30d,
    lastPostAt: [lastKane, traffic.lastPostAt].filter((x): x is string => !!x).sort().at(-1) ?? null,
  };

  // Sức khoẻ.
  const failed = pubs.find((p) => p.status === 'failed' && p.updated_at >= new Date(now.getTime() - 3 * DAY).toISOString());
  let health: ChannelHealth = 'ok';
  let healthNote: string | null = null;
  if (row.status === 'disconnected') { health = 'disconnected'; healthNote = row.status_note ?? 'Kênh đã bị ngắt kết nối.'; }
  else if (row.status === 'needs_reconnect') { health = 'expiring'; healthNote = row.status_note ?? 'Cần nối lại kênh sớm.'; }
  else if (failed) { health = 'failed'; healthNote = `Có bài đăng lỗi gần đây: ${failed.title}`.slice(0, 200); }

  const ownerId = profile.ownerId;
  return {
    channel: toChannel(row), brandId: brand?.id ?? null, brandName: brand?.name ?? null, profile, configured,
    ownerName: ownerId ? shared.people.find((p) => p.id === ownerId)?.name ?? ownerId : null,
    runway, stats, health, healthNote, canPublishApi: API_PUBLISH_PLATFORMS.has(row.platform),
  };
}

/** Người có thể phụ trách kênh: chủ máy (từ phiên đăng nhập) và người có passcode. Bảng auth_* ở Postgres lõi. */
export async function listPeople(ctx: ServerContext): Promise<ChannelPerson[]> {
  const out = new Map<string, ChannelPerson>();
  const pg = await corePgOf(ctx.db);
  const sessions = await pg
    .selectFrom('auth_sessions')
    .select(['email', 'name'])
    .where('email', 'is not', null)
    .where('email', '<>', '')
    .orderBy('last_seen_at', 'desc')
    .execute();
  for (const r of sessions) if (r.email && !out.has(r.email)) out.set(r.email, { id: r.email, name: r.name || r.email });
  const codes = await pg.selectFrom('auth_passcodes').select(['id', 'name']).where('enabled', '=', true).orderBy('name').execute();
  for (const r of codes) out.set(String(r.id), { id: String(r.id), name: r.name });
  return [...out.values()];
}

async function sharedInputs(ctx: ServerContext) {
  const { catalog } = await safeCatalog(ctx);
  const stored = await listProfiles(ctx);
  const profiles = new Map<string, { profile: ChannelProfile; configured: boolean }>();
  for (const [id, profile] of stored) profiles.set(id, { profile, configured: true });
  return { catalog, brands: await brandOfChannels(ctx, catalog), profiles, people: await listPeople(ctx) };
}

async function visibleRows(ctx: ServerContext, brandIds: Set<string>): Promise<ChannelRow[]> {
  const rows = (await ctx.db.prepare('SELECT * FROM mkt_channels ORDER BY name COLLATE NOCASE, id').all()) as ChannelRow[];
  return rows.filter((r) => r.enabled || brandIds.has(r.id));
}

export async function channelsOverview(ctx: ServerContext, now = new Date()): Promise<ChannelsResponse> {
  const sh = await sharedInputs(ctx);
  const channels = (await seqMap((await visibleRows(ctx, new Set(sh.brands.keys()))), async (r) => await channelOverview(ctx, r, now, sh)));
  const reviewWaiting = ((await ctx.db.prepare("SELECT COUNT(*) AS n FROM kane_jobs WHERE stage = 'review'").get()) as { n: number }).n;
  const d7ago = new Date(now.getTime() - 7 * DAY).toISOString();
  const winners7d = ((await ctx.db.prepare("SELECT COUNT(*) AS n FROM kane_publications WHERE status = 'posted' AND posted_at >= ? AND ratio >= ?").get(d7ago, CHANNEL_GOLD_RATIO)) as { n: number }).n;
  return {
    channels,
    brands: sh.catalog.brands.map((b) => ({ id: b.id, name: b.name, channelIds: b.channelIds })),
    people: sh.people,
    summary: {
      total: channels.length,
      slots: channels.reduce((n, c) => n + c.runway.slots, 0),
      filled: channels.reduce((n, c) => n + c.runway.filled, 0),
      low: lowChannels(channels).length,
      reviewWaiting, winners7d,
    },
  };
}

export const lowChannels = (cs: ChannelOverview[]): ChannelOverview[] => cs.filter((c) => c.runway.daysLeft !== null && c.runway.daysLeft < CHANNEL_LOW_DAYS);

export async function getChannelOverview(ctx: ServerContext, id: string, now = new Date()): Promise<ChannelOverview | null> {
  const row = (await ctx.db.prepare('SELECT * FROM mkt_channels WHERE id = ?').get(id)) as ChannelRow | undefined;
  if (!row) return null;
  return await channelOverview(ctx, row, now, await sharedInputs(ctx));
}

