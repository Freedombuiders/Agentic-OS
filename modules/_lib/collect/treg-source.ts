// A channel's latest videos through Treg (treg.to), as one more ChannelSource (source.ts). Paid per call, through the
// shared spend ledger (treg.ts): the owner's Treg caps, then the module's monthly Treg budget, then the call.
//
// Endpoints are pinned here, never searched at scan time and never chosen by an agent. Picked from the public catalog
// (GET https://treg.to/catalog/endpoints/<id>, 27/11/2026) for: a fixed provider (one stable answer shape, unlike the
// routed `treg.*` tools whose rows are "provider-native"), a firm price (`varies: false`), lookup by handle or link,
// and the numbers Dream needs (views and a posting time):
//   tiktok     crawl4ai.tiktok.user.videos      POST {account, limit≤100}  $0.0005 per hit   rows[]: post_id, url, description, created_at (ISO), duration_s, stats{plays, likes, comments, shares, saves}
//   instagram  anyapi.instagram.user.reels      POST {handle}              $0.002 per call   output.data.reels[]: id, shortcode, caption, createdUtc (s), durationSeconds, views, likes, comments
//   youtube    crawl4ai.youtube.channel.videos  POST {channel, limit≤30}   $0.0009 per hit   rows[]: video_id, url, title, published ("10 days ago"), views
// Not covered: Facebook (crawl4ai.facebook.user.posts gives posts without video views), Threads, web.
// crawl4ai.instagram.user.reels was not taken: its rows have no posting time, which the age groups need.
import type { DB } from '../../../src/core/db.js';
import type { TregModuleClient } from '../../../src/modules/sdk.js';
import { num, obj, pick, str, toIso } from './parse.js';
import { SourceUnavailableError, type ChannelPlatform, type ChannelRef, type ChannelSource, type ChannelVideo } from './source.js';
import type { Charge } from './spend.js';
import { callTregBudgeted, TREG_RESERVE_USD, TregUnavailableError } from './treg.js';

export const TREG_CHANNEL_ENDPOINTS = {
  tiktok: 'crawl4ai.tiktok.user.videos',
  instagram: 'anyapi.instagram.user.reels',
  youtube: 'crawl4ai.youtube.channel.videos',
} as const satisfies Partial<Record<ChannelPlatform, string>>;

export type TregPlatform = keyof typeof TREG_CHANNEL_ENDPOINTS;
export const TREG_PLATFORMS = Object.keys(TREG_CHANNEL_ENDPOINTS) as TregPlatform[];
export const isTregPlatform = (p: string): p is TregPlatform => p in TREG_CHANNEL_ENDPOINTS;

const bare = (h: string) => h.trim().replace(/^@/, '');

/** The request body for one channel's `limit` latest videos. */
export function tregChannelInput(channel: ChannelRef, limit: number): Record<string, unknown> {
  switch (channel.platform) {
    case 'tiktok':
      return { account: bare(channel.handle) || channel.url, limit: Math.max(1, Math.min(100, limit)) };
    case 'instagram':
      return { handle: bare(channel.handle) };
    case 'youtube':
      return { channel: channel.url || `@${bare(channel.handle)}`, limit: Math.max(1, Math.min(30, limit)) };
    default:
      throw new SourceUnavailableError('Treg chưa có nguồn đọc nền tảng này.');
  }
}

/** The first array found at one of these paths ("output.data.reels"…), or []. */
export function rowsAt(data: unknown, paths: readonly string[]): unknown[] {
  for (const p of paths) {
    let cur: unknown = data;
    for (const k of p.split('.')) cur = obj(cur)[k];
    if (Array.isArray(cur)) return cur;
  }
  return [];
}

const UNIT_MS: Record<string, number> = {
  second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 7 * 86_400_000, month: 30 * 86_400_000, year: 365 * 86_400_000,
};

/** "10 days ago", "Streamed 2 hours ago", "1 năm trước" or an ISO time → ms. Relative times are approximate. */
export function parseWhen(v: unknown, now: number): { at: number | null; approx: boolean } {
  const iso = toIso(v);
  if (iso && !(typeof v === 'string' && /ago|trước/i.test(v))) return { at: Date.parse(iso), approx: false };
  const s = typeof v === 'string' ? v.toLowerCase() : '';
  const m = /(\d+)\s*(second|minute|hour|day|week|month|year|giây|phút|giờ|ngày|tuần|tháng|năm)s?\b/.exec(s);
  if (!m) return { at: null, approx: false };
  const vi: Record<string, string> = { giây: 'second', phút: 'minute', giờ: 'hour', ngày: 'day', tuần: 'week', tháng: 'month', năm: 'year' };
  const unit = vi[m[2]!] ?? m[2]!;
  return { at: now - Number(m[1]) * (UNIT_MS[unit] ?? 0), approx: true };
}

