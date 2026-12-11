// ZaloManager: giữ phiên zca-js của các nick, đăng nhập QR, nhận tin, gửi tin qua bộ chống khoá.
// Gói gọn mọi lỗi của zca-js tại đây để sau này tách thành tiến trình riêng.
import crypto from 'node:crypto';
import type { ZaloAccount, ZaloConnection, ZaloLoginSession, ZaloSendCode } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { checkAction, checkSend, dailyCap, recordAction, isQuietHour, recordReject, recordSent, sentToday, warmupWeek, type AccountLimitRow, type SendActor } from './limits.js';
import { EMOJI_TO_ICON, extractMedia, extractRichLink, extractYoutubeFromText, quoteSummary, stickerUrl } from './chat-util.js';
import type { CareStickerItem } from '@aios/shared';
import { imageSize } from './image-size.js';
import type { NormalizedMessage, QrHandle, ThreadProfile, ZaloApiLike, ZaloCredentials, ZaloLibLike, ZaloMention, ZaloQuote } from './types.js';
import { seqMap } from '../lib/seq.js';

export interface HistoryCounts { inserted: number; updated: number }
export interface HistoryResult { outcome: 'inserted' | 'updated' | 'unchanged' | 'ignored'; createdConversationId?: number }
/** Xử lý tin lịch sử: ghi bù vào DB (do care/history.ts cung cấp). */
export interface HistoryHandler {
  ingest(m: NormalizedMessage): Promise<HistoryResult>;
  /** Chốt trạng thái cho hội thoại vừa tạo từ lịch sử. */
  finalize(accountId: string, conversationIds: number[]): Promise<void>;
}

/** Một tệp/ảnh gửi kèm (đã đọc vào bộ nhớ). */
export interface SendAttachment { data: Buffer; filename: string }

/** Tuỳ chọn gửi: trả lời (trích dẫn), nhắc tên, mức khẩn, hoặc gửi sticker thay cho chữ. */
export interface SendOpts { quote?: ZaloQuote; mentions?: ZaloMention[]; urgency?: number; sticker?: { id: number; cateId: number; type: number } }

export type ActionResult = { ok: true } | { ok: false; code: ZaloSendCode; message: string };

export type SendResult =
  | { ok: true; extId: string; sentAt: string; /** Gửi nhiều ảnh một lượt: id Zalo của từng ảnh, theo thứ tự. */ extIds?: string[] }
  | { ok: false; code: ZaloSendCode; message: string };

interface Live {
  api: ZaloApiLike | null;
  connection: ZaloConnection;
  lastError: string | null;
  retry: number;
  timer: NodeJS.Timeout | null;
  chain: Promise<unknown>;
}

interface LoginState extends ZaloLoginSession {
  handle: QrHandle | null;
  timer: NodeJS.Timeout;
}

/** Số thành viên tra thêm mỗi nhóm khi Zalo không gửi kèm danh sách (đủ để ghép avatar nhóm). */
const GROUP_MEMBER_SAMPLE = 12;
const RECONNECT_MS = [5_000, 15_000, 30_000, 60_000, 300_000];
const QR_TTL_MS = 4 * 60_000;
const ECHO_DELAY_MS = 1500;
const PROFILE_DELAY_MS = 300;
const BACKFILL_CAP = 300;
const GROUP_BATCH = 20;
const PEOPLE_DELAY_MS = 1000;
const PEOPLE_BATCH = 50;
const PEOPLE_RETRY_MS = 10 * 60_000;

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Kênh khác dùng chung hộp thư Chăm sóc (hiện là Pancake). Nick của kênh này nằm trong zalo_accounts (channel khác 'zalo');
 * ZaloManager chuyển việc gửi/đồng bộ của nick đó sang kênh, phần còn lại (care, bot) không cần biết.
 */
export interface ExternalChannel {
  owns(accountId: string): boolean;
  send(accountId: string, threadId: number, text: string, actor: SendActor, files: SendAttachment[], opts: SendOpts): Promise<SendResult>;
  /** Điền phần riêng của kênh (trạng thái nối, lỗi, kênh gốc) vào thẻ nick. */
  describe(base: ZaloAccount): Promise<ZaloAccount>;
  syncHistory(accountId: string): Promise<'started' | 'busy' | 'not_found' | 'not_connected'>;
  /** Gỡ nick của kênh (thay cho đăng xuất). */
  remove(accountId: string): Promise<boolean>;
}

export class ZaloManager {
  private live = new Map<string, Live>();
  private external: ExternalChannel | null = null;
  /** Nối một kênh ngoài (Pancake). */
  setExternalChannel(ch: ExternalChannel | null): void { this.external = ch; }
  private ext(accountId: string): ExternalChannel | null { return this.external?.owns(accountId) ? this.external : null; }
  private logins = new Map<string, LoginState>();
  private onMessage: ((m: NormalizedMessage) => unknown) | null = null;
  /** Tin/sự kiện xử lý lần lượt (CSDL bất đồng bộ: hai tin trùng đến liền nhau không được chạy song song). */
  private queue: Promise<void> = Promise.resolve();
  private serial(label: string, fn: () => unknown): Promise<void> {
    this.queue = this.queue.then(async () => { await fn(); }).catch((e) => this.ctx.log(`[zalo] ${label} lỗi: ${errText(e)}`));
    return this.queue;
  }
  private stopped = false;
  private cipher: Cipher;
  readonly now: () => Date;

  constructor(
    private ctx: ServerContext,
    private lib: ZaloLibLike,
    opts: { cipher?: Cipher; now?: () => Date; echoDelayMs?: number; profileDelayMs?: number; peopleDelayMs?: number } = {},
  ) {
    this.cipher = opts.cipher ?? createCipher();
    this.now = opts.now ?? (() => new Date());
    this.echoDelay = opts.echoDelayMs ?? ECHO_DELAY_MS;
    this.profileDelay = opts.profileDelayMs ?? PROFILE_DELAY_MS;
    this.peopleDelay = opts.peopleDelayMs ?? PEOPLE_DELAY_MS;
  }
  private profileDelay: number;
  private peopleDelay: number;
  private backfilling = new Set<string>();
  private echoDelay: number;

  setMessageHandler(fn: ((m: NormalizedMessage) => unknown) | null): void {
    this.onMessage = fn;
  }

