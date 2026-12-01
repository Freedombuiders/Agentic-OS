// Public numbers of a linked channel through Treg (treg.to), for when Composio cannot read them (the connection
// expired, the Instagram account is not Business/Creator, the owner prefers it). Account linking stays Composio's:
// the channel id and handle come from the Composio link; Treg only reads what anyone can see.
//
// Paid per call through the shared spend ledger (modules/_lib/collect/treg.ts): the owner's caps in Kết nối › Treg,
// then this module's monthly Treg budget. Endpoints are pinned (catalog, 27/11/2026: fixed provider, firm price):
//   youtube    identity  crawl4ai.youtube.channel.profile  POST {channel}             $0.0009   rows[0]: channel_id, handle, title, avatar, subscribers, videos, views
//              posts     crawl4ai.youtube.channel.videos   POST {channel, limit≤30}   $0.0009   rows[]: video_id, url, title, published ("10 days ago"), views, thumbnail
//   instagram  identity  crawl4ai.instagram.user.profile   POST {username}            $0.00084  rows[0]: username, full_name, profile_pic_url, followers, posts
//              posts     crawl4ai.instagram.user.posts     POST {username, limit≤12}  $0.0009   rows[]: code, url, caption, kind, likes, comments, taken_at (ISO), image
// Public data has no reach: Instagram posts read here have no ER, and YouTube never has reach or ER from any source.
import type { DB } from '../../../src/core/db.js';
import type { TregModuleClient } from '../../../src/modules/sdk.js';
import { callTregBudgeted, TREG_RESERVE_USD } from '../../_lib/collect/treg.js';
import { parseWhen, rowsAt } from '../../_lib/collect/treg-source.js';
import { asNum, asObj, asStr, instagramShortcodeOf, type AccountPost, type ChannelIdentity, type MetricValues, type SocialPlatform } from '../../_lib/social-stats/index.js';
import type { SocialSource, SourceAccount } from './source.js';

export const TREG_SOCIAL_ENDPOINTS: Record<SocialPlatform, { identity: string; posts: string }> = {
  youtube: { identity: 'crawl4ai.youtube.channel.profile', posts: 'crawl4ai.youtube.channel.videos' },
  instagram: { identity: 'crawl4ai.instagram.user.profile', posts: 'crawl4ai.instagram.user.posts' },
};

const bare = (h: string) => h.trim().replace(/^@/, '');

/** What Treg is asked about: the YouTube channel id (UC…), else its @handle; the Instagram username. */
export function tregAccountKey(a: SourceAccount): string {
  if (a.platform === 'youtube') return a.externalId || (a.handle ? `@${bare(a.handle)}` : '');
  return bare(a.handle ?? '');
}

export function mapTregIdentity(a: SourceAccount, data: unknown): ChannelIdentity {
  const r = asObj(rowsAt(data, ['rows', 'output.rows'])[0]);
  if (a.platform === 'youtube') {
    return {
      externalId: a.externalId || (asStr(r.channel_id) ?? ''),
      handle: asStr(r.handle) ?? a.handle ?? '',
      displayName: asStr(r.title) ?? '',
      pictureUrl: asStr(r.avatar) ?? '',
      followers: asNum(r.subscribers),
      posts: asNum(r.videos),
      views: asNum(r.views),
    };
  }
  return {
    // the Composio (Graph) account id stays the key; Treg's user_id is a different number
    externalId: a.externalId,
    handle: asStr(r.username) ?? a.handle ?? '',
    displayName: asStr(r.full_name) ?? '',
    pictureUrl: asStr(r.profile_pic_url) ?? '',
    followers: asNum(r.followers),
    posts: asNum(r.posts),
    views: null,
  };
}

const NO_METRICS: MetricValues = { views: null, likes: null, comments: null, shares: null, saves: null, reach: null };

const IG_FORMAT: Record<string, string> = { reel: 'reel', clips: 'reel', video: 'video', carousel: 'carousel', sidecar: 'carousel', album: 'carousel', image: 'image', photo: 'image' };

export function mapTregPosts(platform: SocialPlatform, data: unknown, nowSec: number): { post: AccountPost; metrics: MetricValues }[] {
  const out: { post: AccountPost; metrics: MetricValues }[] = [];
  for (const raw of rowsAt(data, ['rows', 'output.rows'])) {
    const o = asObj(raw);
    if (platform === 'youtube') {
      const id = asStr(o.video_id);
      const when = parseWhen(o.published, nowSec * 1000);
      if (!id || when.at === null) continue;
      const url = asStr(o.url) ?? `https://www.youtube.com/watch?v=${id}`;
      out.push({
        post: {
          externalId: id, title: asStr(o.title) ?? '', caption: asStr(o.description) ?? '', permalink: url, thumbUrl: asStr(o.thumbnail) ?? '',
          publishedAt: Math.floor(when.at / 1000), ...(when.approx ? { publishedApprox: true } : {}), format: url.includes('/shorts/') ? 'short' : 'video', durationS: null,
        },
        // public listing: views only. YouTube has no reach, so no ER, from any source.
        metrics: { ...NO_METRICS, views: asNum(o.views) },
      });
    } else {
      const url = asStr(o.url);
      const code = asStr(o.code) ?? (url ? instagramShortcodeOf(url) : null);
      const when = parseWhen(o.taken_at, nowSec * 1000);
      if (!code || when.at === null) continue;
      const caption = asStr(o.caption) ?? '';
      out.push({
        post: {
          externalId: code, title: caption.split('\n')[0]!.slice(0, 120), caption, permalink: url ?? `https://www.instagram.com/p/${code}/`, thumbUrl: asStr(o.image) ?? '',
          publishedAt: Math.floor(when.at / 1000), format: IG_FORMAT[String(asStr(o.kind) ?? '').toLowerCase()] ?? 'image', durationS: null,
        },
        // no reach in public data: ER stays unknown
        metrics: { ...NO_METRICS, likes: asNum(o.likes), comments: asNum(o.comments) },
      });
    }
  }
  return out;
}

export interface TregSocialOptions {
  db: DB;
  treg: () => TregModuleClient;
  /** social's monthly Treg budget; 0 = Treg not used */
  budgetUsd: () => number;
  /** unix seconds */
  now: () => number;
}

export function createTregSocialSource(o: TregSocialOptions): SocialSource {
  async function call(a: SourceAccount, kind: 'identity' | 'posts', body: Record<string, unknown>): Promise<unknown> {
    const key = tregAccountKey(a);
    if (!key) throw new Error('Kênh chưa có tên hay mã để đọc qua Treg. Nối lại kênh qua Composio một lần.');
    const res = await callTregBudgeted<unknown>(o.treg(), TREG_SOCIAL_ENDPOINTS[a.platform][kind], {
      db: o.db, module: 'social', purpose: `${kind === 'identity' ? 'số kênh' : 'bài mới'} ${a.platform}`,
      budgetUsd: o.budgetUsd(), reserveUsd: TREG_RESERVE_USD, body,
    });
    return res.data;
  }
  return {
    id: 'treg',
    async identity(a) {
      const data = await call(a, 'identity', a.platform === 'youtube' ? { channel: tregAccountKey(a) } : { username: tregAccountKey(a) });
      return mapTregIdentity(a, data);
    },
    async listPosts(a, max) {
      const body = a.platform === 'youtube' ? { channel: tregAccountKey(a), limit: Math.min(30, max) } : { username: tregAccountKey(a), limit: Math.min(12, max) };
      return mapTregPosts(a.platform, await call(a, 'posts', body), o.now()).slice(0, max);
    },
    // no postInsights: reach, saves and shares are not public
  };
}
