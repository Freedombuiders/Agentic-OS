// [BW] Zalo OA của Bluewind nối vào hộp thư Chăm sóc: đọc tin (hỏi định kỳ, hoặc webhook nếu máy có địa chỉ công khai),
// gửi trả lời qua API tin tư vấn, tra hồ sơ khách (số điện thoại nếu khách đã chia sẻ) để CRM và đơn hàng nhận ra khách.
import { crmNormPhone } from '@aios/shared';
import type { Feature, ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { careIngest } from '../care/wire.js';
import { getZaloManager } from '../zalo/registry.js';
import type { OaBridge, SendResult } from '../zalo/manager.js';
import type { NormalizedMessage } from '../zalo/types.js';
import { parseJsonSafe } from '../commerce/adapters/types.js';
import { OaError, conversation, getOaInfo, listRecentChat, refreshTokens, sendText, splitText, userDetail, verifyWebhook, type OaRawMessage } from './client.js';

interface OaRow {
  app_id: string; oa_id: string; oa_name: string; avatar: string | null; secrets_enc: string | null; token_expires_at: string | null;
  poll_enabled: number; last_poll_at: string | null; last_error: string | null;
}
interface Secrets { secretKey?: string; oaSecretKey?: string; accessToken?: string; refreshToken?: string }

export interface OaStatus {
  configured: boolean;
  connected: boolean;
  appId: string;
  oaId: string;
  oaName: string;
  avatar: string | null;
  accountId: string | null;
  saved: Array<keyof Secrets>;
  tokenExpiresAt: string | null;
  pollEnabled: boolean;
  lastPollAt: string | null;
  lastError: string | null;
  webhookPath: string;
  conversations: number;
  needReply: number;
}

const row = (ctx: ServerContext) => ctx.db.prepare('SELECT * FROM zalo_oa WHERE id=1').get() as OaRow;
const accountIdOf = (r: OaRow) => (r.oa_id ? `oa:${r.oa_id}` : null);

function secretsOf(r: OaRow): Secrets {
  if (!r.secrets_enc) return {};
  try { return JSON.parse(createCipher().decrypt(r.secrets_enc)) as Secrets; } catch { return {}; }
}
function saveSecrets(ctx: ServerContext, s: Secrets): void {
  ctx.db.prepare('UPDATE zalo_oa SET secrets_enc=?, updated_at=? WHERE id=1').run(createCipher().encrypt(JSON.stringify(s)), new Date().toISOString());
}
const setError = (ctx: ServerContext, msg: string | null) => ctx.db.prepare('UPDATE zalo_oa SET last_error=? WHERE id=1').run(msg);

export function oaStatus(ctx: ServerContext): OaStatus {
  const r = row(ctx);
  const s = secretsOf(r);
  const acc = accountIdOf(r);
  const counts = acc
    ? (ctx.db.prepare("SELECT COUNT(*) AS n, SUM(c.status='reply') AS r FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.account_id=?").get(acc) as { n: number; r: number | null })
    : { n: 0, r: 0 };
  return {
    configured: !!(r.app_id && s.accessToken),
    connected: !!(acc && s.accessToken && !r.last_error),
    appId: r.app_id,
    oaId: r.oa_id,
    oaName: r.oa_name,
    avatar: r.avatar,
    accountId: acc,
    saved: (Object.keys(s) as Array<keyof Secrets>).filter((k) => !!s[k]),
    tokenExpiresAt: r.token_expires_at,
    pollEnabled: !!r.poll_enabled,
    lastPollAt: r.last_poll_at,
    lastError: r.last_error,
    webhookPath: '/api/zalo-oa/webhook',
    conversations: counts.n,
    needReply: counts.r ?? 0,
  };
}

/** Token còn dưới 30 phút thì gia hạn trước. */
async function token(ctx: ServerContext, force = false): Promise<string> {
  const r = row(ctx);
  const s = secretsOf(r);
  if (!s.accessToken) throw new OaError('Chưa có access token của OA.', undefined, true);
  const exp = r.token_expires_at ? Date.parse(r.token_expires_at) : 0;
  if ((force || (exp && exp - Date.now() < 30 * 60_000)) && s.refreshToken && s.secretKey && r.app_id) {
    const t = await refreshTokens(r.app_id, s.secretKey, s.refreshToken);
    saveSecrets(ctx, { ...s, accessToken: t.accessToken, refreshToken: t.refreshToken });
    ctx.db.prepare('UPDATE zalo_oa SET token_expires_at=? WHERE id=1').run(t.expiresAt);
    return t.accessToken;
  }
  return s.accessToken;
}

async function withToken<T>(ctx: ServerContext, fn: (t: string) => Promise<T>): Promise<T> {
  try {
    return await fn(await token(ctx));
  } catch (e) {
    if (!(e instanceof OaError) || !e.auth) throw e;
    return fn(await token(ctx, true));
  }
}

export interface OaConfigInput { appId?: string; secretKey?: string; oaSecretKey?: string; accessToken?: string; refreshToken?: string; pollEnabled?: boolean }

/** Lưu khoá (ô trống = giữ cũ), đọc thông tin OA, tạo "tài khoản" oa:<id> để hộp thư Chăm sóc hiện OA như một nick. */
export async function saveConfig(ctx: ServerContext, b: OaConfigInput): Promise<OaStatus> {
  const r = row(ctx);
  const s = secretsOf(r);
  for (const k of ['secretKey', 'oaSecretKey', 'accessToken', 'refreshToken'] as const) if (b[k]?.trim()) s[k] = b[k]!.trim();
  if (b.appId?.trim()) ctx.db.prepare('UPDATE zalo_oa SET app_id=? WHERE id=1').run(b.appId.trim());
  if (b.pollEnabled !== undefined) ctx.db.prepare('UPDATE zalo_oa SET poll_enabled=? WHERE id=1').run(b.pollEnabled ? 1 : 0);
  saveSecrets(ctx, s);
  if (b.accessToken?.trim()) ctx.db.prepare('UPDATE zalo_oa SET token_expires_at=? WHERE id=1').run(new Date(Date.now() + 24 * 3600_000).toISOString());
  if (s.accessToken) await connect(ctx);
  return oaStatus(ctx);
}

export async function connect(ctx: ServerContext): Promise<OaStatus> {
  try {
    const info = await withToken(ctx, getOaInfo);
    if (!info.oaId) throw new OaError('Zalo không trả về mã OA.');
    ctx.db.prepare('UPDATE zalo_oa SET oa_id=?, oa_name=?, avatar=?, last_error=NULL WHERE id=1').run(info.oaId, info.name, info.avatar);
    ctx.db
      .prepare("INSERT INTO zalo_accounts (id, label, send_enabled, warmup_enabled) VALUES (?, ?, 1, 0) ON CONFLICT(id) DO UPDATE SET label=excluded.label")
      .run(`oa:${info.oaId}`, `Zalo OA · ${info.name || 'Bluewind'}`);
    ctx.db.prepare('UPDATE zalo_accounts SET display_name=?, avatar=? WHERE id=?').run(info.name, info.avatar, `oa:${info.oaId}`);
  } catch (e) {
    setError(ctx, e instanceof Error ? e.message : String(e));
  }
  return oaStatus(ctx);
}

export function disconnect(ctx: ServerContext): OaStatus {
  ctx.db.prepare("UPDATE zalo_oa SET secrets_enc=NULL, token_expires_at=NULL, last_error=NULL WHERE id=1").run();
  return oaStatus(ctx);
}

const KIND: Record<string, string> = { text: 'text', photo: 'image', image: 'image', sticker: 'sticker', gif: 'image', link: 'link', file: 'file', voice: 'voice', location: 'location' };
const LABEL: Record<string, string> = { image: '[Ảnh]', sticker: '[Sticker]', file: '[Tệp]', voice: '[Tin nhắn thoại]', location: '[Vị trí]', link: '[Liên kết]' };

/** src = 1: khách gửi tới OA; src = 0: OA gửi đi. Thiếu src thì so người gửi với mã OA. */
const isFromUser = (m: OaRawMessage, oaId: string) => m.src === 1 || (m.src !== 0 && m.from_id !== oaId);
const peerOf = (m: OaRawMessage, oaId: string) => (isFromUser(m, oaId) ? m.from_id : m.to_id);

function toNormalized(accountId: string, oaId: string, m: OaRawMessage): NormalizedMessage {
  const fromUser = isFromUser(m, oaId);
  const kind = KIND[m.type] ?? 'text';
  return {
    accountId,
    peerId: fromUser ? m.from_id : m.to_id,
    kind: 'dm',
    isSelf: !fromUser,
    extId: String(m.message_id),
    text: m.message || LABEL[kind] || '',
    msgKind: kind,
    sentAtMs: Number(m.time) || Date.now(),
    senderName: fromUser ? (m.from_display_name ?? '') : (m.to_display_name ?? ''),
    senderUid: fromUser ? m.from_id : oaId,
    media: m.url || m.thumb ? { url: m.url ?? null, thumb: m.thumb ?? null, name: null, size: null, width: null, height: null } : null,
  };
}

/** Mỗi lần hỏi tối đa bao nhiêu hội thoại có tin mới (mỗi hội thoại thêm 1 lần gọi API). */
const MAX_FRESH_CONVERSATIONS = 10;

/**
 * Hỏi Zalo các tin mới. listrecentchat có thể chỉ trả tin cuối của mỗi hội thoại, nên hội thoại nào có tin mới nhất
 * chưa lưu thì đọc thêm 10 tin gần nhất của hội thoại đó (khách nhắn liền 3 tin trong 20 giây vẫn đủ). Tin đã có thì ingest tự bỏ qua.
 */
export async function pollOnce(ctx: ServerContext): Promise<{ fetched: number }> {
  const r = row(ctx);
  const acc = accountIdOf(r);
  if (!acc) return { fetched: 0 };
  try {
    const recent = await withToken(ctx, (t) => listRecentChat(t, 0, 10));
    const newest = new Map<string, OaRawMessage>();
    for (const m of recent) {
      const peer = peerOf(m, r.oa_id);
      if (!/^\d+$/.test(peer)) continue;
      const cur = newest.get(peer);
      if (!cur || m.time > cur.time) newest.set(peer, m);
    }
    const stored = ctx.db.prepare('SELECT 1 FROM zalo_messages WHERE account_id=? AND ext_id=?');
    const fresh = [...newest.entries()].filter(([, m]) => !stored.get(acc, m.message_id)).slice(0, MAX_FRESH_CONVERSATIONS);
    const all = new Map<string, OaRawMessage>(recent.map((m) => [m.message_id, m]));
    for (const [peer] of fresh) for (const m of await withToken(ctx, (t) => conversation(t, peer, 0, 10))) all.set(m.message_id, m);
    const msgs = [...all.values()].filter((m) => m.message_id);
    // Cũ trước, mới sau: hộp thư giữ đúng thứ tự, bot chỉ trả lời tin mới nhất.
    for (const m of msgs.sort((a, b) => a.time - b.time)) careIngest(ctx, toNormalized(acc, r.oa_id, m));
    ctx.db.prepare('UPDATE zalo_oa SET last_poll_at=?, last_error=NULL WHERE id=1').run(new Date().toISOString());
    return { fetched: msgs.length };
  } catch (e) {
    setError(ctx, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/** Webhook (tuỳ chọn, cần địa chỉ công khai): kiểm chữ ký rồi đưa tin vào hộp thư. */
export function handleWebhook(ctx: ServerContext, rawBody: string, signature: string | undefined): { ok: boolean; reason?: string } {
  const r = row(ctx);
  const s = secretsOf(r);
  let ev: any;
  try { ev = parseJsonSafe(rawBody); } catch { return { ok: false, reason: 'bad-json' }; }
  if (!s.oaSecretKey || !verifyWebhook(r.app_id, rawBody, String(ev.timestamp ?? ''), s.oaSecretKey, signature)) return { ok: false, reason: 'bad-signature' };
  const acc = accountIdOf(r);
  if (!acc) return { ok: false, reason: 'not-configured' };
  const name = String(ev.event_name ?? '');
  if (!/^(user_send_|oa_send_)/.test(name)) return { ok: true };
  const fromUser = name.startsWith('user_send_');
  const type = name.replace(/^(user|oa)_send_/, '');
  const msg = ev.message ?? {};
  const att = msg.attachments?.[0]?.payload ?? {};
  careIngest(ctx, toNormalized(acc, r.oa_id, {
    src: fromUser ? 1 : 0,
    time: Number(ev.timestamp) || Date.now(),
    type,
    message: msg.text ?? '',
    message_id: String(msg.msg_id ?? `${ev.timestamp}-${ev.sender?.id}`),
    from_id: String(ev.sender?.id ?? ''),
    to_id: String(ev.recipient?.id ?? ''),
    url: att.url,
    thumb: att.thumbnail,
  }));
  return { ok: true };
}

/** Cầu cho ZaloManager: gửi chữ qua API tin tư vấn; ảnh/tệp chưa hỗ trợ. */
function bridge(ctx: ServerContext): OaBridge {
  return {
    async send(accountId, threadId, text, attachment): Promise<SendResult> {
      if (attachment && (!Array.isArray(attachment) || attachment.length)) return { ok: false, code: 'ERROR', message: 'Zalo OA: AIOS mới gửi được tin chữ. Gửi ảnh từ trang quản lý OA.' };
      if (!text.trim()) return { ok: false, code: 'ERROR', message: 'Tin trống.' };
      const th = ctx.db.prepare('SELECT peer_id FROM zalo_threads WHERE id=? AND account_id=?').get(threadId, accountId) as { peer_id: string } | undefined;
      if (!th) return { ok: false, code: 'ERROR', message: 'Không tìm thấy hội thoại.' };
      try {
        // Tin tư vấn tối đa 2000 ký tự: tin dài hơn thì gửi thành nhiều tin liền nhau.
        let first = '';
        for (const part of splitText(text)) {
          const r = await withToken(ctx, (t) => sendText(t, th.peer_id, part));
          first ||= r.messageId;
        }
        return { ok: true, extId: first || `oa-${Date.now()}`, sentAt: new Date().toISOString() };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        // Hết khung tương tác (khách chưa nhắn trong thời gian cho phép) hoặc khách chặn OA.
        return { ok: false, code: e instanceof OaError && e.auth ? 'NOT_CONNECTED' : 'REJECTED', message: msg };
      }
    },
    async lookupProfile(_accountId, peerId) {
      const p = await withToken(ctx, (t) => userDetail(t, peerId));
      if (p.phone) linkPhone(ctx, peerId, p.phone, p.name);
      return p;
    },
    connection() {
      const st = oaStatus(ctx);
      return st.connected ? 'connected' : st.configured ? 'disconnected' : 'need-login';
    },
  };
}

/** Khách OA đã chia sẻ số: nối hội thoại OA với khách CRM cùng số (khách đã mua trên sàn sẽ hiện đơn khi chăm sóc). */
function linkPhone(ctx: ServerContext, peerId: string, phone: string, name?: string): void {
  const acc = accountIdOf(row(ctx));
  const pn = crmNormPhone(phone);
  if (!acc || pn.length < 9) return;
  let c = ctx.db.prepare('SELECT id FROM crm_contacts WHERE phone_norm=? AND deleted_at IS NULL ORDER BY id LIMIT 1').get(pn) as { id: number } | undefined;
  if (!c) {
    const r = ctx.db.prepare("INSERT INTO crm_contacts (name, phone, phone_norm, zalo, lifecycle, source, tags) VALUES (?, ?, ?, ?, 'lead', 'Zalo OA', '[\"bluewind\",\"zalo-oa\"]')").run(name || `Khách ${pn.slice(-4)}`, phone, pn, peerId);
    c = { id: Number(r.lastInsertRowid) };
  }
  ctx.db.prepare("INSERT OR IGNORE INTO crm_contact_links (contact_id, channel, account_id, peer_id) VALUES (?, 'zalo', ?, ?)").run(c.id, acc, peerId);
}

let timer: NodeJS.Timeout | null = null;

export const zaloOaFeature: Feature = {
  name: 'zalo-oa',
  start(ctx) {
    getZaloManager(ctx).setOaBridge(bridge(ctx));
    const tick = () => {
      const r = row(ctx);
      if (r.poll_enabled && r.oa_id && r.secrets_enc) void pollOnce(ctx).catch(() => {});
    };
    timer = setInterval(tick, 20_000);
    setTimeout(tick, 5_000).unref();
  },
  stop() {
    if (timer) clearInterval(timer);
    timer = null;
  },
};