  private onEvent: ((accountId: string, kind: 'reaction' | 'undo', raw: any) => void | Promise<void>) | null = null;
  /** Nhận sự kiện cảm xúc / thu hồi từ listener. */
  setEventHandler(fn: ((accountId: string, kind: 'reaction' | 'undo', raw: any) => void | Promise<void>) | null): void {
    this.onEvent = fn;
  }
  private historyHandler: HistoryHandler | null = null;
  /** Nhận tin lịch sử (khác tin sống: không chạy bot, không tăng chưa đọc). */
  setHistoryHandler(fn: HistoryHandler | null): void { this.historyHandler = fn; }
  private syncing = new Set<string>();
  private handleEvent(accountId: string, kind: 'reaction' | 'undo', raw: any): Promise<void> {
    return this.serial(`xử lý ${kind}`, () => this.onEvent?.(accountId, kind, raw));
  }

  /** Đăng nhập lại mọi nick đã lưu. Không ném lỗi. */
  async start(): Promise<void> {
    this.stopped = false;
    const rows = (await this.ctx.db.prepare('SELECT id FROM zalo_accounts WHERE session_enc IS NOT NULL').all()) as { id: string }[];
    for (const r of rows) void this.connectSaved(r.id);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    for (const l of this.logins.values()) { clearTimeout(l.timer); try { l.handle?.abort(); } catch { /* bỏ */ } }
    this.logins.clear();
    for (const l of this.live.values()) {
      if (l.timer) clearTimeout(l.timer);
      try { l.api?.listener.stop(); } catch { /* bỏ */ }
    }
    this.live.clear();
  }

  // ---------- đăng nhập QR ----------

  startLogin(): string {
    const id = crypto.randomUUID();
    const st: LoginState = {
      id, phase: 'starting', qrImage: null, displayName: null, accountId: null, error: null, handle: null,
      timer: setTimeout(() => this.finishLogin(id, 'expired', 'Mã QR hết hạn, bấm đăng nhập lại.'), QR_TTL_MS),
    };
    st.timer.unref?.();
    this.logins.set(id, st);
    void this.runLogin(st);
    return id;
  }

  getLogin(id: string): ZaloLoginSession | null {
    const s = this.logins.get(id);
    if (!s) return null;
    return { id: s.id, phase: s.phase, qrImage: s.qrImage, displayName: s.displayName, accountId: s.accountId, error: s.error };
  }

  cancelLogin(id: string): boolean {
    const s = this.logins.get(id);
    if (!s) return false;
    this.finishLogin(id, 'cancelled', null);
    return true;
  }

  private finishLogin(id: string, phase: ZaloLoginSession['phase'], error: string | null): void {
    const s = this.logins.get(id);
    if (!s || ['ok', 'cancelled', 'error', 'expired', 'declined'].includes(s.phase)) return;
    s.phase = phase;
    s.error = error;
    if (phase !== 'ok') s.qrImage = null;
    clearTimeout(s.timer);
    if (phase !== 'ok') { try { s.handle?.abort(); } catch { /* bỏ */ } }
    // Giữ lại 2 phút cho web đọc trạng thái cuối.
    const t = setTimeout(() => this.logins.delete(id), 120_000);
    t.unref?.();
  }

  private async runLogin(s: LoginState): Promise<void> {
    let creds: ZaloCredentials | null = null;
    try {
      this.cipher.encrypt('x'); // báo lỗi sớm nếu thiếu AIOS_ENCRYPTION_KEY
      const api = await this.lib.loginQR((ev, h) => {
        s.handle = h;
        if (s.phase === 'cancelled') { try { h.abort(); } catch { /* bỏ */ } return; }
        if (ev.type === 'generated') { s.qrImage = ev.image; s.phase = 'waiting'; }
        else if (ev.type === 'expired') { s.qrImage = null; s.phase = 'waiting'; try { h.retry(); } catch { /* bỏ */ } } // tự làm mới
        else if (ev.type === 'scanned') { s.phase = 'scanned'; s.displayName = ev.displayName; s.qrImage = null; }
        else if (ev.type === 'declined') this.finishLogin(s.id, 'declined', 'Bạn đã từ chối trên điện thoại.');
        else if (ev.type === 'credentials') creds = ev.creds;
      });
      if (s.phase === 'cancelled' || s.phase === 'declined') { try { api?.listener?.stop(); } catch { /* bỏ */ } return; }
      if (!creds) throw new Error('Zalo không trả thông tin đăng nhập.');
      const accountId = String(api.getOwnId());
      const label = s.displayName || `Nick ${accountId.slice(-4)}`;
      const enc = this.cipher.encrypt(JSON.stringify(creds));
      const had = await this.ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(accountId);
      if (had) await this.ctx.db.prepare('UPDATE zalo_accounts SET session_enc=?, label=? WHERE id=?').run(enc, label, accountId);
      else await this.ctx.db.prepare('INSERT INTO zalo_accounts (id, label, session_enc, warmup_enabled) VALUES (?, ?, ?, 0)').run(accountId, label, enc); // chủ chọn chạy tối đa: không nuôi nick
      s.accountId = accountId;
      this.finishLogin(s.id, 'ok', null);
      this.attach(accountId, api);
    } catch (e) {
      if (s.phase === 'cancelled' || s.phase === 'declined' || s.phase === 'expired') return;
      this.ctx.log(`[zalo] đăng nhập QR lỗi: ${errText(e)}`);
      this.finishLogin(s.id, 'error', errText(e));
    }
  }

  // ---------- giữ phiên ----------

  private liveOf(id: string): Live {
    let l = this.live.get(id);
    if (!l) { l = { api: null, connection: 'connecting', lastError: null, retry: 0, timer: null, chain: Promise.resolve() }; this.live.set(id, l); }
    return l;
  }

  private async connectSaved(accountId: string): Promise<void> {
    if (this.stopped) return;
    const l = this.liveOf(accountId);
    l.connection = 'connecting';
    try {
      const row = (await this.ctx.db.prepare('SELECT session_enc FROM zalo_accounts WHERE id=?').get(accountId)) as { session_enc: string | null } | undefined;
      if (!row?.session_enc) { l.connection = 'need-login'; return; }
      const creds = JSON.parse(this.cipher.decrypt(row.session_enc)) as ZaloCredentials;
      const api = await this.lib.login(creds);
      if (this.stopped) { try { api.listener.stop(); } catch { /* bỏ */ } return; }
      this.attach(accountId, api);
    } catch (e) {
      l.lastError = errText(e);
      this.ctx.log(`[zalo] nick ${accountId} đăng nhập lại lỗi: ${l.lastError}`);
      this.scheduleReconnect(accountId, 'disconnected');
    }
  }

