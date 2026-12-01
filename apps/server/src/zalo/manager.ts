// ZaloManager: giữ phiên zca-js của các nick, đăng nhập QR, nhận tin, gửi tin qua bộ chống khoá.
// Gói gọn mọi lỗi của zca-js tại đây để sau này tách thành tiến trình riêng.
import crypto from 'node:crypto';
import type { ZaloAccount, ZaloConnection, ZaloLoginSession, ZaloSendCode } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { checkSend, dailyCap, isQuietHour, recordReject, recordSent, sentToday, warmupWeek, type AccountLimitRow, type SendActor } from './limits.js';
import type { NormalizedMessage, QrHandle, ZaloApiLike, ZaloCredentials, ZaloLibLike } from './types.js';

export type SendResult =
  | { ok: true; extId: string; sentAt: string }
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

const RECONNECT_MS = [5_000, 15_000, 30_000, 60_000, 300_000];
const QR_TTL_MS = 4 * 60_000;
const ECHO_DELAY_MS = 1500;

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class ZaloManager {
  private live = new Map<string, Live>();
  private logins = new Map<string, LoginState>();
  private onMessage: ((m: NormalizedMessage) => void) | null = null;
  private stopped = false;
  private cipher: Cipher;
  readonly now: () => Date;

  constructor(
    private ctx: ServerContext,
    private lib: ZaloLibLike,
    opts: { cipher?: Cipher; now?: () => Date; echoDelayMs?: number } = {},
  ) {
    this.cipher = opts.cipher ?? createCipher();
    this.now = opts.now ?? (() => new Date());
    this.echoDelay = opts.echoDelayMs ?? ECHO_DELAY_MS;
  }
  private echoDelay: number;

  setMessageHandler(fn: ((m: NormalizedMessage) => void) | null): void {
    this.onMessage = fn;
  }

  /** Đăng nhập lại mọi nick đã lưu. Không ném lỗi. */
  async start(): Promise<void> {
    this.stopped = false;
    const rows = this.ctx.db.prepare('SELECT id FROM zalo_accounts WHERE session_enc IS NOT NULL').all() as { id: string }[];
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
      const had = this.ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(accountId);
      if (had) this.ctx.db.prepare('UPDATE zalo_accounts SET session_enc=?, label=? WHERE id=?').run(enc, label, accountId);
      else this.ctx.db.prepare('INSERT INTO zalo_accounts (id, label, session_enc) VALUES (?, ?, ?)').run(accountId, label, enc);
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
      const row = this.ctx.db.prepare('SELECT session_enc FROM zalo_accounts WHERE id=?').get(accountId) as { session_enc: string | null } | undefined;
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
      ln.on('message', (m: any) => this.handleRaw(accountId, m));
      ln.start({ retryOnClose: true });
    } catch (e) {
      l.lastError = errText(e);
      this.scheduleReconnect(accountId, 'disconnected');
    }
  }

  private handleRaw(accountId: string, m: any): void {
    try {
      const n = normalize(accountId, m);
      if (!n) return;
      const deliver = () => { try { this.onMessage?.(n); } catch (e) { this.ctx.log(`[zalo] xử lý tin lỗi: ${errText(e)}`); } };
      // Tin của chính nick: đợi chút để tin mình vừa gửi từ app kịp ghi vào DB, tránh lưu trùng.
      if (n.isSelf) { const t = setTimeout(deliver, this.echoDelay); t.unref?.(); } else deliver();
    } catch (e) {
      this.ctx.log(`[zalo] tin lạ bị bỏ qua: ${errText(e)}`);
    }
  }

  /** Dùng trong test: giả lập tin đến như listener. */
  feed(accountId: string, raw: unknown): void { this.handleRaw(accountId, raw); }

  // ---------- gửi ----------

  async send(accountId: string, threadId: number, text: string, actor: SendActor): Promise<SendResult> {
    const l = this.liveOf(accountId);
    const run = l.chain.then(() => this.doSend(accountId, threadId, text, actor));
    l.chain = run.catch(() => undefined);
    return run;
  }

  private async doSend(accountId: string, threadId: number, text: string, actor: SendActor): Promise<SendResult> {
    const db = this.ctx.db;
    const acc = db.prepare('SELECT * FROM zalo_accounts WHERE id=?').get(accountId) as AccountLimitRow | undefined;
    if (!acc) return { ok: false, code: 'NOT_CONNECTED', message: 'Không tìm thấy nick Zalo.' };
    const l = this.liveOf(accountId);
    if (!l.api || l.connection !== 'connected') return { ok: false, code: 'NOT_CONNECTED', message: 'Nick Zalo chưa kết nối. Chờ vài giây hoặc đăng nhập lại.' };
    const th = db.prepare('SELECT peer_id, kind FROM zalo_threads WHERE id=? AND account_id=?').get(threadId, accountId) as { peer_id: string; kind: string } | undefined;
    if (!th) return { ok: false, code: 'ERROR', message: 'Không tìm thấy hội thoại.' };
    const now = this.now();
    const chk = checkSend(db, acc, threadId, actor, now);
    if (!chk.ok) return chk;
    try {
      const res = await l.api.sendMessage(text, th.peer_id, th.kind === 'group' ? 1 : 0);
      const extId = String(res?.message?.msgId ?? `local-${crypto.randomUUID()}`);
      recordSent(db, accountId, threadId, now);
      return { ok: true, extId, sentAt: now.toISOString() };
    } catch (e) {
      const isApi = (e as { constructor?: { name?: string } })?.constructor?.name === 'ZaloApiError';
      if (isApi) {
        const locked = recordReject(db, accountId, threadId);
        if (locked) this.ctx.log(`[zalo] tự khoá gửi nick ${accountId}: ${locked}`);
        return { ok: false, code: 'REJECTED', message: `Zalo từ chối gửi: ${errText(e)}${locked ? `. ${locked}, đã tự khoá gửi.` : ''}` };
      }
      return { ok: false, code: 'ERROR', message: `Gửi lỗi: ${errText(e)}` };
    }
  }

  // ---------- đọc / quản lý nick ----------

  listAccounts(): ZaloAccount[] {
    const now = this.now();
    const rows = this.ctx.db.prepare('SELECT * FROM zalo_accounts ORDER BY created_at').all() as (AccountLimitRow & { label: string })[];
    return rows.map((r) => {
      const l = this.live.get(r.id);
      const saved = (this.ctx.db.prepare('SELECT session_enc IS NOT NULL AS s FROM zalo_accounts WHERE id=?').get(r.id) as { s: number }).s;
      return {
        id: r.id,
        label: r.label,
        connection: l?.connection ?? (saved ? 'connecting' : 'need-login'),
        sendEnabled: !!r.send_enabled,
        lockedReason: r.locked_reason,
        warmupWeek: warmupWeek(r, now),
        sentToday: sentToday(this.ctx.db, r.id, now),
        dailyCap: dailyCap(r, now),
        quietNow: isQuietHour(now),
        lastError: l?.lastError ?? null,
      };
    });
  }

  patchAccount(id: string, p: { sendEnabled?: boolean; label?: string }): boolean {
    const db = this.ctx.db;
    if (!db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return false;
    if (p.label !== undefined) db.prepare('UPDATE zalo_accounts SET label=? WHERE id=?').run(p.label, id);
    if (p.sendEnabled !== undefined) {
      // Bật lại "Cho phép gửi tin" = mở khoá (như bản cũ) và xoá chuỗi từ chối.
      db.prepare('UPDATE zalo_accounts SET send_enabled=?, locked_reason=NULL WHERE id=?').run(p.sendEnabled ? 1 : 0, id);
      if (p.sendEnabled) db.prepare('DELETE FROM zalo_rejects WHERE account_id=?').run(id);
    }
    return true;
  }

  /** Đăng xuất khỏi app: bỏ phiên đã lưu, giữ hội thoại. */
  logout(id: string): boolean {
    if (!this.ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return false;
    const l = this.live.get(id);
    if (l) { if (l.timer) clearTimeout(l.timer); try { l.api?.listener.stop(); } catch { /* bỏ */ } this.live.delete(id); }
    this.ctx.db.prepare('UPDATE zalo_accounts SET session_enc=NULL WHERE id=?').run(id);
    return true;
  }

  /** Lấy tên/ảnh/SĐT khách (best effort, không ném lỗi). */
  async lookupProfile(accountId: string, peerId: string): Promise<{ name?: string; avatar?: string; phone?: string } | null> {
    try {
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
  if (typeof content === 'string') text = content;
  else if (content && typeof content === 'object') {
    const t = String(d.msgType ?? '');
    msgKind = t.includes('photo') ? 'image' : t.includes('file') ? 'file' : t.includes('sticker') ? 'sticker' : t.includes('video') ? 'video' : 'other';
    text = [content.title, content.description].filter((x: unknown) => typeof x === 'string' && x).join(' ').slice(0, 500);
  }
  const ts = Number(d.ts);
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
    mentionsMe: !m.isSelf && Array.isArray(d.mentions) && d.mentions.some((x: any) => x && String(x.uid) === accountId),
    quoteOfMine: !m.isSelf && !!d.quote && String(d.quote.ownerId) === accountId,
  };
}