const n = (v: unknown): number | null => num(v) ?? null;

/** The answer of the platform's pinned endpoint → videos, newest first as the provider sent them. */
export function mapTregChannel(platform: ChannelPlatform, data: unknown, now: number): ChannelVideo[] {
  const out: ChannelVideo[] = [];
  if (platform === 'tiktok') {
    for (const raw of rowsAt(data, ['rows', 'output.rows', 'data.rows'])) {
      const o = obj(raw);
      const id = str(pick(o, 'post_id', 'id'));
      const url = str(o.url);
      if (!id || !url) continue;
      const s = obj(o.stats);
      const when = parseWhen(o.created_at, now);
      out.push({
        nativeId: id, url, title: str(o.description) ?? null, postedAt: when.at, durationS: n(o.duration_s),
        views: n(s.plays), likes: n(s.likes), comments: n(s.comments), shares: n(s.shares), saves: n(s.saves),
      });
    }
  } else if (platform === 'instagram') {
    for (const raw of rowsAt(data, ['output.data.reels', 'data.reels', 'reels', 'output.reels'])) {
      const o = obj(raw);
      const code = str(pick(o, 'shortcode', 'code'));
      const id = code ?? str(o.id);
      if (!id) continue;
      const url = str(o.url) ?? (code ? `https://www.instagram.com/reel/${code}/` : undefined);
      if (!url) continue;
      const when = parseWhen(pick(o, 'createdUtc', 'taken_at', 'timestamp'), now);
      out.push({
        nativeId: id, url, title: str(o.caption) ?? null, postedAt: when.at, durationS: n(pick(o, 'durationSeconds', 'duration')),
        views: n(pick(o, 'views', 'plays')), likes: n(o.likes), comments: n(o.comments), shares: null, saves: null,
      });
    }
  } else if (platform === 'youtube') {
    for (const raw of rowsAt(data, ['rows', 'output.rows', 'data.rows'])) {
      const o = obj(raw);
      const id = str(pick(o, 'video_id', 'id'));
      if (!id) continue;
      const when = parseWhen(pick(o, 'published', 'published_at'), now);
      out.push({
        nativeId: id, url: str(o.url) ?? `https://www.youtube.com/watch?v=${id}`, title: str(o.title) ?? null,
        postedAt: when.at, ...(when.approx ? { postedApprox: true } : {}), durationS: null,
        views: n(o.views), likes: null, comments: null, shares: null, saves: null,
      });
    }
  }
  return out;
}

export interface TregSourceOptions {
  db: DB;
  /** module recorded in the spend ledger (and named in Treg's own log) */
  module: string;
  /** ctx.integrations.treg(), read on every call (the owner may change the list of allowed modules) */
  treg: () => TregModuleClient;
  /** platforms the owner set to Treg; others are left to the next source */
  platforms: () => readonly string[];
  /** the module's monthly Treg budget; null = record only */
  budgetUsd: () => number | null;
  reserveUsd?: () => number;
  now?: () => number;
}

export function createTregSource(o: TregSourceOptions): ChannelSource {
  return {
    id: 'treg',
    label: 'Treg (trả phí theo lượt)',
    paid: true,
    supports: (p) => isTregPlatform(p) && o.platforms().includes(p),
    async listRecent(channel, limit, signal) {
      if (!isTregPlatform(channel.platform)) throw new SourceUnavailableError('Treg chưa có nguồn đọc nền tảng này.');
      const endpoint = TREG_CHANNEL_ENDPOINTS[channel.platform];
      let charge: Charge | null = null;
      try {
        const res = await callTregBudgeted<unknown>(o.treg(), endpoint, {
          db: o.db, module: o.module, purpose: `quét kênh ${channel.platform} @${bare(channel.handle)}`,
          budgetUsd: o.budgetUsd(), reserveUsd: o.reserveUsd?.() ?? TREG_RESERVE_USD,
          body: tregChannelInput(channel, limit), signal, onCharge: (c) => { charge = c; },
        });
        return { videos: mapTregChannel(channel.platform, res.data, (o.now ?? Date.now)()).slice(0, limit), charge };
      } catch (e) {
        // not allowed / not connected: say so, never fall back to another paid source
        if (e instanceof TregUnavailableError) throw new SourceUnavailableError(e.message);
        // the charge is recorded before the error travels on
        throw Object.assign(e instanceof Error ? e : new Error(String(e)), { charge });
      }
    },
  };
}