  private scheduleReconnect(accountId: string, state: ZaloConnection, minMs = 0): void {
    if (this.stopped) return;
    const l = this.liveOf(accountId);
    l.connection = state;
    if (l.timer) clearTimeout(l.timer);
    const wait = Math.max(minMs, RECONNECT_MS[Math.min(l.retry, RECONNECT_MS.length - 1)]!);
    l.retry++;
    l.timer = setTimeout(() => { l.timer = null; void this.connectSaved(accountId); }, wait);
    l.timer.unref?.();
  }

  private attach(accountId: string, api: ZaloApiLike): void {
    const l = this.liveOf(accountId);
    try { l.api?.listener.stop(); } catch { /* bỏ */ }
    l.api = api;
    l.connection = 'connecting';
    l.lastError = null;
    void this.afterConnect(accountId, api);
    const ln = api.listener;
    try {
      ln.on('connected', () => { l.connection = 'connected'; l.retry = 0; l.lastError = null; });
      ln.on('disconnected', () => { if (l.api === api) l.connection = 'connecting'; });
      ln.on('error', (e: unknown) => { l.lastError = errText(e); });
      ln.on('closed', (code: number) => {
        if (l.api !== api || this.stopped) return;
        l.api = null;
        if (code === 1000) { l.connection = 'disconnected'; return; }
        const dup = code === 3000 || code === 3003;
        l.lastError = dup ? 'Nick đang được mở ở nơi khác (Zalo Web/PC). Đóng chỗ đó rồi app sẽ nối lại.' : `Mất kết nối (mã ${code}).`;
        this.scheduleReconnect(accountId, 'disconnected', dup ? 300_000 : 0);
      });
      ln.on('message', (m: any) => void this.handleRaw(accountId, m));
      ln.on('reaction', (r: any) => void this.handleEvent(accountId, 'reaction', r));
      ln.on('old_reactions', (rs: any) => { if (Array.isArray(rs)) for (const r of rs) void this.handleEvent(accountId, 'reaction', r); });
      ln.on('undo', (u: any) => void this.handleEvent(accountId, 'undo', u));
      ln.start({ retryOnClose: true });
    } catch (e) {
      l.lastError = errText(e);
      this.scheduleReconnect(accountId, 'disconnected');
    }
  }

  /** Trả Promise xong khi tin đã xử lý (tin của chính nick: sau khoảng chờ echo). Không ném lỗi. */
  private handleRaw(accountId: string, m: any): Promise<void> {
    try {
      const n = normalize(accountId, m);
      if (!n) return Promise.resolve();
      const deliver = () => this.serial('xử lý tin', () => this.onMessage?.(n));
      // Tin của chính nick: đợi chút để tin mình vừa gửi từ app kịp ghi vào DB, tránh lưu trùng.
      if (n.isSelf) return new Promise<void>((done) => { const t = setTimeout(() => void deliver().then(done), this.echoDelay); t.unref?.(); });
      return deliver();
    } catch (e) {
      this.ctx.log(`[zalo] tin lạ bị bỏ qua: ${errText(e)}`);
      return Promise.resolve();
    }
  }

  /** Đợi mọi tin/sự kiện đang xếp hàng xử lý xong (test, tắt máy). */
  async idle(): Promise<void> {
    let q: Promise<void>;
    do { q = this.queue; await q; } while (q !== this.queue);
  }

  /** Dùng trong test: giả lập tin đến như listener. Không cần await (tin xử lý lần lượt), await thì đợi xử lý xong. */
  feed(accountId: string, raw: unknown): Promise<void> { return this.handleRaw(accountId, raw); }

  // ---------- gửi ----------

  /** attachment là mảng: gửi nhiều ảnh trong MỘT tin (Zalo gom thành một khối ảnh), tính 1 tin vào hạn mức. */
  async send(accountId: string, threadId: number, text: string, actor: SendActor, attachment?: SendAttachment | SendAttachment[], opts: SendOpts = {}): Promise<SendResult> {
    const ext = this.ext(accountId);
    if (ext) return ext.send(accountId, threadId, text, actor, attachment === undefined ? [] : Array.isArray(attachment) ? attachment : [attachment], opts);
    const l = this.liveOf(accountId);
    const run = l.chain.then(() => this.doSend(accountId, threadId, text, actor, attachment, opts));
    l.chain = run.catch(() => undefined);
    return run;
  }

  private async doSend(accountId: string, threadId: number, text: string, actor: SendActor, attachment?: SendAttachment | SendAttachment[], opts: SendOpts = {}): Promise<SendResult> {
    const files = attachment === undefined ? [] : Array.isArray(attachment) ? attachment : [attachment];
    const db = this.ctx.db;
    const acc = (await db.prepare('SELECT * FROM zalo_accounts WHERE id=?').get(accountId)) as AccountLimitRow | undefined;
    if (!acc) return { ok: false, code: 'NOT_CONNECTED', message: 'Không tìm thấy nick Zalo.' };
    const l = this.liveOf(accountId);
    if (!l.api || l.connection !== 'connected') return { ok: false, code: 'NOT_CONNECTED', message: 'Nick Zalo chưa kết nối. Chờ vài giây hoặc đăng nhập lại.' };
    const th = (await db.prepare('SELECT peer_id, kind FROM zalo_threads WHERE id=? AND account_id=?').get(threadId, accountId)) as { peer_id: string; kind: string } | undefined;
    if (!th) return { ok: false, code: 'ERROR', message: 'Không tìm thấy hội thoại.' };
    const now = this.now();
    const chk = await checkSend(db, acc, threadId, actor, now);
    if (!chk.ok) return chk;
    try {
      const type = th.kind === 'group' ? 1 : 0;
      // Có tệp đính kèm: gửi kèm chú thích (text có thể rỗng); không thì như tin chữ.
      const extra = { ...(opts.quote ? { quote: opts.quote } : {}), ...(opts.mentions?.length ? { mentions: opts.mentions } : {}), ...(opts.urgency ? { urgency: opts.urgency } : {}) };
      if (opts.sticker && !l.api.sendSticker) return { ok: false, code: 'ERROR', message: 'Bản Zalo này chưa hỗ trợ gửi sticker.' };
      const res = opts.sticker
        ? await l.api.sendSticker!(opts.sticker, th.peer_id, type).then((r) => ({ message: r, attachment: undefined }))
        : files.length
          ? await l.api.sendMessage({ msg: text, attachments: files.map((f) => ({ data: f.data, filename: f.filename, metadata: { totalSize: f.data.length, ...(imageSize(f.data) ?? {}) } })), ...extra }, th.peer_id, type)
          : Object.keys(extra).length > 0
            ? await l.api.sendMessage({ msg: text, ...extra }, th.peer_id, type)
            : await l.api.sendMessage(text, th.peer_id, type);
      const extId = String(res?.message?.msgId ?? res?.attachment?.[0]?.msgId ?? `local-${crypto.randomUUID()}`);
      await recordSent(db, accountId, threadId, now);
      const extIds = files.length > 1 ? files.map((_, i) => String(res?.attachment?.[i]?.msgId ?? `local-${crypto.randomUUID()}`)) : undefined;
      return { ok: true, extId, sentAt: now.toISOString(), ...(extIds ? { extIds } : {}) };
    } catch (e) {
      const isApi = (e as { constructor?: { name?: string } })?.constructor?.name === 'ZaloApiError';
      if (isApi) {
        const locked = await recordReject(db, accountId, threadId);
        if (locked) this.ctx.log(`[zalo] tự khoá gửi nick ${accountId}: ${locked}`);
        return { ok: false, code: 'REJECTED', message: `Zalo từ chối gửi: ${errText(e)}${locked ? `. ${locked}, đã tự khoá gửi.` : ''}` };
      }
      return { ok: false, code: 'ERROR', message: `Gửi lỗi: ${errText(e)}` };
    }
  }

