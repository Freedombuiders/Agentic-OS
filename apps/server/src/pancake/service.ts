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
import { avatarUrl, maxContentIds, PancakeClient, PancakeError, parsePancakeTime, platformOf, type PancakeConversation } from './client.js';
import { accountIdOf, normalizePancakeMessage } from './normalize.js';
import { seqMap } from '../lib/seq.js';

export const SWEEP_EVERY_MS = 2 * 60_000;
/** Tin khách mới hơn mốc này mới chạy bot; cũ hơn ghi như lịch sử. */
export const LIVE_WINDOW_MS = 30 * 60_000;
export const BACKFILL_DAYS = 30;
/** Trần số hội thoại đồng bộ lần đầu (mỗi hội thoại tốn 1 lần gọi; 600 lần ≈ 2,5 phút ở 4 lần/giây). */
export const BACKFILL_MAX_CONVERSATIONS = 600;
const SWEEP_MAX_PAGES = 10;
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
    }
  }

  // ---------- đọc ----------

  private async rows(): Promise<PageRow[]> {
    return (await this.ctx.db.prepare('SELECT * FROM pancake_pages ORDER BY created_at').all()) as PageRow[];
  }
  private async row(accountId: string): Promise<PageRow | undefined> {
    return (await this.ctx.db.prepare('SELECT * FROM pancake_pages WHERE account_id=?').get(accountId)) as PageRow | undefined;
  }
  private token(p: PageRow): string { return this.cipher.decrypt(p.token_enc); }

  owns(accountId: string): boolean { return accountId.startsWith('pk:'); }

  /** Địa chỉ công khai để Pancake gọi vào: PANCAKE_WEBHOOK_BASE_URL (nếu chỉ mở riêng đường webhook) hoặc AIOS_PUBLIC_URL. */
  private publicBase(): string | null {
    const raw = (this.env.PANCAKE_WEBHOOK_BASE_URL || this.env.AIOS_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    return /^https?:\/\//.test(raw) ? raw : null;
  }

  async list(): Promise<PancakePage[]> {
    const base = this.publicBase();
    return (await seqMap((await this.rows()), async (p) => {
      const label = ((await this.ctx.db.prepare('SELECT label FROM zalo_accounts WHERE id=?').get(p.account_id)) as { label: string } | undefined)?.label ?? p.page_id;
      const webhookPath = `/api/hooks/pancake/${p.webhook_secret}`;
      return {
        accountId: p.account_id, pageId: p.page_id, platform: p.platform, label,
        webhookUrl: base ? `${base}${webhookPath}` : null, webhookPath,
        backfillState: p.backfill_state, lastWebhookAt: p.last_webhook_at,
        lastSweepAt: p.sweep_since_s ? new Date(p.sweep_since_s * 1000).toISOString() : null,
        connectStatus: p.connect_status, lastError: p.last_error,
      };
    }));
  }

  async describe(base: ZaloAccount): Promise<ZaloAccount> {
    const p = await this.row(base.id);
    if (!p) return base;
    const day = new Date(this.now()); day.setHours(0, 0, 0, 0);
    const sentToday = ((await this.ctx.db.prepare("SELECT COUNT(*) AS n FROM zalo_messages WHERE account_id=? AND sender IN ('operator','agent') AND sent_at>=?").get(base.id, day.toISOString())) as { n: number }).n;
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
  async addPage(v: { pageId: string; token: string; label?: string }): Promise<{ ok: true; page: PancakePage } | { ok: false; status: 400 | 409 | 502; error: string }> {
    const db = this.ctx.db;
    const accountId = accountIdOf(v.pageId);
    if (await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(accountId)) return { ok: false, status: 409, error: 'Page này đã được thêm.' };
    try {
      await this.client.conversations(v.pageId, v.token);
    } catch (e) {
      return { ok: false, status: e instanceof PancakeError && e.status < 500 ? 400 : 502, error: `Không đọc được page bằng token này: ${errText(e)}` };
    }
    const platform = platformOf(v.pageId);
    const label = v.label?.trim() || `${PLATFORM_LABEL[platform] ?? platform} ${v.pageId.replace(/^[a-z]+_/, '').slice(-6)}`;
    await db.transaction(async () => {
            await db.prepare("INSERT INTO zalo_accounts (id, label, channel, send_enabled, warmup_enabled) VALUES (?, ?, 'pancake', 1, 0)").run(accountId, label);
            await db.prepare('INSERT INTO pancake_pages (account_id, page_id, platform, token_enc, webhook_secret) VALUES (?, ?, ?, ?, ?)')
                      .run(accountId, v.pageId, platform, this.cipher.encrypt(v.token), crypto.randomBytes(24).toString('base64url'));
            // Bot tắt lúc đầu: chủ xem hội thoại đồng bộ về, ghép bot rồi mới bật ở tab Bot (tránh bot trả lời cả fanpage ngay khi nối).
            await db.prepare("INSERT OR IGNORE INTO care_account_assignments (account_id, dm_mode, group_mode) VALUES (?, 'observe', 'observe')").run(accountId);
          })();
    this.ctx.log(`[pancake] thêm page ${v.pageId} (${platform})`);
    if (this.timer) void this.backfill(accountId);
    return { ok: true, page: (await this.list()).find((p) => p.accountId === accountId)! };
  }

  /** Thay token (khi đã tạo lại token trên Pancake). */
  async updateToken(accountId: string, token: string): Promise<{ ok: true } | { ok: false; status: 400 | 404 | 502; error: string }> {
    const p = await this.row(accountId);
    if (!p) return { ok: false, status: 404, error: 'Không tìm thấy page.' };
    try { await this.client.conversations(p.page_id, token); } catch (e) {
      return { ok: false, status: e instanceof PancakeError && e.status < 500 ? 400 : 502, error: `Không đọc được page bằng token này: ${errText(e)}` };
    }
    await this.ctx.db.prepare('UPDATE pancake_pages SET token_enc=?, last_error=NULL WHERE account_id=?').run(this.cipher.encrypt(token), accountId);
    return { ok: true };
  }

  /** Gỡ page: xoá nick cùng hội thoại/tin đã đồng bộ (dữ liệu gốc vẫn còn trên Pancake). */
  async remove(accountId: string): Promise<boolean> {
    if (!await this.row(accountId)) return false;
    await this.ctx.db.prepare('DELETE FROM zalo_accounts WHERE id=?').run(accountId);
    return true;
  }

  async syncHistory(accountId: string): Promise<'started' | 'busy' | 'not_found' | 'not_connected'> {
    const p = await this.row(accountId);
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
    // Sự kiện 'conversation' (gắn thẻ, đánh dấu đọc…) chỉ đáng đọc lại khi hội thoại chưa có trong app.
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
    const res = await this.client.messages(p.page_id, this.token(p), convId);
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
         avatar=COALESCE(avatar, ?), phone=COALESCE(phone, ?) WHERE account_id=? AND peer_id=?`,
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
      const token = this.token(p);
      let last: string | undefined;
      let changed = 0;
      for (let page = 0; page < SWEEP_MAX_PAGES; page++) {
        const convs = await this.client.conversations(p.page_id, token, { since, lastConversationId: last });
        for (const c of convs) {
          if (this.halted) return;
          if (!await this.hasNewer(accountId, c)) continue;
          await this.syncConversation(accountId, c.id, 'live', c);
          changed++;
        }
        if (convs.length < 60) break;
        const oldest = convs[convs.length - 1]!;
        if ((parsePancakeTime(oldest.updated_at) ?? 0) / 1000 < since) break;
        last = oldest.id;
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
      const token = this.token(p);
      const since = startS - BACKFILL_DAYS * 86400;
      let last: string | undefined;
      let done = 0;
      outer: for (;;) {
        const convs = await this.client.conversations(p.page_id, token, { since, lastConversationId: last });
        for (const c of convs) {
          if (this.halted) return;
          if (done >= BACKFILL_MAX_CONVERSATIONS) break outer;
          try { await this.syncConversation(accountId, c.id, 'history', c); } catch (e) { this.ctx.log(`[pancake] bỏ qua hội thoại ${c.id}: ${errText(e)}`); }
          done++;
        }
        if (convs.length < 60) break;
        last = convs[convs.length - 1]!.id;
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
      const token = this.token(p);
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
