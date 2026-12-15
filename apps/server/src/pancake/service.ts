// Kênh Pancake trong hộp thư Chăm sóc: mỗi page Pancake là một nick (zalo_accounts.channel='pancake', id 'pk:<page_id>').
//
// Tin đến theo ba đường, đều đổ vào cùng hàm syncConversation (đọc tin qua API bằng token, không tin nội dung webhook):
//  1. Webhook: Pancake báo có tin -> đọc lại hội thoại đó (gom 1,5 giây).
//  2. Vòng quét bù mỗi 2 phút: hội thoại cập nhật sau lần quét trước (tin lọt khi máy tắt, tunnel rớt, webhook bị treo).
//  3. Đồng bộ lần đầu: hội thoại 30 ngày gần nhất, ghi như tin lịch sử (không chạy bot, không tăng chưa đọc).
// Tin mới của khách (trong 30 phút) đi qua ingestMessage như tin Zalo: bot GenBot, nháp, quy tắc chuyển người dùng chung.
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { PancakePage, ZaloAccount } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { ingestMessage } from '../care/ingest.js';
import { finalizeHistoryConversations, ingestHistoryMessage } from '../care/history.js';
import { catchUpBotTurns, scheduleBotTurn } from '../care/bot.js';
import { careDeliver } from '../care/wire.js';
import type { ExternalChannel, SendAttachment, SendOpts, SendResult } from '../zalo/manager.js';
import type { SendActor } from '../zalo/limits.js';
import type { NormalizedMessage } from '../zalo/types.js';
import { avatarUrl, maxContentIds, PancakeClient, PancakeError, parsePancakeTime, platformOf, type PancakeAuth, type PancakeAuthMode, type PancakeConversation, type PancakeUserPage } from './client.js';
import { applyPancakeTags, saveConversationMeta, savePageMeta, saveStaff, storedCustomerId } from './meta.js';
import { accountIdOf, normalizePancakeMessage } from './normalize.js';
import { seqMap } from '../lib/seq.js';


/** Khoá settings của token tài khoản Pancake (mã hoá). */
export const USER_TOKEN_KEY = 'pancake.userToken';

export const SWEEP_EVERY_MS = 2 * 60_000;
/** Tin khách mới hơn mốc này mới chạy bot; cũ hơn ghi như lịch sử. */
export const LIVE_WINDOW_MS = 30 * 60_000;
export const BACKFILL_DAYS = 30;
/** Trần số hội thoại đồng bộ lần đầu (mỗi hội thoại tốn 1 lần gọi; 600 lần ≈ 2,5 phút ở 4 lần/giây). */
export const BACKFILL_MAX_CONVERSATIONS = 600;
const SWEEP_MAX_PAGES = 10;
/** Thẻ, mẫu trả lời nhanh, nhân viên: đọc lại mỗi 30 phút (và ngay khi thêm page). */
export const META_EVERY_MS = 30 * 60_000;
const WEBHOOK_DEBOUNCE_MS = 1500;
/** Pancake chỉ nhận ảnh tối đa 500 KB. */
const IMAGE_LIMIT = 500 * 1024;

interface PageRow {
  account_id: string;
  page_id: string;
  platform: string;
  token_enc: string;
  webhook_secret: string;
  sweep_since_s: number | null;
  backfill_state: 'pending' | 'running' | 'done' | 'error';
  last_webhook_at: string | null;
  connect_status: string | null;
  last_error: string | null;
  auth_mode: PancakeAuthMode;
  page_name: string | null;
  role_in_page: string | null;
  meta_synced_at: string | null;
  meta_error: string | null;
}