  /** Chạy thao tác (cảm xúc, thu hồi) trong hàng gửi của nick, sau kiểm tra nick kết nối/tắt gửi/từ chối/gửi dồn. Không đếm vào hạn mức ngày. */
  private async doAction(accountId: string, threadId: number, fn: (api: ZaloApiLike, peerId: string, type: number) => Promise<unknown>): Promise<ActionResult> {
    const l = this.liveOf(accountId);
    const run = l.chain.then(async (): Promise<ActionResult> => {
      const db = this.ctx.db;
      const acc = (await db.prepare('SELECT * FROM zalo_accounts WHERE id=?').get(accountId)) as AccountLimitRow | undefined;
      if (!acc) return { ok: false, code: 'NOT_CONNECTED', message: 'Không tìm thấy nick Zalo.' };
      if (!l.api || l.connection !== 'connected') return { ok: false, code: 'NOT_CONNECTED', message: 'Nick Zalo chưa kết nối. Chờ vài giây hoặc đăng nhập lại.' };
      const th = (await db.prepare('SELECT peer_id, kind FROM zalo_threads WHERE id=? AND account_id=?').get(threadId, accountId)) as { peer_id: string; kind: string } | undefined;
      if (!th) return { ok: false, code: 'ERROR', message: 'Không tìm thấy hội thoại.' };
      const now = this.now();
      const chk = await checkAction(db, acc, threadId, now);
      if (!chk.ok) return chk;
      try {
        await fn(l.api, th.peer_id, th.kind === 'group' ? 1 : 0);
        await recordAction(db, accountId, now);
        return { ok: true };
      } catch (e) {
        // Lỗi thả cảm xúc/thu hồi không tính vào chuỗi "Zalo từ chối" (không tự khoá nick vì việc này).
        const code = (e as { code?: number })?.code;
        if (code === 112) return { ok: false, code: 'ERROR', message: 'Tin vừa gửi, Zalo cần vài giây xử lý. Chờ khoảng 10 giây rồi thử lại.' };
        return { ok: false, code: 'ERROR', message: `Zalo báo lỗi: ${errText(e)}` };
      }
    });
    l.chain = run.catch(() => undefined);
    return run;
  }

  /**
   * Hiện "đang soạn tin…" trong hội thoại. Không qua hàng gửi, không tính hạn mức; im lặng bỏ qua khi nick
   * chưa kết nối, khoá/tắt gửi hoặc khách đã từ chối. Trả true nếu đã gửi được.
   */
  async typing(accountId: string, threadId: number): Promise<boolean> {
    if (this.ext(accountId)) return false; // Pancake không có API "đang soạn tin"
    try {
      const l = this.liveOf(accountId);
      if (!l.api?.sendTypingEvent || l.connection !== 'connected') return false;
      const db = this.ctx.db;
      const acc = (await db.prepare('SELECT * FROM zalo_accounts WHERE id=?').get(accountId)) as AccountLimitRow | undefined;
      if (!acc || acc.locked_reason || !acc.send_enabled) return false;
      if (await db.prepare('SELECT 1 FROM zalo_optouts WHERE account_id=? AND thread_id=?').get(accountId, threadId)) return false;
      const th = (await db.prepare('SELECT peer_id, kind FROM zalo_threads WHERE id=? AND account_id=?').get(threadId, accountId)) as { peer_id: string; kind: string } | undefined;
      if (!th) return false;
      await l.api.sendTypingEvent(th.peer_id, th.kind === 'group' ? 1 : 0);
      return true;
    } catch {
      return false;
    }
  }

  /** Thả cảm xúc lên tin (emoji null = bỏ cảm xúc của mình). */
  async react(accountId: string, threadId: number, target: { extId: string; cliMsgId: string }, emoji: string | null): Promise<ActionResult> {
    if (this.ext(accountId)) return { ok: false, code: 'ERROR', message: 'Kênh Pancake chưa hỗ trợ thả cảm xúc.' };
    const icon = emoji === null ? '' : EMOJI_TO_ICON[emoji];
    if (icon === undefined) return { ok: false, code: 'ERROR', message: 'Cảm xúc này chưa được hỗ trợ.' };
    return this.doAction(accountId, threadId, async (api, peer, type) => {
      if (!api.addReaction) throw new Error('Bản Zalo này chưa hỗ trợ thả cảm xúc.');
      await api.addReaction(icon, { data: { msgId: target.extId, cliMsgId: target.cliMsgId }, threadId: peer, type });
    });
  }

  /** Thu hồi một tin của mình. */
  async recall(accountId: string, threadId: number, target: { extId: string; cliMsgId: string }): Promise<ActionResult> {
    if (this.ext(accountId)) return { ok: false, code: 'ERROR', message: 'Kênh Pancake chưa hỗ trợ thu hồi tin.' };
    return this.doAction(accountId, threadId, async (api, peer, type) => {
      if (!api.undo) throw new Error('Bản Zalo này chưa hỗ trợ thu hồi.');
      await api.undo({ msgId: target.extId, cliMsgId: target.cliMsgId }, peer, type);
    });
  }

  private stickerCache = new Map<string, { at: number; items: CareStickerItem[] }>();
  private stickerUrls = new Map<number, string>();
  /** URL ảnh sticker đã biết (từ danh sách đã tra), không có thì dựng theo id. */
  stickerImage(id: number): string { return this.stickerUrls.get(id) ?? stickerUrl(id); }

