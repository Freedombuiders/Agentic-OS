import {
  MKT_ROCKET_DEFAULT_URL, MKT_SYNC_PARTS,
  type MktChannel, type MktConnection, type MktPatchChannel, type MktPlatform, type MktPost, type MktPostsQuery,
  type MktPostStatus, type MktSocialOverview, type MktSyncPart, type MktSyncStatus,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { createRocket, RocketError, type RocketClient } from './rocket.js';
import { metricsFor, mediaFor } from './insights/index.js';
import { analysisFor } from './analysis/index.js';
import { MarketingError, addDays, arr, DEFAULT_TZ, dayIn, dayRange, normIso, num } from './util.js';
import { AdsSync } from './ads.js';
import { AdsActions, type ActionsDeps } from './ads-actions.js';
import { getComposioService } from '../composio/service.js';
import { settingsOf } from '../pg/settings.js';
import { seqFilter } from "../lib/seq.js";

export { MarketingError };

export interface Deps {
  fetch?: typeof fetch;
  cipher?: Cipher;
  now?: () => Date;
  /** Cho test: giả GenBot (bật "Acts as me") và giao việc cho bot. */
  actions?: ActionsDeps;
}

const K_TOKEN = 'marketing.rocket.token';
const K_URL = 'marketing.rocket.url';
const K_CHECKED = 'marketing.rocket.checkedAt';
const K_ERROR = 'marketing.rocket.lastError';
const K_MSG_OK = 'marketing.msgstats.okAt';
export const COOLDOWN_MS = 2 * 60_000;
export const HOURLY_MS = 3_600_000;
const MESSAGE_DAYS = 90;

interface ChannelRow {
  id: string; platform: MktPlatform; name: string; avatar_url: string | null; external_id: string; url: string | null;
  social_account_id: string | null; inbox_id: string | null; can_publish: number; can_message: number;
  status: MktChannel['status']; status_note: string | null; enabled: number; label: string | null; last_synced_at: string | null;
}
interface PostRow {
  id: string; channel_id: string; channel_name: string; platform: MktPlatform; source: 'scheduler' | 'page'; status: MktPostStatus;
  post_type: string | null; text: string; permalink: string | null; scheduled_at: string | null; published_at: string | null;
  error_message: string | null; external_post_id: string | null; sort_at: string;
  title: string | null; thumbnail_url: string | null; media_count: number | null;
}

const toChannel = (r: ChannelRow): MktChannel => ({
  id: r.id, platform: r.platform, name: r.name, avatarUrl: r.avatar_url, externalId: r.external_id, url: r.url,
  socialAccountId: r.social_account_id, inboxId: r.inbox_id, canPublish: !!r.can_publish, canMessage: !!r.can_message,
  status: r.status, statusNote: r.status_note, enabled: !!r.enabled, label: r.label, lastSyncedAt: r.last_synced_at,
});
const toPost = (r: PostRow): Omit<MktPost, 'isVertical' | 'lengthS' | 'metrics' | 'analysis'> => ({
  id: r.id, channelId: r.channel_id, channelName: r.channel_name, platform: r.platform, source: r.source, status: r.status,
  postType: r.post_type, text: r.text, permalink: r.permalink, scheduledAt: r.scheduled_at, publishedAt: r.published_at, errorMessage: r.error_message,
  title: r.title, thumbnailUrl: r.thumbnail_url, mediaCount: r.media_count,
});

const PLATFORMS = new Set<string>(['facebook', 'instagram', 'youtube', 'tiktok', 'zalo']);
export function mapPlatform(p: string): MktPlatform {
  const x = String(p ?? '').toLowerCase();
  if (x === 'messenger') return 'facebook';
  return PLATFORMS.has(x) ? (x as MktPlatform) : 'other';
}
const POST_STATUSES = new Set(['draft', 'scheduled', 'publishing', 'published', 'partial', 'failed', 'cancelled', 'missed']);
const inboxFromAvatar = (u: unknown) => /\/inboxes\/([^/]+)\/avatar\//.exec(String(u ?? ''))?.[1] ?? null;

export class MarketingService {
  private cipher: Cipher | null;
  private now: () => Date;
  private fetchImpl?: typeof fetch;
  private timer: NodeJS.Timeout | null = null;
  /** Bật khi tính năng chạy thật (feature.ts); test không bật để khỏi có timer. */
  autoSync = false;
  private first: NodeJS.Timeout | null = null;
  private current: Promise<void> | null = null;
  private nextRunAt: string | null = null;
  readonly ads: AdsSync;
  readonly actions: AdsActions;

  constructor(readonly ctx: ServerContext, deps: Deps = {}) {
    this.cipher = deps.cipher ?? null;
    this.now = deps.now ?? (() => new Date());
    this.fetchImpl = deps.fetch;
    this.ads = new AdsSync(ctx, () => this.now(), () => this.client(), () => getComposioService(ctx));
    this.actions = new AdsActions(ctx, () => this.now(), this.ads, () => getComposioService(ctx), () => deps.actions ?? {});
    this.ads.agentOf = (a) => this.actions.agentOf(a);
    this.ads.pendingOf = async (id) => await this.actions.pendingCount(id);
    this.ads.afterEvaluate = (id) => this.actions.afterSync(id);
  }

  private cph(): Cipher { return (this.cipher ??= createCipher()); }
  private getSetting(k: string): string | null {
    return settingsOf(this.ctx.db).get(k) ?? null;
  }
  private setSetting(k: string, v: string | null) {
    if (v === null) void settingsOf(this.ctx.db).set(k, null);
    else void settingsOf(this.ctx.db).set(k, v);
  }
  private url() { return this.getSetting(K_URL) || MKT_ROCKET_DEFAULT_URL; }
  private token(): string | null {
    const c = this.getSetting(K_TOKEN);
    if (!c) return null;
    try { return this.cph().decrypt(c); } catch { return null; }
  }
  connected(): boolean { return !!this.getSetting(K_TOKEN); }
  /** Có Rocket hoặc Composio: phần quảng cáo dùng được. */
  hasAdsSource(): boolean { return this.ads.hasSource(); }
  tz(): string { return this.getSetting('owner.timezone') || DEFAULT_TZ; }

  /** Client cho token đã lưu; null khi chưa kết nối hoặc không giải mã được. */
  client(): RocketClient | null {
    const t = this.token();
    return t ? createRocket({ url: this.url(), token: t, fetch: this.fetchImpl }) : null;
  }

  // ── Kết nối ──────────────────────────────────────────────────────────────
  getConnection(): MktConnection {
    const c = this.getSetting(K_TOKEN);
    let last4: string | null = this.getSetting('marketing.rocket.last4');
    return {
      provider: 'rocket', url: this.url(), connected: !!c, keyLast4: c ? last4 : null,
      lastCheckedAt: this.getSetting(K_CHECKED), lastError: this.getSetting(K_ERROR),
    };
  }

  async saveConnection(token: string, url?: string): Promise<MktConnection> {
    const u = url || MKT_ROCKET_DEFAULT_URL;
    let enc: string;
    try { enc = this.cph().encrypt(token); } catch (e) { throw new MarketingError((e as Error).message, 500); }
    try {
      await createRocket({ url: u, token, fetch: this.fetchImpl }).callTool('list_social_accounts', {});
    } catch (e) {
      if (e instanceof RocketError) throw new MarketingError(e.message, 400);
      throw new MarketingError('Không kiểm tra được token Rocket AI.', 400);
    }
    this.setSetting(K_TOKEN, enc);
    this.setSetting('marketing.rocket.last4', token.slice(-4));
    this.setSetting(K_URL, u);
    this.setSetting(K_CHECKED, this.now().toISOString());
    this.setSetting(K_ERROR, null);
    // Kết nối lúc server đang chạy: bật lịch mỗi giờ ngay, không đợi khởi động lại.
    if (this.autoSync) this.start();
    return this.getConnection();
  }

  deleteConnection(): MktConnection {
    for (const k of [K_TOKEN, K_CHECKED, K_ERROR, 'marketing.rocket.last4']) this.setSetting(k, null);
    this.stop();
    if (this.autoSync && this.hasAdsSource()) this.start();
    return this.getConnection();
  }

  // ── Đồng bộ ──────────────────────────────────────────────────────────────
  async syncStatus(): Promise<MktSyncStatus> {
    const rows = (await this.ctx.db.prepare('SELECT * FROM mkt_sync').all()) as { part: string; last_run_at: string | null; last_ok_at: string | null; last_error: string | null }[];
    return {
      running: !!this.current,
      parts: MKT_SYNC_PARTS.map((part) => {
        const r = rows.find((x) => x.part === part);
        return { part, lastRunAt: r?.last_run_at ?? null, lastOkAt: r?.last_ok_at ?? null, lastError: r?.last_error ?? null };
      }),
      nextRunAt: this.nextRunAt,
    };
  }

  /** Chạy nền; đang chạy hoặc đang trong thời gian nghỉ thì trả trạng thái hiện tại. */
  async startSync(parts?: MktSyncPart[], opts: { force?: boolean } = {}): Promise<MktSyncStatus> {
    if (this.current || !this.hasAdsSource()) return await this.syncStatus();
    // Không có Rocket thì chỉ chạy được phần quảng cáo (qua Composio).
    const want = MKT_SYNC_PARTS.filter((p) => (!parts?.length || parts.includes(p)) && (this.connected() || p === 'ads'));
    const nowMs = this.now().getTime();
    const run = await seqFilter(want, async (p) => {
              if (opts.force) return true;
              const last = ((await this.ctx.db.prepare('SELECT last_run_at FROM mkt_sync WHERE part = ?').get(p)) as { last_run_at: string | null } | undefined)?.last_run_at;
              return !last || nowMs - new Date(last).getTime() >= COOLDOWN_MS;
            });
    if (!run.length) return await this.syncStatus();
    this.current = this.runParts(run).finally(() => { this.current = null; });
    return { ...await this.syncStatus(), running: true };
  }

  /** Chờ lượt đồng bộ đang chạy xong (dùng trong test). */
  async idle(): Promise<void> { await this.current; }

  private async runParts(parts: MktSyncPart[]) {
    const c = this.client();
    const fns: Record<MktSyncPart, () => Promise<void>> = {
      channels: () => (c ? this.syncChannels(c) : Promise.resolve()),
      posts: () => (c ? this.syncPosts(c) : Promise.resolve()),
      ads: () => this.ads.sync(),
    };
    if (!c) parts = parts.filter((p) => p === 'ads');
    let authError: string | null = null;
    let anyOk = false;
    for (const part of parts) {
      const at = this.now().toISOString();
      let err: string | null = null;
      try { await fns[part](); } catch (e) {
        err = e instanceof RocketError || e instanceof MarketingError ? e.message : 'Lỗi không rõ khi đồng bộ.';
        if (e instanceof RocketError && e.kind === 'auth') authError = e.message;
        if (!(e instanceof RocketError)) this.ctx.log(`marketing: ${part}: ${(e as Error).message}`);
      }
      await this.ctx.db.prepare(
                `INSERT INTO mkt_sync (part, last_run_at, last_ok_at, last_error) VALUES (?,?,?,?)
         ON CONFLICT(part) DO UPDATE SET last_run_at = excluded.last_run_at, last_error = excluded.last_error,
           last_ok_at = CASE WHEN excluded.last_error IS NULL THEN excluded.last_run_at ELSE mkt_sync.last_ok_at END`,
              ).run(part, at, err ? null : at, err);
      if (!err) anyOk = true;
    }
    if (!c) return;
    if (authError) this.setSetting(K_ERROR, authError);
    else if (anyOk) { this.setSetting(K_ERROR, null); this.setSetting(K_CHECKED, this.now().toISOString()); }
  }

  start(): void {
    this.stop();
    this.nextRunAt = new Date(this.now().getTime() + 10_000).toISOString();
    this.first = setTimeout(async () => await this.tickAuto(), 10_000);
    this.first.unref();
    this.timer = setInterval(async () => await this.tickAuto(), HOURLY_MS);
    this.timer.unref();
  }
  private async tickAuto() {
    this.nextRunAt = new Date(this.now().getTime() + HOURLY_MS).toISOString();
    try { await this.startSync(undefined, { force: true }); } catch (e) { this.ctx.log(`marketing: lịch đồng bộ lỗi: ${(e as Error).message}`); }
  }
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.first) clearTimeout(this.first);
    this.timer = this.first = null;
    this.nextRunAt = null;
  }

  // ── Kênh ─────────────────────────────────────────────────────────────────
  async syncChannels(c: RocketClient): Promise<void> {
    const social = arr(await c.callTool('list_social_accounts', {}), 'items', 'data');
    const pages = arr(await c.callTool('list_pages', {}), 'items', 'data');
    const nowIso = this.now().toISOString();
    const usedInbox = new Set<string>();
    type Merged = { id: string; platform: MktPlatform; name: string; avatar: string | null; ext: string; url: string | null; social: string | null; inbox: string | null; publish: boolean; message: boolean; status: MktChannel['status']; note: string | null };
    const merged: Merged[] = [];

    for (const s of social) {
      const platform = mapPlatform(s.platform);
      const ext = String(s.externalAccountId);
      const byAvatar = inboxFromAvatar(s.avatarUrl);
      let inbox = byAvatar ? pages.find((p) => String(p.id) === byAvatar && !usedInbox.has(String(p.id))) : undefined;
      inbox ??= pages.find((p) => !usedInbox.has(String(p.id)) && mapPlatform(p.channel) === platform && String(p.name ?? '').trim().toLowerCase() === String(s.displayName ?? '').trim().toLowerCase());
      if (inbox) usedInbox.add(String(inbox.id));
      const active = s.status === 'active';
      let note: string | null = null;
      if (!active) {
        const scopes = arr(s.missingScopes);
        note = `Cần kết nối lại${s.reconnectBy ? ` trước ${String(s.reconnectBy).slice(0, 10)}` : ''}${scopes.length ? `; thiếu quyền: ${scopes.join(', ')}` : ''}.`;
      }
      merged.push({
        id: `${platform}:${ext}`, platform, name: String(s.displayName ?? ext), avatar: s.avatarUrl ?? null, ext,
        url: platform === 'facebook' ? `https://www.facebook.com/${ext}` : null, social: String(s.id), inbox: inbox ? String(inbox.id) : null,
        publish: active, message: !!inbox && inbox.status === 'connected', status: active ? 'active' : 'needs_reconnect', note,
      });
    }
    for (const p of pages) {
      if (usedInbox.has(String(p.id))) continue;
      const platform = mapPlatform(p.channel);
      const ok = p.status === 'connected';
      merged.push({
        id: `${platform}:inbox-${p.id}`, platform, name: String(p.name ?? p.id), avatar: null, ext: `inbox-${p.id}`, url: null,
        social: null, inbox: String(p.id), publish: false, message: ok, status: ok ? 'active' : 'needs_reconnect', note: ok ? null : 'Hộp thư cần kết nối lại.',
      });
    }

    const up = this.ctx.db.prepare(
      `INSERT INTO mkt_channels (id, platform, name, avatar_url, external_id, url, social_account_id, inbox_id, can_publish, can_message, status, status_note, last_synced_at)
       VALUES (@id,@platform,@name,@avatar,@ext,@url,@social,@inbox,@publish,@message,@status,@note,@at)
       ON CONFLICT(id) DO UPDATE SET platform=excluded.platform, name=excluded.name, avatar_url=excluded.avatar_url, external_id=excluded.external_id, url=excluded.url,
         social_account_id=excluded.social_account_id, inbox_id=excluded.inbox_id, can_publish=excluded.can_publish, can_message=excluded.can_message,
         status=excluded.status, status_note=excluded.status_note, last_synced_at=excluded.last_synced_at`,
    );
    await this.ctx.db.transaction(async () => {
            for (const m of merged) await up.run({ ...m, publish: +m.publish, message: +m.message, at: nowIso });
            const keep = new Set(merged.map((m) => m.id));
            const all = (await this.ctx.db.prepare('SELECT id FROM mkt_channels').all()) as { id: string }[];
            const dis = this.ctx.db.prepare("UPDATE mkt_channels SET status='disconnected', status_note='Rocket AI không còn trả về kênh này.', can_publish=0, can_message=0 WHERE id = ?");
            // Kênh YouTube do youtube/sync.ts (Composio) quản lý, không thuộc Rocket.
            // Kênh Instagram chỉ được bỏ qua khi do instagram/sync.ts tạo (có trong mkt_ig_accounts); kênh IG của Rocket vẫn xử lý bình thường.
            const igOwn = new Set(((await this.ctx.db.prepare('SELECT ig_user_id FROM mkt_ig_accounts').all()) as { ig_user_id: string }[]).map((x) => `instagram:${x.ig_user_id}`));
            for (const r of all) if (!keep.has(r.id) && !r.id.startsWith('youtube:') && !igOwn.has(r.id)) await dis.run(r.id);
          })();
  }

  async listChannels(): Promise<MktChannel[]> {
    if (!this.connected()) return [];
    return ((await this.ctx.db.prepare('SELECT * FROM mkt_channels ORDER BY name COLLATE NOCASE, id').all()) as ChannelRow[]).map(toChannel);
  }

  async patchChannel(id: string, patch: MktPatchChannel): Promise<MktChannel> {
    const row = (await this.ctx.db.prepare('SELECT * FROM mkt_channels WHERE id = ?').get(id)) as ChannelRow | undefined;
    if (!row) throw new MarketingError('Không tìm thấy kênh.', 404);
    if (patch.enabled !== undefined) await this.ctx.db.prepare('UPDATE mkt_channels SET enabled = ? WHERE id = ?').run(patch.enabled ? 1 : 0, id);
    if (patch.label !== undefined) await this.ctx.db.prepare('UPDATE mkt_channels SET label = ? WHERE id = ?').run(patch.label?.trim() || null, id);
    return toChannel((await this.ctx.db.prepare('SELECT * FROM mkt_channels WHERE id = ?').get(id)) as ChannelRow);
  }

  // ── Bài đăng ─────────────────────────────────────────────────────────────
  private async fetchPosts(c: RocketClient, extra: Record<string, unknown>, cap: number): Promise<any[]> {
    const items: any[] = [];
    let cursor: string | undefined;
    while (items.length < cap) {
      const r: any = await c.callTool('list_posts', { limit: 100, ...extra, ...(cursor ? { cursor } : {}) });
      items.push(...arr(r, 'items'));
      cursor = r?.nextCursor || undefined;
      if (!cursor) break;
    }
    return items;
  }

  async syncPosts(c: RocketClient): Promise<void> {
    const chans = (await this.ctx.db.prepare("SELECT * FROM mkt_channels WHERE status != 'disconnected'").all()) as ChannelRow[];
    const bySocial = new Map(chans.filter((x) => x.social_account_id).map((x) => [x.social_account_id!, x]));
    const nowIso = this.now().toISOString();
    const [recent, upcoming] = [
      await this.fetchPosts(c, {}, 300),
      await this.fetchPosts(c, { status: 'scheduled', from: nowIso }, 300),
    ];
    const seenIds = new Set<string>();
    const ins = this.ctx.db.prepare(
      `INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, post_type, text, permalink, scheduled_at, published_at, error_message, external_post_id, sort_at, title, media_count)
       VALUES (@id,@channel_id,@channel_name,@platform,'scheduler',@status,@post_type,@text,@permalink,@scheduled_at,@published_at,@error_message,@ext,@sort_at,@title,@media_count)
       ON CONFLICT(id) DO UPDATE SET channel_id=excluded.channel_id, channel_name=excluded.channel_name, platform=excluded.platform, source=excluded.source,
         status=excluded.status, post_type=excluded.post_type, text=excluded.text, permalink=excluded.permalink, scheduled_at=excluded.scheduled_at,
         published_at=excluded.published_at, error_message=excluded.error_message, external_post_id=excluded.external_post_id, sort_at=excluded.sort_at,
         title=excluded.title, media_count=excluded.media_count`,
    );
    await this.ctx.db.transaction(async () => {
            for (const p of [...recent, ...upcoming]) {
              for (const t of arr(p.targets)) {
                const ch = bySocial.get(String(t.socialAccountId));
                if (!ch) continue;
                const id = `${ch.id}#${t.id}`;
                if (seenIds.has(id)) continue;
                seenIds.add(id);
                const status = POST_STATUSES.has(t.status) ? t.status : POST_STATUSES.has(p.status) ? p.status : 'draft';
                const scheduledAt = normIso(t.scheduledAt ?? p.scheduledAt);
                const publishedAt = normIso(t.publishedAt);
                await ins.run({
                              id, channel_id: ch.id, channel_name: ch.name, platform: ch.platform, status, post_type: t.postType ?? null,
                              text: String(t.textOverride || p.baseText || ''), permalink: t.permalink ?? null, scheduled_at: scheduledAt, published_at: publishedAt,
                              error_message: t.errorMessage ?? null, ext: t.externalPostId ? String(t.externalPostId) : null,
                              sort_at: publishedAt ?? scheduledAt ?? normIso(p.createdAt) ?? nowIso,
                              title: typeof t.settings?.title === 'string' && t.settings.title.trim() ? t.settings.title.trim() : null,
                              media_count: arr(t.mediaFileIds).length ? arr(t.mediaFileIds).length : arr(p.mediaFileIds).length,
                            });
              }
            }
            // Bài lên lịch đã bị xoá bên Rocket thì bỏ khỏi bảng.
            const stale = (await this.ctx.db.prepare("SELECT id FROM mkt_posts WHERE source='scheduler' AND status='scheduled'").all()) as { id: string }[];
            const del = this.ctx.db.prepare('DELETE FROM mkt_posts WHERE id = ?');
            for (const r of stale) if (!seenIds.has(r.id)) await del.run(r.id);
          })();

    await this.syncPagePosts(c, chans);
    await this.syncMessageStats(c).catch(() => { /* số tin nhắn không bắt buộc */ });
  }

  private async syncPagePosts(c: RocketClient, chans: ChannelRow[]) {
    const ins = this.ctx.db.prepare(
      `INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, post_type, text, permalink, scheduled_at, published_at, error_message, external_post_id, sort_at)
       VALUES (?,?,?,?,'page','published',NULL,?,?,NULL,?,NULL,?,?)
       ON CONFLICT(id) DO UPDATE SET channel_name=excluded.channel_name, text=excluded.text, permalink=excluded.permalink,
         published_at=excluded.published_at, external_post_id=excluded.external_post_id, sort_at=excluded.sort_at`,
    );
    for (const ch of chans.filter((x) => x.enabled && x.platform === 'facebook' && x.inbox_id)) {
      let res: any[];
      try { res = arr(await c.callTool('list_page_posts', { inboxId: ch.inbox_id }), 'items', 'data'); } catch (e) {
        if (e instanceof RocketError && e.kind === 'auth') throw e;
        continue;
      }
      for (const page of res) {
        if (page.error) continue;
        for (const p of arr(page.posts)) {
          const ext = String(p.id);
          const at = normIso(p.createdTime);
          if (!at) continue;
          await ins.run(`${ch.id}#page:${ext}`, ch.id, ch.name, ch.platform, String(p.message ?? ''), ext.includes('_') ? `https://www.facebook.com/${ext.split('_')[0]}/posts/${ext.split('_').slice(1).join('_')}` : `https://www.facebook.com/${ext}`, at, ext, at);
        }
      }
    }
    await this.dedupePages();
  }

  /** Bài đọc từ Page trùng bài đã có trong lịch Rocket (cùng mã bài ngoài) thì bỏ bản Page. */
  async dedupePages(): Promise<void> {
    await this.ctx.db.exec(
            `DELETE FROM mkt_posts WHERE source='page' AND EXISTS (
         SELECT 1 FROM mkt_posts s WHERE s.source='scheduler' AND s.external_post_id IS NOT NULL AND s.channel_id = mkt_posts.channel_id
           AND (s.external_post_id = mkt_posts.external_post_id
             OR s.external_post_id LIKE '%\\_' || mkt_posts.external_post_id ESCAPE '\\'
             OR mkt_posts.external_post_id LIKE '%\\_' || s.external_post_id ESCAPE '\\'))`,
          );
    // Reel/video: lịch lưu mã video, feed Page trả '<pageId>_<postId>' nên không khớp theo mã.
    // Khớp phụ: cùng kênh, cùng 120 ký tự đầu, đăng cách nhau dưới 15 phút.
    await this.ctx.db.exec(
            `DELETE FROM mkt_posts WHERE source='page' AND length(text) > 0 AND EXISTS (
         SELECT 1 FROM mkt_posts s WHERE s.source='scheduler' AND s.channel_id = mkt_posts.channel_id
           AND s.published_at IS NOT NULL AND substr(s.text, 1, 120) = substr(mkt_posts.text, 1, 120)
           AND abs(julianday(s.published_at) - julianday(mkt_posts.published_at)) * 1440 < 15)`,
          );
  }

  /** get_message_stats: {data:[{bucket, channel, eventType, count}]}; tổng = mọi message_*_sent, bot = message_bot_sent. */
  private async syncMessageStats(c: RocketClient) {
    const today = dayIn(this.now(), this.tz());
    const from = addDays(today, -(MESSAGE_DAYS - 1));
    const r: any = await c.callTool('get_message_stats', { from, to: today, groupBy: 'day_channel' });
    const rows = arr(r, 'data', 'items');
    const agg = new Map<string, { platform: string; day: string; total: number; bot: number }>();
    for (const x of rows) {
      const day = typeof x.bucket === 'string' ? x.bucket.slice(0, 10) : null;
      const type = String(x.eventType ?? '');
      if (!day || !/^message_.*sent$/.test(type)) continue;
      const platform = x.channel && x.channel !== 'unknown' ? mapPlatform(x.channel) : 'unknown';
      const k = `${day}|${platform}`;
      const a = agg.get(k) ?? { platform, day, total: 0, bot: 0 };
      a.total += num(x.count);
      if (type === 'message_bot_sent') a.bot += num(x.count);
      agg.set(k, a);
    }
    if (!Array.isArray(rows)) throw new Error('shape');
    await this.ctx.db.transaction(async () => {
            await this.ctx.db.prepare('DELETE FROM mkt_msg_daily WHERE day >= ?').run(from);
            const ins = this.ctx.db.prepare('INSERT INTO mkt_msg_daily (day, platform, total, bot) VALUES (?,?,?,?)');
            for (const a of agg.values()) await ins.run(a.day, a.platform, a.total, a.bot);
          })();
    this.setSetting(K_MSG_OK, this.now().toISOString());
  }

  async listPosts(q: MktPostsQuery): Promise<MktPost[]> {
    if (!this.connected()) return [];
    const where = ['c.enabled = 1'];
    const args: unknown[] = [];
    if (q.channelId) { where.push('p.channel_id = ?'); args.push(q.channelId); }
    if (q.platform) { where.push('p.platform = ?'); args.push(q.platform); }
    if (q.status) { where.push('p.status = ?'); args.push(q.status); }
    if (q.from) { where.push('p.sort_at >= ?'); args.push(q.from); }
    if (q.to) { where.push('p.sort_at <= ?'); args.push(q.to); }
    if (q.q) { where.push("p.text LIKE ? ESCAPE '\\'"); args.push(`%${q.q.replace(/[\\%_]/g, '\\$&')}%`); }
    const rows = (await this.ctx.db.prepare(
          `SELECT p.* FROM mkt_posts p JOIN mkt_channels c ON c.id = p.channel_id WHERE ${where.join(' AND ')} ORDER BY p.sort_at DESC, p.id LIMIT ?`,
        ).all(...args, q.limit ?? 100)) as PostRow[];
    const ids = rows.map((r) => r.id);
    const metrics = await metricsFor(this.ctx, ids);
    const media = await mediaFor(this.ctx, ids);
    const analysis = await analysisFor(this.ctx, ids);
    return rows.map((r) => {
      const p = toPost(r);
      const m = media.get(r.id);
      return {
        ...p,
        isVertical: m?.isVertical ?? (/\/reel\//.test(r.permalink ?? '') || r.post_type === 'reel'),
        lengthS: m?.lengthS ?? null,
        metrics: metrics.get(r.id) ?? null,
        analysis: analysis.get(r.id) ?? null,
      };
    });
  }

  async socialOverview(daysIn?: number, filter: { channelId?: string; platform?: string } = {}): Promise<MktSocialOverview> {
    const days = daysIn === 7 || daysIn === 90 ? daysIn : 30;
    const tz = this.tz();
    const nowD = this.now();
    const to = dayIn(nowD, tz);
    const from = addDays(to, -(days - 1));
    const connected = this.connected();
    const chans = connected ? (((await this.ctx.db.prepare("SELECT * FROM mkt_channels WHERE enabled = 1 ORDER BY name COLLATE NOCASE").all()) as ChannelRow[]).filter((x) => (!filter.channelId || x.id === filter.channelId) && (!filter.platform || x.platform === filter.platform))) : [];
    const ids = new Set(chans.map((x) => x.id));
    const posts = connected
      ? ((await this.ctx.db.prepare('SELECT * FROM mkt_posts WHERE sort_at >= ?').all(new Date(new Date(`${from}T00:00:00Z`).getTime() - 2 * 86400_000).toISOString())) as PostRow[]).filter((p) => ids.has(p.channel_id))
      : [];
    const nowIso = nowD.toISOString();
    const inRange = (iso: string | null) => { if (!iso) return false; const d = dayIn(iso, tz); return d >= from && d <= to; };

    const publishedByDay = new Map<string, number>();
    const stats = new Map(chans.map((c) => [c.id, { published: 0, upcoming: 0, failed: 0, last: null as string | null }]));
    for (const p of posts) {
      const s = stats.get(p.channel_id)!;
      if (p.status === 'published' || p.status === 'partial') {
        if (p.published_at && inRange(p.published_at)) {
          s.published++;
          const d = dayIn(p.published_at, tz);
          publishedByDay.set(d, (publishedByDay.get(d) ?? 0) + 1);
        }
      }
      if (p.status === 'published' && p.published_at && (!s.last || p.published_at > s.last)) s.last = p.published_at;
      if (p.status === 'failed' && inRange(p.scheduled_at ?? p.published_at)) s.failed++;
    }
    // Lịch sắp tới có thể nằm ngoài cửa sổ 2 ngày ở trên, nên đếm riêng.
    const upcomingRows = connected ? ((await this.ctx.db.prepare("SELECT channel_id FROM mkt_posts WHERE status='scheduled' AND scheduled_at >= ?").all(nowIso)) as { channel_id: string }[]) : [];
    for (const u of upcomingRows) { const s = stats.get(u.channel_id); if (s) s.upcoming++; }
    const lastAll = connected ? ((await this.ctx.db.prepare("SELECT channel_id, MAX(published_at) AS m FROM mkt_posts WHERE status='published' GROUP BY channel_id").all()) as { channel_id: string; m: string | null }[]) : [];
    for (const l of lastAll) { const s = stats.get(l.channel_id); if (s) s.last = l.m; }

    const hasMsg = connected && !!this.getSetting(K_MSG_OK);
    const msgRows = hasMsg ? ((await this.ctx.db.prepare('SELECT * FROM mkt_msg_daily WHERE day >= ? AND day <= ?').all(from, to)) as { day: string; platform: string; total: number; bot: number }[]) : [];
    const msgByDay = new Map<string, number>();
    let msgTotal = 0, msgBot = 0;
    for (const m of msgRows) { msgByDay.set(m.day, (msgByDay.get(m.day) ?? 0) + m.total); msgTotal += m.total; msgBot += m.bot; }

    const msgChannels = (platform: string) => chans.filter((c) => c.platform === platform && c.can_message);
    const channels = chans.map((c) => {
      const s = stats.get(c.id)!;
      const sole = c.can_message && msgChannels(c.platform).length === 1;
      return {
        channelId: c.id, channelName: c.name, platform: c.platform, avatarUrl: c.avatar_url,
        publishedInRange: s.published, scheduledUpcoming: s.upcoming, failedInRange: s.failed, lastPublishedAt: s.last,
        messagesSent: hasMsg && sole ? msgRows.filter((m) => m.platform === c.platform).reduce((a, m) => a + m.total, 0) : null,
      };
    });
    return {
      from, to,
      totals: {
        channels: chans.length,
        published: channels.reduce((a, c) => a + c.publishedInRange, 0),
        scheduledUpcoming: channels.reduce((a, c) => a + c.scheduledUpcoming, 0),
        failed: channels.reduce((a, c) => a + c.failedInRange, 0),
        messagesSent: hasMsg ? msgTotal : null,
        botMessagesSent: hasMsg ? msgBot : null,
      },
      daily: dayRange(from, to).map((day) => ({ day, published: publishedByDay.get(day) ?? 0, messagesSent: hasMsg ? (msgByDay.get(day) ?? 0) : null })),
      channels,
    };
  }
}

const services = new WeakMap<ServerContext, MarketingService>();
export function getMarketingService(ctx: ServerContext, deps?: Deps): MarketingService {
  let s = services.get(ctx);
  if (!s) { s = new MarketingService(ctx, deps); services.set(ctx, s); }
  return s;
}