export interface PancakeServiceOpts { client?: PancakeClient; cipher?: Cipher; now?: () => number; env?: NodeJS.ProcessEnv; shrinkImage?: (data: Buffer, filename: string) => Promise<Buffer | null>; debounceMs?: number }

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class PancakeService implements ExternalChannel {
  readonly client: PancakeClient;
  private readonly cipher: Cipher;
  private readonly now: () => number;
  private readonly env: NodeJS.ProcessEnv;
  private readonly shrink: (data: Buffer, filename: string) => Promise<Buffer | null>;
  private readonly debounceMs: number;
  private timer: NodeJS.Timeout | null = null;
  /** Đã gọi stop(): các vòng đang chạy dừng sớm. */
  private halted = false;
  /** Hội thoại đang chờ đọc lại sau webhook: key = account|conversation. */
  private pending = new Map<string, NodeJS.Timeout>();
  /** Một lần đọc mỗi hội thoại; lần gọi trùng lúc đang chạy thì chạy lại một lần sau đó. */
  private running = new Map<string, Promise<void>>();
  private again = new Set<string>();
  private busyPages = new Set<string>();

  constructor(private readonly ctx: ServerContext, opts: PancakeServiceOpts = {}) {
    this.client = opts.client ?? new PancakeClient();
    this.cipher = opts.cipher ?? createCipher();
    this.now = opts.now ?? Date.now;
    this.env = opts.env ?? process.env;
    this.shrink = opts.shrinkImage ?? shrinkWithSips;
    this.debounceMs = opts.debounceMs ?? WEBHOOK_DEBOUNCE_MS;
  }

  // ---------- vòng đời ----------

  start(): void {
    if (this.timer) return;
    this.halted = false;
    // Lần đầu: page chưa đồng bộ thì kéo lịch sử, page đã có thì quét bù phần lọt lúc server tắt.
    void this.tick();
    this.timer = setInterval(() => void this.tick(), SWEEP_EVERY_MS);
    this.timer.unref?.();
  }

  stop(): void {
    this.halted = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const t of this.pending.values()) clearTimeout(t);
    this.pending.clear();
  }

  /** Một nhịp: mỗi page hoặc đồng bộ lần đầu, hoặc quét bù. Không ném lỗi. */
  async tick(): Promise<void> {
    for (const p of await this.rows()) {
      if (this.halted) return;
      if (this.busyPages.has(p.account_id)) continue;
      // 'running' mà không có vòng nào đang chạy = server tắt giữa chừng; 'error' = thử lại (thường là token, mỗi lần 1 lệnh gọi).
      if (p.backfill_state === 'done') void this.sweep(p.account_id);
      else void this.backfill(p.account_id);
      if (!p.meta_synced_at || this.now() - Date.parse(p.meta_synced_at) >= META_EVERY_MS) void this.syncMeta(p.account_id);
    }
  }

  // ---------- đọc ----------

  private async rows(): Promise<PageRow[]> {
    return (await this.ctx.db.prepare('SELECT * FROM pancake_pages ORDER BY created_at').all()) as PageRow[];
  }
  private row(accountId: string): PageRow | undefined {
    return (this.ctx.db.prepare('SELECT * FROM pancake_pages WHERE account_id=?').get(accountId)) as PageRow | undefined;
  }
  private auth(p: PageRow): PancakeAuth { return { mode: p.auth_mode === 'user' ? 'user' : 'page', token: this.cipher.decrypt(p.token_enc) }; }

  /** Token tài khoản đã lưu trong AIOS (settings, mã hoá). */
  private savedUserToken(): string | null {
    const v = (this.ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(USER_TOKEN_KEY) as {value: string} | undefined)?.value;
    if (!v) return null;
    try { return this.cipher.decrypt(v); } catch { return null; }
  }
  private envToken(): string | null {
    const t = (this.env.PANCAKE_USER_ACCESS_TOKEN ?? '').trim();
    return t.length >= 10 ? t : null;
  }
  /** Token tài khoản mặc định: bản lưu trong AIOS (nhập ở tab Tài khoản), không có thì PANCAKE_USER_ACCESS_TOKEN trong .env. */
  userToken(): string | null { return this.savedUserToken() ?? this.envToken(); }
  userTokenStatus(): { source: 'saved' | 'env' | null; last4: string | null } {
    const saved = this.savedUserToken();
    if (saved) return { source: 'saved', last4: saved.slice(-4) };
    const env = this.envToken();
    return env ? { source: 'env', last4: env.slice(-4) } : { source: null, last4: null };
  }
  /** Lưu token tài khoản (kiểm bằng cách tải danh sách page trước). null = xoá bản lưu, quay về .env. */
  async saveUserToken(token: string | null): Promise<{ ok: true } | { ok: false; status: 400 | 502; error: string }> {
    if (token === null) { this.ctx.db.prepare('DELETE FROM settings WHERE key=?').run(USER_TOKEN_KEY); return { ok: true }; }
    try {
      await this.client.userPages(token);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, status: e instanceof PancakeError && (e.status === 401 || e.status === 403) ? 400 : 502, error: `Pancake không nhận token này: ${msg}` };
    }
    this.ctx.db.prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(USER_TOKEN_KEY, this.cipher.encrypt(token));
    return { ok: true };
  }

  owns(accountId: string): boolean { return accountId.startsWith('pk:'); }

  /** Địa chỉ công khai để Pancake gọi vào: PANCAKE_WEBHOOK_BASE_URL (nếu chỉ mở riêng đường webhook) hoặc AIOS_PUBLIC_URL. */
  private publicBase(): string | null {
    const raw = (this.env.PANCAKE_WEBHOOK_BASE_URL || this.env.AIOS_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    return /^https?:\/\//.test(raw) ? raw : null;
  }

  async list(): Promise<PancakePage[]> {
    const base = this.publicBase();
    return (await seqMap((await this.rows()), async (p) => {
      const acc = (await this.ctx.db.prepare('SELECT label, send_enabled FROM zalo_accounts WHERE id=?').get(p.account_id)) as { label: string; send_enabled: number } | undefined;
      const label = acc?.label ?? p.page_id;
      const webhookPath = `/api/hooks/pancake/${p.webhook_secret}`;
      return {
        accountId: p.account_id, pageId: p.page_id, platform: p.platform, label,
        webhookUrl: base ? `${base}${webhookPath}` : null, webhookPath,
        backfillState: p.backfill_state, lastWebhookAt: p.last_webhook_at,
        lastSweepAt: p.sweep_since_s ? new Date(p.sweep_since_s * 1000).toISOString() : null,
        connectStatus: p.connect_status, lastError: p.last_error,
        authMode: p.auth_mode === 'user' ? 'user' : 'page', pageName: p.page_name, roleInPage: p.role_in_page,
        metaSyncedAt: p.meta_synced_at, metaError: p.meta_error,
        tagCount: ((await this.ctx.db.prepare('SELECT COUNT(*) AS n FROM care_tags WHERE account_id=?').get(p.account_id)) as { n: number }).n,
        quickReplyCount: ((await this.ctx.db.prepare('SELECT COUNT(*) AS n FROM care_quick_replies WHERE account_id=?').get(p.account_id)) as { n: number }).n,
        readOnly: !acc?.send_enabled,
      };
    }));
  }

  describe(base: ZaloAccount): ZaloAccount {
    const p = this.row(base.id);
    if (!p) return base;
    const day = new Date(this.now()); day.setHours(0, 0, 0, 0);
    const sentToday = ((this.ctx.db.prepare("SELECT COUNT(*) AS n FROM zalo_messages WHERE account_id=? AND sender IN ('operator','agent') AND sent_at>=?").get(base.id, day.toISOString())) as { n: number }).n;
    return {
      ...base,
      channel: 'pancake',
      platform: p.platform,
      displayName: base.displayName ?? base.label,
      connection: p.connect_status === 'disconnected' ? 'disconnected' : 'connected',
      lastError: p.last_error,
      warmupWeek: 0,
      sentToday,
      dailyCap: 0, // không áp trần gửi kiểu nick Zalo; giới hạn do Facebook/Zalo OA đặt
      quietNow: false,
    };
  }

  // ---------- thêm / gỡ page ----------

  /** Thêm page: thử token bằng một lần đọc hội thoại, rồi lưu và kéo lịch sử nền. */
  async addPage(v: { pageId: string; token: string; label?: string; authMode?: PancakeAuthMode; pageName?: string | null; role?: string | null; readOnly?: boolean }): Promise<{ ok: true; page: PancakePage } | { ok: false; status: 400 | 409 | 502; error: string }> {
    const db = this.ctx.db;
    const accountId = accountIdOf(v.pageId);
    const mode: PancakeAuthMode = v.authMode === 'user' ? 'user' : 'page';
    if (await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(accountId)) return { ok: false, status: 409, error: 'Page này đã được thêm.' };
    try {
      await this.client.conversationsPage(v.pageId, { mode, token: v.token });
    } catch (e) {
      return { ok: false, status: e instanceof PancakeError && e.status < 500 ? 400 : 502, error: `Không đọc được page bằng token này: ${errText(e)}` };
    }
    const platform = platformOf(v.pageId);
    const label = v.label?.trim() || v.pageName?.trim() || `${PLATFORM_LABEL[platform] ?? platform} ${v.pageId.replace(/^[a-z]+_/, '').slice(-6)}`;
    db.transaction(() => {
            // Chỉ đọc (send_enabled=0): không gửi tin, không gắn/gỡ thẻ, không đánh dấu đã đọc trên Pancake.
            db.prepare("INSERT INTO zalo_accounts (id, label, channel, send_enabled, warmup_enabled) VALUES (?, ?, 'pancake', ?, 0)").run(accountId, label, v.readOnly ? 0 : 1);
            db.prepare('INSERT INTO pancake_pages (account_id, page_id, platform, token_enc, webhook_secret, auth_mode, page_name, role_in_page) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
                      .run(accountId, v.pageId, platform, this.cipher.encrypt(v.token), crypto.randomBytes(24).toString('base64url'), mode, v.pageName ?? null, v.role ?? null);
            // Bot tắt lúc đầu: chủ xem hội thoại đồng bộ về, ghép bot rồi mới bật ở tab Bot (tránh bot trả lời cả fanpage ngay khi nối).
            db.prepare("INSERT OR IGNORE INTO care_account_assignments (account_id, dm_mode, group_mode) VALUES (?, 'observe', 'observe')").run(accountId);
          })();
    this.ctx.log(`[pancake] thêm page ${v.pageId} (${platform}, token ${mode === 'user' ? 'tài khoản' : 'page'})`);
    if (this.timer) { void this.syncMeta(accountId); void this.backfill(accountId); }
    return { ok: true, page: (await this.list()).find((p) => p.accountId === accountId)! };
  }

  /** Thay token (khi đã tạo lại token trên Pancake). */
  async updateToken(accountId: string, token: string): Promise<{ ok: true } | { ok: false; status: 400 | 404 | 502; error: string }> {
    const p = await this.row(accountId);
    if (!p) return { ok: false, status: 404, error: 'Không tìm thấy page.' };
    try { await this.client.conversationsPage(p.page_id, { mode: 'page', token }); } catch (e) {
      return { ok: false, status: e instanceof PancakeError && e.status < 500 ? 400 : 502, error: `Không đọc được page bằng token này: ${errText(e)}` };
    }
    // Token page thay token tài khoản (nếu đang dùng): đủ quyền gửi tin, gắn thẻ qua Public API.
    await this.ctx.db.prepare("UPDATE pancake_pages SET token_enc=?, auth_mode='page', last_error=NULL WHERE account_id=?").run(this.cipher.encrypt(token), accountId);
    return { ok: true };
  }

  // ---------- token tài khoản ----------

  /** Các page token tài khoản thấy được (token rỗng = dùng PANCAKE_USER_ACCESS_TOKEN), đánh dấu page đã nối. */
  async userPages(token?: string | null): Promise<{ ok: true; pages: (PancakeUserPage & { added: boolean })[] } | { ok: false; status: 400 | 502; error: string }> {
    const t = token?.trim() || this.userToken();
    if (!t) return { ok: false, status: 400, error: 'Chưa có token tài khoản: dán token hoặc đặt PANCAKE_USER_ACCESS_TOKEN trong .env.' };
    try {
      const pages = await this.client.userPages(t);
      const added = new Set((await this.rows()).map((r) => r.page_id));
      return { ok: true, pages: pages.map((p) => ({ ...p, added: added.has(p.id) })) };
    } catch (e) {
      return { ok: false, status: e instanceof PancakeError && e.status < 500 ? 400 : 502, error: `Không đọc được danh sách page: ${errText(e)}` };
    }
  }

  /** Nối nhiều page bằng token tài khoản. Page đã nối thì bỏ qua. */
  async addUserPages(pageIds: string[], token?: string | null, opts: { readOnly?: boolean } = {}): Promise<{ ok: true; added: string[]; errors: { pageId: string; error: string }[] } | { ok: false; status: 400 | 502; error: string }> {
    const t = token?.trim() || this.userToken();
    if (!t) return { ok: false, status: 400, error: 'Chưa có token tài khoản.' };
    const listed = await this.userPages(t);
    if (!listed.ok) return listed;
    const byId = new Map(listed.pages.map((p) => [p.id, p]));
    const added: string[] = [];
    const errors: { pageId: string; error: string }[] = [];
    for (const id of pageIds) {
      const p = byId.get(id);
      if (!p) { errors.push({ pageId: id, error: 'Token này không có quyền với page.' }); continue; }
      if (p.added) continue;
      const r = await this.addPage({ pageId: id, token: t, authMode: 'user', pageName: p.name, role: p.role, readOnly: opts.readOnly });
      if (r.ok) added.push(id); else errors.push({ pageId: id, error: r.error });
    }
    return { ok: true, added, errors };
  }

  // ---------- thẻ, mẫu trả lời nhanh, nhân viên ----------

  /** Đọc lại thẻ, mẫu trả lời nhanh và nhân viên của page. Không ném lỗi (ghi meta_error). */
  async syncMeta(accountId: string): Promise<boolean> {
    const p = await this.row(accountId);
    if (!p) return false;
    const db = this.ctx.db;
    try {
      const auth = this.auth(p);
      const meta = await this.client.pageMeta(p.page_id, auth);
      await savePageMeta(this.ctx, accountId, meta);
      try { await saveStaff(this.ctx, accountId, await this.client.users(p.page_id, auth)); } catch (e) { this.ctx.log(`[pancake] ${accountId}: không đọc được nhân viên: ${errText(e)}`); }
      // Thẻ mới về: gắn lại theo id thô đã lưu (hội thoại có thẻ trước khi biết tên thẻ).
      const rows = (await db.prepare("SELECT thread_id, raw_tag_ids FROM pancake_threads WHERE account_id=? AND raw_tag_ids<>'[]'").all(accountId)) as { thread_id: number; raw_tag_ids: string }[];
      for (const r of rows) await applyPancakeTags(this.ctx, accountId, r.thread_id, JSON.parse(r.raw_tag_ids) as string[]);
      await db.prepare('UPDATE pancake_pages SET meta_synced_at=?, meta_error=NULL WHERE account_id=?').run(new Date(this.now()).toISOString(), accountId);
      return true;
    } catch (e) {
      // Ghi mốc để không gọi lại mỗi 2 phút khi lỗi (vd token page thiếu quyền đọc mẫu).
      await db.prepare('UPDATE pancake_pages SET meta_synced_at=?, meta_error=? WHERE account_id=?').run(new Date(this.now()).toISOString(), errText(e), accountId);
      this.ctx.log(`[pancake] ${accountId}: không đồng bộ được thẻ/mẫu: ${errText(e)}`);
      return false;
    }
  }

  /**
   * Đổi thẻ của một hội thoại thành tagIds (id care_tags). Thẻ nguồn Pancake được gắn/gỡ trên Pancake trước;
   * Pancake từ chối thì không đổi gì và trả lỗi. Thẻ AIOS (local) chỉ đổi trong app.
   */
  async setThreadTags(threadId: number, tagIds: number[]): Promise<{ ok: true } | { ok: false; status: 404 | 400 | 403 | 502; error: string }> {
    const db = this.ctx.db;
    const th = (await db.prepare('SELECT id, account_id, peer_id FROM zalo_threads WHERE id=?').get(threadId)) as { id: number; account_id: string; peer_id: string } | undefined;
    if (!th) return { ok: false, status: 404, error: 'Không tìm thấy hội thoại.' };
    const tags = (await db.prepare('SELECT id, source, ext_id FROM care_tags WHERE account_id=?').all(th.account_id)) as { id: number; source: string; ext_id: string | null }[];
    const byId = new Map(tags.map((t) => [Number(t.id), t]));
    for (const id of tagIds) if (!byId.has(id)) return { ok: false, status: 400, error: 'Thẻ không thuộc page/nick của hội thoại này.' };
    const cur = new Set(((await db.prepare('SELECT tag_id FROM care_thread_tags WHERE thread_id=?').all(threadId)) as { tag_id: number }[]).map((r) => Number(r.tag_id)));
    const want = new Set(tagIds);
    const add = [...want].filter((x) => !cur.has(x));
    const del = [...cur].filter((x) => !want.has(x));
    const p = this.owns(th.account_id) ? await this.row(th.account_id) : undefined;
    if (p && [...add, ...del].some((id) => byId.get(id)?.source === 'pancake') && !(await this.writable(th.account_id))) {
      return { ok: false, status: 403, error: 'Page đang chỉ đọc: không đổi thẻ Pancake. Bật gửi tin của page để cho phép.' };
    }
    if (p) {
      const auth = this.auth(p);
      try {
        for (const [ids, action] of [[add, 'add'], [del, 'remove']] as const) {
          for (const id of ids) {
            const t = byId.get(id);
            if (t?.source === 'pancake' && t.ext_id) await this.client.setTag(p.page_id, auth, th.peer_id, t.ext_id, action);
          }
        }
      } catch (e) {
        return { ok: false, status: 502, error: `Pancake không nhận thay đổi thẻ: ${errText(e)}${p.auth_mode === 'user' ? ' (page đang nối bằng token tài khoản; đổi sang token page để gắn thẻ ổn định)' : ''}` };
      }
    }
    db.transaction(() => {
      for (const id of del) db.prepare('DELETE FROM care_thread_tags WHERE thread_id=? AND tag_id=?').run(threadId, id);
      for (const id of add) db.prepare('INSERT INTO care_thread_tags (thread_id, tag_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(threadId, id);
      if (p) {
        const raw = tagIds.map((id) => byId.get(id)).filter((t) => t?.source === 'pancake' && t.ext_id).map((t) => t!.ext_id!);
        db.prepare('UPDATE pancake_threads SET raw_tag_ids=? WHERE thread_id=?').run(JSON.stringify(raw), threadId);
      }
    })();
    return { ok: true };
  }

  /** Page có được ghi lên Pancake không (gửi tin, gắn thẻ, đánh dấu đã đọc). Tắt gửi = chỉ đọc. */
  async writable(accountId: string): Promise<boolean> {
    const r = (await this.ctx.db.prepare('SELECT send_enabled FROM zalo_accounts WHERE id=?').get(accountId)) as { send_enabled: number } | undefined;
    return !!r?.send_enabled;
  }

  /** Đánh dấu đã đọc trên Pancake (không chặn, lỗi chỉ ghi log). Page chỉ đọc thì bỏ qua. */
  async markReadRemote(threadId: number): Promise<void> {
    const th = (await this.ctx.db.prepare('SELECT account_id, peer_id FROM zalo_threads WHERE id=?').get(threadId)) as { account_id: string; peer_id: string } | undefined;
    if (!th || !this.owns(th.account_id)) return;
    const p = await this.row(th.account_id);
    if (!p || !(await this.writable(th.account_id))) return;
    try {
      await this.client.markRead(p.page_id, this.auth(p), th.peer_id);
      await this.ctx.db.prepare('UPDATE pancake_threads SET unread_count=0, seen=1 WHERE thread_id=?').run(threadId);
    } catch (e) { this.ctx.log(`[pancake] đánh dấu đọc lỗi: ${errText(e)}`); }
  }

  /** Gỡ page: xoá nick cùng hội thoại/tin đã đồng bộ (dữ liệu gốc vẫn còn trên Pancake). */
  remove(accountId: string): boolean {
    if (!this.row(accountId)) return false;
    this.ctx.db.prepare('DELETE FROM zalo_accounts WHERE id=?').run(accountId);
    return true;
  }

  syncHistory(accountId: string): 'started' | 'busy' | 'not_found' | 'not_connected' {
    const p = this.row(accountId);
    if (!p) return 'not_found';
    if (this.busyPages.has(accountId)) return 'busy';
    void (p.backfill_state === 'done' ? this.sweep(accountId) : this.backfill(accountId));
    return 'started';
  }

  // ---------- webhook ----------

  /**
   * Webhook của Pancake (không có chữ ký). Chỉ dùng page_id + id hội thoại để biết cần đọc lại gì; nội dung tin đọc lại qua API.
   * Trả false nếu mã bí mật không khớp page nào.
   */
  async webhook(secret: string, body: any): Promise<boolean> {
    const p = (await this.rows()).find((r) => safeEqual(r.webhook_secret, secret));
    if (!p) return false;
    const db = this.ctx.db;
    await db.prepare("UPDATE pancake_pages SET last_webhook_at=? WHERE account_id=?").run(new Date(this.now()).toISOString(), p.account_id);
    if (!body || typeof body !== 'object' || (body.page_id && String(body.page_id) !== p.page_id)) return true;
    const ev = String(body.event_type ?? '');
    if (ev === 'connect_status') {
      const st = String(body.data?.connect_status ?? '');
      if (st) await db.prepare('UPDATE pancake_pages SET connect_status=?, last_error=? WHERE account_id=?').run(st, st === 'disconnected' ? 'Page mất kết nối với nền tảng, cần kết nối lại trong Pancake.' : null, p.account_id);
      return true;
    }
    if (ev !== 'messaging' && ev !== 'conversation') return true;
    const conv = body.data?.conversation;
    const convId = String(body.data?.message?.conversation_id ?? conv?.id ?? '');
    const type = String(conv?.type ?? body.data?.message?.type ?? 'INBOX');
    if (!convId || type !== 'INBOX') return true; // bình luận/livestream: chưa xử lý
    // Sự kiện 'conversation' (gắn thẻ, gán người, đánh dấu đọc…): hội thoại đã có thì chỉ ghi meta, khỏi đọc lại tin.
    if (ev === 'conversation' && conv && await saveConversationMeta(this.ctx, p.account_id, { ...conv, id: convId, version: conv.version ?? null })) return true;
    if (ev === 'conversation' && await db.prepare('SELECT 1 FROM zalo_threads WHERE account_id=? AND peer_id=?').get(p.account_id, convId)) return true;
    this.queueConversation(p.account_id, convId);
    return true;
  }

  private queueConversation(accountId: string, convId: string): void {
    const key = `${accountId}|${convId}`;
    const old = this.pending.get(key);
    if (old) clearTimeout(old);
    const t = setTimeout(() => {
      this.pending.delete(key);
      void this.syncConversation(accountId, convId, 'live').catch(async (e) => await this.fail(accountId, e));
    }, this.debounceMs);
    t.unref?.();
    this.pending.set(key, t);
  }

  private async fail(accountId: string, e: unknown): Promise<void> {
    const msg = errText(e);
    this.ctx.log(`[pancake] ${accountId}: ${msg}`);
    await this.ctx.db.prepare('UPDATE pancake_pages SET last_error=? WHERE account_id=?').run(msg, accountId);
  }

  // ---------- đồng bộ ----------

  /** Đọc 30 tin mới nhất của một hội thoại và ghi phần còn thiếu. mode 'history': ghi hết như lịch sử. */
  async syncConversation(accountId: string, convId: string, mode: 'live' | 'history', meta?: PancakeConversation): Promise<void> {
    const key = `${accountId}|${convId}`;
    const cur = this.running.get(key);
    if (cur) { this.again.add(key); return cur; }
    const run = (async () => {
      try {
        await this.doSyncConversation(accountId, convId, mode, meta);
        while (this.again.delete(key)) await this.doSyncConversation(accountId, convId, mode, meta);
      } finally {
        this.running.delete(key);
      }
    })();
    this.running.set(key, run);
    return run;
  }

  private async doSyncConversation(accountId: string, convId: string, mode: 'live' | 'history', meta?: PancakeConversation): Promise<string[]> {
    const p = await this.row(accountId);
    if (!p) return [];
    const auth = this.auth(p);
    // Token tài khoản: Pancake cần id khách (uuid) để trả tin.
    const pkCustomer = auth.mode === 'user' ? (meta?.customers?.[0]?.id ?? await storedCustomerId(this.ctx, accountId, convId)) : null;
    if (auth.mode === 'user' && !pkCustomer) throw new Error(`Chưa biết id khách của hội thoại ${convId}; chờ vòng quét sau.`);
    const res = await this.client.messages(p.page_id, auth, convId, undefined, pkCustomer);
    const customerId = res.conv_from?.id ?? meta?.from?.id ?? null;
    const msgs = res.messages
      .flatMap((m) => normalizePancakeMessage(accountId, p.page_id, convId, customerId, m))
      .sort((a, b) => a.sentAtMs - b.sentAtMs || (a.extId < b.extId ? -1 : 1));
    const nowMs = this.now();
    const created: number[] = [];
    const deliver = careDeliver(this.ctx);
    for (const m of msgs) {
      if (await this.known(m)) continue;
      if (m.isSelf && await this.matchOwnSend(m)) continue;
      if (mode === 'live' && nowMs - m.sentAtMs <= LIVE_WINDOW_MS) {
        await ingestMessage(this.ctx, m, { onCustomerMessage: (id) => scheduleBotTurn(this.ctx, id, deliver) });
      } else {
        const r = await ingestHistoryMessage(this.ctx, m);
        if (r.createdConversationId) created.push(r.createdConversationId);
      }
    }
    if (created.length) await finalizeHistoryConversations(this.ctx, accountId, created, nowMs);
    await this.fillProfile(p, convId, customerId, res.conv_from?.name ?? meta?.from?.name ?? null, meta);
    if (meta) await saveConversationMeta(this.ctx, accountId, meta);
    await this.ctx.db.prepare('UPDATE pancake_pages SET last_error=NULL WHERE account_id=? AND last_error IS NOT NULL AND connect_status IS NOT \'disconnected\'').run(accountId);
    return msgs.map((m) => m.extId);
  }

  /** Tin đã có (theo id Pancake). */
  private async known(m: NormalizedMessage): Promise<boolean> {
    return !!await this.ctx.db.prepare('SELECT 1 FROM zalo_messages WHERE account_id=? AND (ext_id=? OR cli_msg_id=?)').get(m.accountId, m.extId, m.extId);
  }

  /**
   * Tin của page do chính app gửi (bot/người trong app) quay về qua API, có thể khác id API gửi trả về:
   * gắn id vào dòng đã lưu thay vì ghi thêm. Đang gửi dở (outbox pending) thì bỏ qua lần này, dòng gửi sẽ tự ghi.
   */
  private async matchOwnSend(m: NormalizedMessage): Promise<boolean> {
    const db = this.ctx.db;
    const th = (await db.prepare('SELECT id FROM zalo_threads WHERE account_id=? AND peer_id=?').get(m.accountId, m.peerId)) as { id: number } | undefined;
    if (!th) return false;
    const lo = new Date(m.sentAtMs - 10 * 60_000).toISOString();
    const hi = new Date(m.sentAtMs + 10 * 60_000).toISOString();
    const row = (await db.prepare(
          `SELECT id FROM zalo_messages WHERE thread_id=? AND sender IN ('operator','agent') AND cli_msg_id IS NULL
         AND ((kind='text' AND text=?) OR (kind<>'text' AND kind=?)) AND sent_at BETWEEN ? AND ? ORDER BY id LIMIT 1`,
        ).get(th.id, m.text, m.msgKind, lo, hi)) as { id: number } | undefined;
    if (row) {
      await db.prepare('UPDATE zalo_messages SET cli_msg_id=?, media_json=COALESCE(media_json, ?) WHERE id=?').run(m.extId, m.media ? JSON.stringify(m.media) : null, row.id);
      return true;
    }
    const conv = (await db.prepare('SELECT id FROM care_conversations WHERE thread_id=?').get(th.id)) as { id: number } | undefined;
    const since = new Date(this.now() - 2 * 60_000).toISOString().replace('T', ' ').slice(0, 19);
    return !!(conv && await db.prepare("SELECT 1 FROM care_outbox WHERE conversation_id=? AND state='pending' AND created_at>=?").get(conv.id, since));
  }

  /** Tên, ảnh, SĐT của khách cho hội thoại còn thiếu. */
  private async fillProfile(p: PageRow, convId: string, customerId: string | null, name: string | null, meta?: PancakeConversation): Promise<void> {
    const phone = meta?.recent_phone_numbers?.find((x) => x.phone_number)?.phone_number ?? null;
    await this.ctx.db.prepare(
            `UPDATE zalo_threads SET name=CASE WHEN name='' THEN COALESCE(?, name) ELSE name END,
         avatar=COALESCE(avatar, ?), phone=COALESCE(NULLIF(phone, ''), ?) WHERE account_id=? AND peer_id=?`,
          ).run(name || null, customerId ? avatarUrl(p.page_id, customerId) : null, phone, p.account_id, convId);
  }

  /** Quét hội thoại cập nhật sau lần quét trước rồi đọc những hội thoại có tin mới. */
  async sweep(accountId: string): Promise<void> {
    if (this.busyPages.has(accountId)) return;
    const p = await this.row(accountId);
    if (!p) return;
    this.busyPages.add(accountId);
    const startS = Math.floor(this.now() / 1000);
    try {
      const since = (p.sweep_since_s ?? startS - 3600) - 300; // chồng 5 phút cho lệch đồng hồ
      const auth = this.auth(p);
      let cursor: string | null = null;
      let changed = 0;
      for (let page = 0; page < SWEEP_MAX_PAGES; page++) {
        const { conversations: convs, next } = await this.client.conversationsPage(p.page_id, auth, cursor, { since });
        for (const c of convs) {
          if (this.halted) return;
          if ((parsePancakeTime(c.updated_at) ?? Infinity) / 1000 < since) continue;
          // Không có tin mới vẫn ghi meta (thẻ, người được gán, chưa đọc có thể đã đổi trên Pancake).
          if (!await this.hasNewer(accountId, c)) {
            // Sau webhook tin mới, lần quét API có thể là lần đầu nhận được SĐT của khách.
            if (c.recent_phone_numbers?.length) await this.fillProfile(p, c.id, c.from?.id ?? null, c.from?.name ?? null, c);
            await saveConversationMeta(this.ctx, accountId, c);
            continue;
          }
          await this.syncConversation(accountId, c.id, 'live', c);
          changed++;
        }
        const oldest = convs[convs.length - 1];
        if (!next || !oldest || (parsePancakeTime(oldest.updated_at) ?? 0) / 1000 < since) break;
        cursor = next;
      }
      await this.ctx.db.prepare('UPDATE pancake_pages SET sweep_since_s=? WHERE account_id=?').run(startS, accountId);
      if (changed) {
        const n = await catchUpBotTurns(this.ctx, accountId, careDeliver(this.ctx), this.now());
        if (n) this.ctx.log(`[pancake] trả lời bù ${n} hội thoại của ${accountId}`);
      }
    } catch (e) {
      await this.fail(accountId, e);
    } finally {
      this.busyPages.delete(accountId);
    }
  }

  /** Hội thoại có hoạt động mới hơn tin cuối đã lưu (hoặc chưa có trong app). */
  private async hasNewer(accountId: string, c: PancakeConversation): Promise<boolean> {
    const th = (await this.ctx.db.prepare('SELECT last_message_at FROM zalo_threads WHERE account_id=? AND peer_id=?').get(accountId, c.id)) as { last_message_at: string | null } | undefined;
    if (!th?.last_message_at) return true;
    const upd = parsePancakeTime(c.updated_at);
    return upd === null || upd > Date.parse(th.last_message_at) + 1000;
  }

  /** Đồng bộ lần đầu: hội thoại BACKFILL_DAYS ngày gần nhất, mỗi hội thoại 30 tin cuối, ghi như lịch sử. */
  async backfill(accountId: string): Promise<void> {
    if (this.busyPages.has(accountId)) return;
    const p = await this.row(accountId);
    if (!p) return;
    this.busyPages.add(accountId);
    const db = this.ctx.db;
    const startS = Math.floor(this.now() / 1000);
    await db.prepare("UPDATE pancake_pages SET backfill_state='running' WHERE account_id=?").run(accountId);
    try {
      const auth = this.auth(p);
      const since = startS - BACKFILL_DAYS * 86400;
      let cursor: string | null = null;
      let done = 0;
      outer: for (;;) {
        const { conversations: convs, next } = await this.client.conversationsPage(p.page_id, auth, cursor, { since });
        for (const c of convs) {
          if (this.halted) return;
          if (done >= BACKFILL_MAX_CONVERSATIONS) break outer;
          // API của web (token tài khoản) không lọc theo since: dừng khi tới hội thoại cũ hơn mốc.
          if ((parsePancakeTime(c.updated_at) ?? Infinity) / 1000 < since) break outer;
          try { await this.syncConversation(accountId, c.id, 'history', c); } catch (e) { this.ctx.log(`[pancake] bỏ qua hội thoại ${c.id}: ${errText(e)}`); }
          done++;
        }
        if (!next) break;
        cursor = next;
      }
      await db.prepare("UPDATE pancake_pages SET backfill_state='done', sweep_since_s=?, last_error=NULL WHERE account_id=?").run(startS, accountId);
      this.ctx.log(`[pancake] đồng bộ xong ${done} hội thoại của ${p.page_id}`);
      const n = await catchUpBotTurns(this.ctx, accountId, careDeliver(this.ctx), this.now());
      if (n) this.ctx.log(`[pancake] trả lời bù ${n} hội thoại của ${accountId}`);
    } catch (e) {
      await db.prepare("UPDATE pancake_pages SET backfill_state='error' WHERE account_id=?").run(accountId);
      await this.fail(accountId, e);
    } finally {
      this.busyPages.delete(accountId);
    }
  }

  // ---------- gửi ----------

  async send(accountId: string, threadId: number, text: string, _actor: SendActor, files: SendAttachment[], opts: SendOpts): Promise<SendResult> {
    const db = this.ctx.db;
    const p = await this.row(accountId);
    if (!p) return { ok: false, code: 'NOT_CONNECTED', message: 'Không tìm thấy page Pancake.' };
    const acc = (await db.prepare('SELECT send_enabled FROM zalo_accounts WHERE id=?').get(accountId)) as { send_enabled: number } | undefined;
    if (!acc?.send_enabled) return { ok: false, code: 'SEND_OFF', message: 'Page này đang tắt gửi tin.' };
    if (await db.prepare('SELECT 1 FROM zalo_optouts WHERE account_id=? AND thread_id=?').get(accountId, threadId)) return { ok: false, code: 'OPTOUT', message: 'Khách đã nhờ không nhắn nữa.' };
    const th = (await db.prepare('SELECT peer_id FROM zalo_threads WHERE id=? AND account_id=?').get(threadId, accountId)) as { peer_id: string } | undefined;
    if (!th) return { ok: false, code: 'ERROR', message: 'Không tìm thấy hội thoại.' };
    if (opts.sticker) return { ok: false, code: 'ERROR', message: 'Kênh Pancake chưa hỗ trợ gửi sticker.' };
    const replyId = opts.quote?.msgId && !opts.quote.msgId.includes('#') ? opts.quote.msgId : undefined;
    const sentAt = new Date(this.now()).toISOString();
    try {
      const token = this.auth(p);
      let first: string | null = null;
      // Chữ và tệp không đi chung một lần gọi: gửi chữ trước.
      if (text.trim()) first = (await this.client.send(p.page_id, token, th.peer_id, { message: text }, replyId)).id;
      if (!files.length) return { ok: true, extId: first ?? `local-${crypto.randomUUID()}`, sentAt };
      const ids: string[] = [];
      for (const f of files) ids.push(await this.client.upload(p.page_id, token, await this.fitImage(f), f.filename));
      const per = maxContentIds(p.platform);
      const extIds: string[] = [];
      for (let i = 0; i < ids.length; i += per) {
        const chunk = ids.slice(i, i + per);
        const r = await this.client.send(p.page_id, token, th.peer_id, { content_ids: chunk }, first ? undefined : replyId);
        const id = r.id ?? `local-${crypto.randomUUID()}`;
        chunk.forEach((_, j) => extIds.push(j === 0 ? id : `${id}#${j}`));
      }
      return { ok: true, extId: first ?? extIds[0]!, sentAt, ...(files.length > 1 ? { extIds } : {}) };
    } catch (e) {
      if (e instanceof PancakeError) return { ok: false, code: 'REJECTED', message: e.message };
      return { ok: false, code: 'ERROR', message: `Gửi qua Pancake lỗi: ${errText(e)}` };
    }
  }

  /** Ảnh quá 500 KB: thu nhỏ (sips của macOS); không thu được thì báo lỗi rõ. */
  private async fitImage(f: SendAttachment): Promise<Buffer> {
    if (f.data.length <= IMAGE_LIMIT || !/\.(jpe?g|png|webp|heic|gif)$/i.test(f.filename)) return f.data;
    const small = await this.shrink(f.data, f.filename).catch(() => null);
    if (small && small.length <= IMAGE_LIMIT) return small;
    throw new Error(`Ảnh "${f.filename}" lớn hơn 500 KB, Pancake không nhận. Hãy dùng ảnh nhỏ hơn.`);
  }
}

const PLATFORM_LABEL: Record<string, string> = {
  facebook: 'Facebook', instagram: 'Instagram', zalo_oa: 'Zalo OA', zalo: 'Zalo', tiktok: 'TikTok', tiktok_shop: 'TikTok Shop',
  whatsapp: 'WhatsApp', telegram: 'Telegram', line: 'LINE', shopee: 'Shopee', lazada: 'Lazada', webchat: 'Web chat', threads: 'Threads',
};

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Thu ảnh về JPEG cạnh dài 1280 rồi 960 bằng `sips` (có sẵn trên macOS). Máy khác trả null. */
async function shrinkWithSips(data: Buffer, filename: string): Promise<Buffer | null> {
  if (process.platform !== 'darwin') return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-pk-'));
  try {
    const src = path.join(dir, `in${path.extname(filename) || '.img'}`);
    fs.writeFileSync(src, data);
    for (const [size, q] of [[1280, 75], [960, 65], [720, 55]] as const) {
      const out = path.join(dir, `out-${size}.jpg`);
      await new Promise<void>((resolve, reject) => execFile('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), '-Z', String(size), src, '--out', out], (e) => (e ? reject(e) : resolve())));
      const buf = fs.readFileSync(out);
      if (buf.length <= IMAGE_LIMIT) return buf;
    }
    return null;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const services = new WeakMap<ServerContext, PancakeService>();
/** Một PancakeService cho mỗi ServerContext. Test truyền opts ở lần gọi đầu. */
export function getPancake(ctx: ServerContext, opts?: PancakeServiceOpts): PancakeService {
  let s = services.get(ctx);
  if (!s) { s = new PancakeService(ctx, opts); services.set(ctx, s); }
  return s;
}