  /** Tìm sticker theo từ khoá (bộ nhớ đệm 1 giờ). Cần một nick đang kết nối. Ném lỗi nếu Zalo lỗi. */
  async searchStickers(accountId: string | undefined, q: string): Promise<CareStickerItem[] | null> {
    const kw = q.trim().toLowerCase() || 'hi';
    const hit = this.stickerCache.get(kw);
    if (hit && Date.now() - hit.at < 3600_000) return hit.items;
    const id = accountId ?? [...this.live.entries()].find(([, v]) => v.api && v.connection === 'connected')?.[0];
    const api = id ? this.live.get(id)?.api : null;
    if (!api || this.live.get(id!)?.connection !== 'connected' || !api.getStickers || !api.getStickersDetail) return null;
    const ids = (await api.getStickers(kw)).slice(0, 30);
    const detail = ids.length ? await api.getStickersDetail(ids) : [];
    const items: CareStickerItem[] = detail.map((d) => ({ id: d.id, cateId: d.cateId, type: d.type, url: d.stickerWebpUrl || d.stickerUrl || d.stickerSpriteUrl || null }));
    for (const it of items) if (it.url) this.stickerUrls.set(it.id, it.url);
    this.stickerCache.set(kw, { at: Date.now(), items });
    return items;
  }

  // ---------- đọc / quản lý nick ----------

  async listAccounts(): Promise<ZaloAccount[]> {
    const now = this.now();
    const rows = (await this.ctx.db.prepare("SELECT * FROM zalo_accounts ORDER BY channel='zalo' DESC, created_at").all()) as (AccountLimitRow & { label: string; display_name: string | null; avatar: string | null; phone: string | null; channel: string })[];
    return (await seqMap((await seqMap(rows, async (r): Promise<ZaloAccount> => {
              const l = this.live.get(r.id);
              const saved = ((await this.ctx.db.prepare('SELECT session_enc IS NOT NULL AS s FROM zalo_accounts WHERE id=?').get(r.id)) as { s: number }).s;
              return {
                id: r.id,
                label: r.label,
                displayName: r.display_name ?? null,
                avatar: r.avatar ?? null,
                phone: r.phone ?? null,
                unread: ((await this.ctx.db.prepare('SELECT COALESCE(SUM(c.unread),0) AS n FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.account_id=?').get(r.id)) as { n: number }).n,
                needReply: ((await this.ctx.db.prepare("SELECT COUNT(*) AS n FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.account_id=? AND c.status='reply'").get(r.id)) as { n: number }).n,
                connection: l?.connection ?? (saved ? 'connecting' : 'need-login'),
                sendEnabled: !!r.send_enabled,
                lockedReason: r.locked_reason,
                warmupWeek: warmupWeek(r, now),
                sentToday: await sentToday(this.ctx.db, r.id, now),
                dailyCap: dailyCap(r, now),
                quietNow: isQuietHour(now),
                lastError: l?.lastError ?? null,
                channel: r.channel === 'pancake' ? 'pancake' : 'zalo',
                platform: null,
              };
            })), async (a) => (a.channel === 'zalo' ? a : await this.external?.describe(a) ?? a)));
  }

  async patchAccount(id: string, p: { sendEnabled?: boolean; label?: string }): Promise<boolean> {
    const db = this.ctx.db;
    if (!await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return false;
    if (p.label !== undefined) await db.prepare('UPDATE zalo_accounts SET label=? WHERE id=?').run(p.label, id);
    if (p.sendEnabled !== undefined) {
      // Bật lại "Cho phép gửi tin" = mở khoá (như bản cũ) và xoá chuỗi từ chối.
      await db.prepare('UPDATE zalo_accounts SET send_enabled=?, locked_reason=NULL WHERE id=?').run(p.sendEnabled ? 1 : 0, id);
      if (p.sendEnabled) await db.prepare('DELETE FROM zalo_rejects WHERE account_id=?').run(id);
    }
    return true;
  }

  /** Đăng xuất khỏi app: bỏ phiên đã lưu, giữ hội thoại. */
  async logout(id: string): Promise<boolean> {
    const ext = this.ext(id);
    if (ext) return await ext.remove(id);
    if (!await this.ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return false;
    const l = this.live.get(id);
    if (l) { if (l.timer) clearTimeout(l.timer); try { l.api?.listener.stop(); } catch { /* bỏ */ } this.live.delete(id); }
    await this.ctx.db.prepare('UPDATE zalo_accounts SET session_enc=NULL WHERE id=?').run(id);
    return true;
  }

  /** Sau khi nick nối được: lưu hồ sơ nick rồi bù tên/ảnh cho hội thoại còn thiếu. Không ném lỗi. */
  private async afterConnect(accountId: string, api: ZaloApiLike): Promise<void> {
    try {
      const r = await api.fetchAccountInfo?.();
      const p = r?.profile;
      if (p) {
        // Không đụng tới label do người dùng đặt.
        await this.ctx.db.prepare('UPDATE zalo_accounts SET display_name=COALESCE(?, display_name), avatar=COALESCE(?, avatar), phone=COALESCE(?, phone) WHERE id=?')
                    .run(p.displayName || p.zaloName || null, p.avatar || null, p.phoneNumber || null, accountId);
      }
    } catch { /* bỏ */ }
    await this.backfillProfiles(accountId, false);
    // Kéo tin cũ về sau cùng, ưu tiên thấp; đợi một nhịp để listener kịp nối.
    await new Promise((r) => { const t = setTimeout(r, this.profileDelay > 0 ? 3000 : 0); t.unref?.(); });
    await this.runHistorySync(accountId);
  }

  /** Kích đồng bộ tin cũ (chạy nền). 'busy' = nick này đang đồng bộ rồi. */
  async syncHistory(accountId: string): Promise<'started' | 'busy' | 'not_found' | 'not_connected'> {
    const ext = this.ext(accountId);
    if (ext) return await ext.syncHistory(accountId);
    if (!await this.ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(accountId)) return 'not_found';
    const l = this.live.get(accountId);
    if (!l?.api || l.connection !== 'connected') return 'not_connected';
    if (this.syncing.has(accountId)) return 'busy';
    void this.runHistorySync(accountId);
    return 'started';
  }

  /** Lấy lịch sử nhóm + tin 1-1 cũ từ Zalo rồi ghi bù vào DB. Không ném lỗi, mỗi nick một lượt. */
  private async runHistorySync(accountId: string): Promise<void> {
    const h = this.historyHandler;
    const api = this.live.get(accountId)?.api;
    if (!h || !api || this.syncing.has(accountId)) return;
    this.syncing.add(accountId);
    const total: HistoryCounts = { inserted: 0, updated: 0 };
    const created = new Set<number>();
    const take = async (raw: any) => {
      try {
        const n = normalize(accountId, raw);
        if (!n) return;
        const r = await h.ingest(n);
        if (r.outcome === 'inserted') total.inserted++; else if (r.outcome === 'updated') total.updated++;
        if (r.createdConversationId) created.add(r.createdConversationId);
      } catch (e) { this.ctx.log(`[zalo] tin lịch sử lỗi: ${errText(e)}`); }
    };
    const gap = (ms: number) => (this.profileDelay > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
    const alive = () => !this.stopped && this.live.get(accountId)?.api === api;
    let errors = 0;
    try {
      // 1) Nhóm đã có trong app: tuần tự, cách nhau ~0,5s.
      if (api.getGroupChatHistory) {
        const groups = (await this.ctx.db.prepare("SELECT peer_id FROM zalo_threads WHERE account_id=? AND kind='group' ORDER BY last_message_at DESC").all(accountId)) as { peer_id: string }[];
        for (const g of groups) {
          if (!alive()) break;
          try {
            const r = await api.getGroupChatHistory(g.peer_id, 50);
            for (const m of r?.groupMsgs ?? []) await take(m);
          } catch (e) {
            errors++;
            // Zalo đã gỡ endpoint lịch sử nhóm (404): dừng sớm, đừng gọi lặp từng nhóm.
            if (/404/.test(errText(e))) { this.ctx.log('[zalo] Zalo không còn hỗ trợ lịch sử nhóm (404), bỏ qua bước này'); break; }
            this.ctx.log(`[zalo] lịch sử nhóm ${g.peer_id} lỗi: ${errText(e)}`);
          }
          await gap(500);
        }
      }
      // 2) Tin 1-1 (và một lượt nhóm) qua requestOldMessages.
      if (alive() && api.listener.requestOldMessages) {
        await this.pumpOld(api, 0, take, alive, this.profileDelay > 0 ? 15_000 : 300);
        if (alive()) await this.pumpOld(api, 1, take, alive, this.profileDelay > 0 ? 15_000 : 300, 1);
      }
      await h.finalize(accountId, [...created]);
    } catch (e) {
      errors++;
      this.ctx.log(`[zalo] đồng bộ tin cũ lỗi: ${errText(e)}`);
    } finally {
      this.syncing.delete(accountId);
    }
    this.ctx.log(`[zalo] đồng bộ tin cũ ${accountId}: thêm ${total.inserted}, bù ${total.updated}, hội thoại mới ${created.size}${errors ? `, lỗi ${errors}` : ''}`);
    try { await this.backfillProfiles(accountId, false); } catch { /* bỏ */ }
  }

  /** Xin tin cũ theo trang qua listener, tối đa maxPages (30) trang hoặc hết tin mới / quá hạn. */
  private pumpOld(api: ZaloApiLike, threadType: number, take: (m: any) => void, alive: () => boolean, timeoutMs: number, maxPages = 30): Promise<void> {
    return new Promise((resolve) => {
      const ln = api.listener;
      let done = false;
      let pages = 0;
      let timer: NodeJS.Timeout | null = null;
      const asked = new Set<string>();
      const seen = new Set<string>();
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        try { ln.off?.('old_messages', onPage); } catch { /* bỏ */ }
        resolve();
      };
      let spare: string[] = [];
      // Im lặng quá hạn: thử con trỏ dự phòng của trang trước, hết thì dừng.
      const arm = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => { const c = spare.shift(); if (c && request(c)) return; finish(); }, Math.min(timeoutMs, 6000));
        timer.unref?.();
      };
      const request = (cursor: string | null): boolean => {
        const c = cursor ?? '';
        if (c && asked.has(c)) return false;
        if (c) asked.add(c);
        try { ln.requestOldMessages?.(threadType, c || null); pages++; arm(); return true; } catch { return false; }
      };
      const onPage = (msgs: any[], type: number) => {
        if (done || type !== threadType) return;
        if (!alive() || !Array.isArray(msgs) || msgs.length === 0) return finish();
        let fresh = 0;
        for (const m of msgs) {
          const id = String(m?.data?.msgId ?? m?.data?.cliMsgId ?? '');
          if (id && seen.has(id)) continue;
          if (id) seen.add(id);
          fresh++;
          take(m);
        }
        if (fresh === 0 || pages >= maxPages) return finish();
        // Zalo trả cửa sổ ~50 tin TỪ lastId trở đi (lần đầu = tin cũ nhất): muốn đi tiếp phải lấy msgId LỚN NHẤT làm con trỏ
        // (lấy tin cũ nhất chỉ trượt cửa sổ 1 tin mỗi trang và bỏ sót hết tin mới).
        const ids = msgs.map((m) => String(m?.data?.msgId ?? '')).filter((x) => /^\d+$/.test(x));
        const newest = ids.reduce<string | undefined>((a, b) => (a === undefined || BigInt(b) > BigInt(a) ? b : a), undefined);
        const cands = [newest, ids[ids.length - 1], ids[0]];
        spare = cands.filter((c): c is string => !!c && !asked.has(c)).slice(1);
        for (const c of cands) if (c && request(c)) return;
        finish();
      };
      // Chỉ nghe, không đụng tới xử lý tin sống ('message').
      ln.on('old_messages', onPage);
      if (!request(null)) finish();
    });
  }

  /** Tra tên/ảnh cho hội thoại của nick (chạy nền, tuần tự). all=true: tra lại tất cả. Trả số hội thoại xếp hàng, null nếu không có nick. */
  async backfillProfiles(accountId: string, all: boolean): Promise<number | null> {
    const db = this.ctx.db;
    if (!await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(accountId)) return null;
    if (this.ext(accountId)) return 0; // tên/ảnh khách Pancake đi kèm lúc đồng bộ
    const rows = (await db
          .prepare(`SELECT peer_id, kind FROM zalo_threads WHERE account_id=? ${all ? '' : "AND (name='' OR avatar IS NULL OR avatar='')"} ORDER BY last_message_at DESC LIMIT ?`)
          .all(accountId, BACKFILL_CAP)) as { peer_id: string; kind: 'dm' | 'group' }[];
    if (rows.length === 0 || this.backfilling.has(accountId)) return this.backfilling.has(accountId) ? 0 : rows.length;
    this.backfilling.add(accountId);
    void this.runBackfill(accountId, rows).finally(() => this.backfilling.delete(accountId));
    return rows.length;
  }

  private async runBackfill(accountId: string, rows: { peer_id: string; kind: 'dm' | 'group' }[]): Promise<void> {
    const save = async (peerId: string, p: ThreadProfile | null | undefined) => {
      if (!p) return;
      try {
        await this.ctx.db.prepare("UPDATE zalo_threads SET name=CASE WHEN ? IS NOT NULL THEN ? ELSE name END, avatar=COALESCE(?, avatar), phone=COALESCE(?, phone), member_count=COALESCE(?, member_count) WHERE account_id=? AND peer_id=?")
                    .run(p.name ?? null, p.name ?? null, p.avatar ?? null, p.phone ?? null, p.memberCount ?? null, accountId, peerId);
      } catch { /* bỏ */ }
    };
    const wait = () => (this.profileDelay > 0 ? new Promise((r) => setTimeout(r, this.profileDelay)) : Promise.resolve());
    try {
      const groups = rows.filter((r) => r.kind === 'group').map((r) => r.peer_id);
      for (let i = 0; i < groups.length; i += GROUP_BATCH) {
        if (this.stopped || !this.live.get(accountId)?.api) return;
        const ids = groups.slice(i, i + GROUP_BATCH);
        const map = await this.groupInfo(accountId, ids);
        for (const id of ids) await save(id, map[id]);
        await wait();
      }
      for (const r of rows.filter((x) => x.kind === 'dm')) {
        if (this.stopped || !this.live.get(accountId)?.api) return;
        await save(r.peer_id, await this.lookupProfile(accountId, r.peer_id, 'dm'));
        await wait();
      }
    } catch { /* bỏ */ }
  }

  private async groupInfo(accountId: string, ids: string[]): Promise<Record<string, ThreadProfile>> {
    const out: Record<string, ThreadProfile> = {};
    try {
      const api = this.live.get(accountId)?.api;
      if (!api?.getGroupInfo) return out;
      const r = await api.getGroupInfo(ids);
      for (const id of ids) {
        const g = r?.gridInfoMap?.[id];
        if (g) {
          let members = (g.currentMems ?? []).filter((x) => x && x.id).map((x) => ({ uid: String(x.id), name: x.dName || x.zaloName || '', avatar: x.avatar || undefined }));
          // Zalo thật thường trả currentMems rỗng, chỉ có memVerList ("uid_ver") / memberIds: tra thêm tên/ảnh một nhóm nhỏ thành viên (đủ ghép avatar nhóm).
          if (members.length === 0 && api.getGroupMembersInfo) {
            const uids = [...new Set([...(g.memVerList ?? []).map((v) => String(v).split('_')[0] ?? ''), ...(g.memberIds ?? []).map(String)])].filter((u): u is string => !!u && u !== accountId).slice(0, GROUP_MEMBER_SAMPLE);
            if (uids.length > 0) {
              try {
                const prof = (await api.getGroupMembersInfo(uids))?.profiles ?? {};
                members = uids.flatMap((u) => {
                  const p = prof[u] ?? prof[`${u}_0`];
                  return p ? [{ uid: u, name: p.displayName || p.zaloName || '', avatar: p.avatar || undefined }] : [];
                });
              } catch { /* bỏ: thiếu ảnh thành viên thì avatar nhóm hiện chữ cái */ }
            }
          }
          out[id] = { name: g.name || undefined, avatar: g.fullAvt || g.avt || undefined, memberCount: typeof g.totalMember === 'number' ? g.totalMember : undefined, members };
          await this.saveMembers(accountId, id, members);
        }
      }
    } catch { /* bỏ */ }
    return out;
  }

  /** Ghi thành viên nhóm vào bộ nhớ đệm người (tên/ảnh) và bảng thành viên của nhóm. Không ném lỗi. */
  private async saveMembers(accountId: string, peerId: string, members: { uid: string; name: string; avatar?: string }[]): Promise<void> {
    if (members.length === 0) return;
    try {
      const db = this.ctx.db;
      const th = (await db.prepare('SELECT id FROM zalo_threads WHERE account_id=? AND peer_id=?').get(accountId, peerId)) as { id: number } | undefined;
      const up = db.prepare("INSERT INTO zalo_people (account_id, uid, name, avatar, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(account_id, uid) DO UPDATE SET name=CASE WHEN excluded.name<>'' THEN excluded.name ELSE name END, avatar=COALESCE(excluded.avatar, avatar), updated_at=datetime('now')");
      const mem = th ? db.prepare('INSERT OR IGNORE INTO zalo_group_members (account_id, thread_id, uid) VALUES (?, ?, ?)') : null;
      await db.transaction(async () => {
                for (const m of members) {
                  await up.run(accountId, m.uid, m.name, m.avatar || null);
                  if (th && mem) await mem.run(accountId, th.id, m.uid);
                }
              })();
    } catch { /* bỏ */ }
  }

  private pendingPeople = new Map<string, Set<string>>();
  private peopleTimers = new Map<string, NodeJS.Timeout>();
  private peopleTried = new Map<string, number>();

  /** Xếp hàng tra tên/ảnh của người gửi trong nhóm (gom ~1 giây rồi gọi một lượt). Bỏ qua nếu đã có và còn mới (<24h) hoặc vừa thử trong 10 phút. Không ném lỗi. */
  async queuePerson(accountId: string, uid: string): Promise<void> {
    try {
      if (!uid || uid === accountId) return;
      const key = `${accountId}:${uid}`;
      const now = Date.now();
      const tried = this.peopleTried.get(key);
      if (tried !== undefined && now - tried < PEOPLE_RETRY_MS) return;
      const row = await this.ctx.db.prepare("SELECT 1 FROM zalo_people WHERE account_id=? AND uid=? AND updated_at > datetime('now', '-1 day')").get(accountId, uid);
      if (row) return;
      this.peopleTried.set(key, now);
      let set = this.pendingPeople.get(accountId);
      if (!set) { set = new Set(); this.pendingPeople.set(accountId, set); }
      set.add(uid);
      if (!this.peopleTimers.has(accountId)) {
        const t = setTimeout(() => { this.peopleTimers.delete(accountId); void this.flushPeople(accountId); }, this.peopleDelay);
        t.unref?.();
        this.peopleTimers.set(accountId, t);
      }
    } catch { /* bỏ */ }
  }

  private async flushPeople(accountId: string): Promise<void> {
    const uids = [...(this.pendingPeople.get(accountId) ?? [])];
    this.pendingPeople.delete(accountId);
    const api = this.live.get(accountId)?.api;
    if (!api || uids.length === 0) return;
    const found: Record<string, { displayName?: string; zaloName?: string; avatar?: string }> = {};
    try {
      for (let i = 0; i < uids.length; i += PEOPLE_BATCH) {
        const part = uids.slice(i, i + PEOPLE_BATCH);
        try {
          if (api.getGroupMembersInfo) Object.assign(found, (await api.getGroupMembersInfo(part))?.profiles ?? {});
          else for (const u of part) Object.assign(found, (await api.getUserInfo(u))?.changed_profiles ?? {});
        } catch { /* lượt này hỏng: bỏ, sẽ thử lại sau 10 phút */ }
      }
      const up = this.ctx.db.prepare("INSERT INTO zalo_people (account_id, uid, name, avatar, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(account_id, uid) DO UPDATE SET name=CASE WHEN excluded.name<>'' THEN excluded.name ELSE name END, avatar=COALESCE(excluded.avatar, avatar), updated_at=datetime('now')");
      for (const u of uids) {
        const p = found[u] ?? found[`${u}_0`];
        if (p) await up.run(accountId, u, p.displayName || p.zaloName || '', p.avatar || null);
      }
    } catch { /* bỏ */ }
  }

  /**
   * Chạy một lệnh zca-js thô (đọc nhóm, bạn bè, kết bạn, vào nhóm...) trên phiên đang kết nối của nick.
   * Không qua bộ đếm tin (việc chống spam do nơi gọi tự lo); queue=true thì xếp hàng cùng các lệnh gửi của nick.
   */
  async withApi<T>(accountId: string, fn: (api: ZaloApiLike) => Promise<T>, opts: { queue?: boolean } = {}): Promise<{ ok: true; value: T } | { ok: false; code: 'NOT_CONNECTED' | 'ERROR'; message: string }> {
    const run = async (): Promise<{ ok: true; value: T } | { ok: false; code: 'NOT_CONNECTED' | 'ERROR'; message: string }> => {
      const l = this.live.get(accountId);
      if (!l?.api || l.connection !== 'connected') return { ok: false, code: 'NOT_CONNECTED', message: 'Nick Zalo chưa kết nối. Chờ vài giây hoặc đăng nhập lại.' };
      try {
        return { ok: true, value: await fn(l.api) };
      } catch (e) {
        return { ok: false, code: 'ERROR', message: `Zalo báo lỗi: ${errText(e)}` };
      }
    };
    if (!opts.queue) return run();
    const l = this.liveOf(accountId);
    const p = l.chain.then(run);
    l.chain = p.catch(() => undefined);
    return p;
  }

  /** Nick đang kết nối (có phiên dùng được). */
  isConnected(accountId: string): boolean {
    const l = this.live.get(accountId);
    return !!l?.api && l.connection === 'connected';
  }

  /** Lấy tên/ảnh (DM: + SĐT; nhóm: + số thành viên). Best effort, không ném lỗi. */
  async lookupProfile(accountId: string, peerId: string, kind: 'dm' | 'group' = 'dm'): Promise<ThreadProfile | null> {
    try {
      if (kind === 'group') return (await this.groupInfo(accountId, [peerId]))[peerId] ?? null;
      const api = this.live.get(accountId)?.api;
      if (!api) return null;
      const r = await api.getUserInfo(peerId);
      const p = r?.changed_profiles?.[peerId];
      if (!p) return null;
      return { name: p.displayName || p.zaloName || undefined, avatar: p.avatar || undefined, phone: p.phoneNumber || undefined };
    } catch {
      return null;
    }
  }
}

/** zca-js Message -> NormalizedMessage. Trả null nếu không phải tin chat. */
export function normalize(accountId: string, m: any): NormalizedMessage | null {
  const d = m?.data;
  if (!d || !m.threadId) return null;
  const content = d.content;
  let text = '';
  let msgKind = 'text';
  const msgType = String(d.msgType ?? '');
  let link = null;
  if (typeof content === 'string') {
    text = content;
    link = extractYoutubeFromText(text);
  } else if (content && typeof content === 'object') {
    const rich = extractRichLink(msgType, content);
    if (rich) {
      msgKind = 'link';
      text = rich.text.slice(0, 2000);
      link = rich.link;
    } else if (content.action === 'rtf' && typeof content.title === 'string') {
      msgKind = 'text';
      text = content.title.slice(0, 2000);
      link = extractYoutubeFromText(text);
    } else {
      const t = msgType;
      msgKind = t.includes('photo') || t.includes('gif') ? 'image' : t.includes('file') ? 'file' : t.includes('sticker') ? 'sticker' : t.includes('video') ? 'video' : 'other';
      text = [content.title, content.description].filter((x: unknown) => typeof x === 'string' && x).join(' ').slice(0, 500);
      if (msgKind === 'sticker') text = '';
      if (msgKind === 'file' && typeof content.title === 'string') text = content.title.slice(0, 500);
    }
  }
  const ts = Number(d.ts);
  let contentJson: string | null = null;
  try { contentJson = content === undefined ? null : JSON.stringify(content); } catch { contentJson = null; }
  const q = d.quote;
  const urg = Number(d.urgency);
  return {
    accountId,
    peerId: String(m.threadId),
    kind: m.type === 1 ? 'group' : 'dm',
    isSelf: !!m.isSelf,
    extId: String(d.msgId ?? d.cliMsgId),
    text,
    msgKind,
    sentAtMs: Number.isFinite(ts) && ts > 0 ? ts : Date.now(),
    senderName: String(d.dName ?? ''),
    senderUid: m.isSelf ? accountId : d.uidFrom && String(d.uidFrom) !== '0' ? String(d.uidFrom) : '',
    mentionsMe: !m.isSelf && Array.isArray(d.mentions) && d.mentions.some((x: any) => x && String(x.uid) === accountId),
    quoteOfMine: !m.isSelf && !!d.quote && String(d.quote.ownerId) === accountId,
    cliMsgId: d.cliMsgId !== undefined && d.cliMsgId !== null && String(d.cliMsgId) !== '' ? String(d.cliMsgId) : undefined,
    msgType: msgType || undefined,
    ttl: Number.isFinite(Number(d.ttl)) ? Number(d.ttl) : undefined,
    contentJson,
    quote: q && typeof q === 'object'
      ? { ownerId: String(q.ownerId ?? ''), globalMsgId: String(q.globalMsgId ?? ''), cliMsgId: String(q.cliMsgId ?? ''), text: quoteSummary(q.msg, q.attach, q.cliMsgType), fromName: String(q.fromD ?? '') }
      : null,
    media: extractMedia(msgType, msgKind, content),
    link,
    urgency: urg === 1 || urg === 2 ? urg : 0,
  };
}
