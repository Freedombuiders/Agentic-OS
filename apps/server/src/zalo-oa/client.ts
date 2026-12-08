// [BW] Gọi API Zalo Official Account (openapi.zalo.me) và OAuth v4 (oauth.zaloapp.com).
// Đã đối chiếu tài liệu developers.zalo.me (12/2026); chưa chạy thử với OA thật.
// Mã người dùng / mã tin của Zalo vượt 2^53: luôn giữ dạng chuỗi, tự ghép tham số data, đọc JSON bằng parseJsonSafe.
import crypto from 'node:crypto';
import { parseJsonSafe } from '../commerce/adapters/types.js';

const OPENAPI = 'https://openapi.zalo.me';
const OAUTH = 'https://oauth.zaloapp.com';

/** Tin tư vấn dạng chữ tối đa 2000 ký tự. */
export const OA_TEXT_MAX = 2000;

export class OaError extends Error {
  constructor(message: string, readonly code?: number, readonly auth = false) {
    super(message);
  }
}

/** Mã lỗi Zalo cho token sai / hết hạn. */
const AUTH_CODES = new Set([-124, -216, -14002, -14014]);

async function call(url: string, init: RequestInit): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    throw new OaError(e instanceof Error && e.name === 'TimeoutError' ? 'Zalo không trả lời (quá thời gian chờ).' : 'Không kết nối được Zalo.');
  }
  let body: any = null;
  try {
    body = parseJsonSafe(await res.text());
  } catch {
    /* không phải JSON */
  }
  if (!body) throw new OaError(`Zalo trả về không đọc được (HTTP ${res.status}).`);
  if (typeof body.error === 'number' && body.error !== 0) {
    throw new OaError(`Zalo OA: ${body.message ?? 'lỗi'} (mã ${body.error})`, body.error, AUTH_CODES.has(body.error) || /token/i.test(String(body.message)));
  }
  return body;
}

/** `data` là chuỗi JSON ghép tay (để mã dài không qua Number). */
const get = (path: string, token: string, data?: string) =>
  call(`${OPENAPI}${path}${data === undefined ? '' : `?data=${encodeURIComponent(data)}`}`, { headers: { access_token: token } });

const digits = (id: string) => {
  const s = String(id).trim();
  if (!/^\d{1,30}$/.test(s)) throw new OaError(`Mã người dùng Zalo không hợp lệ: ${s.slice(0, 40)}`);
  return s;
};
const int = (n: number) => String(Math.max(0, Math.floor(n)));

export interface OaInfo { oaId: string; name: string; avatar: string | null }

export async function getOaInfo(token: string): Promise<OaInfo> {
  const r = await get('/v2.0/oa/getoa', token);
  const d = r.data ?? {};
  return { oaId: String(d.oa_id ?? ''), name: String(d.name ?? ''), avatar: d.avatar ?? null };
}

export interface OaTokens { accessToken: string; refreshToken: string; expiresAt: string }

/** Gia hạn token OA. Refresh token dùng một lần, mỗi lần gia hạn Zalo cấp cái mới và huỷ access token cũ: luôn lưu cả hai. */
export async function refreshTokens(appId: string, secretKey: string, refreshToken: string): Promise<OaTokens> {
  const r = await call(`${OAUTH}/v4/oa/access_token`, {
    method: 'POST',
    headers: { secret_key: secretKey, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ app_id: appId, grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  if (!r.access_token) throw new OaError(`Zalo không gia hạn được token: ${r.error_description ?? r.error_name ?? r.message ?? 'lỗi'}`, undefined, true);
  return { accessToken: r.access_token, refreshToken: r.refresh_token ?? refreshToken, expiresAt: new Date(Date.now() + Number(r.expires_in ?? 90000) * 1000).toISOString() };
}

/** Một tin trong listrecentchat / conversation. src = 1: người dùng gửi tới OA; src = 0: OA gửi đi. time: mili giây. */
export interface OaRawMessage {
  src: number;
  time: number;
  type: string;
  message?: string;
  message_id: string;
  from_id: string;
  to_id: string;
  from_display_name?: string;
  from_avatar?: string;
  to_display_name?: string;
  to_avatar?: string;
  url?: string;
  thumb?: string;
}

const asMessages = (r: any): OaRawMessage[] =>
  (Array.isArray(r.data) ? r.data : []).map((m: any) => ({ ...m, message_id: String(m.message_id ?? ''), from_id: String(m.from_id ?? ''), to_id: String(m.to_id ?? ''), time: Number(m.time) || 0, src: Number(m.src) }));

/** Tin gần nhất của OA (mỗi lần tối đa 10, offset 0 là mới nhất). */
export async function listRecentChat(token: string, offset = 0, count = 10): Promise<OaRawMessage[]> {
  return asMessages(await get('/v2.0/oa/listrecentchat', token, `{"offset":${int(offset)},"count":${int(Math.min(count, 10))}}`));
}

/** Tin trong hội thoại với một người (mỗi lần tối đa 10). */
export async function conversation(token: string, userId: string, offset = 0, count = 10): Promise<OaRawMessage[]> {
  return asMessages(await get('/v2.0/oa/conversation', token, `{"user_id":${digits(userId)},"offset":${int(offset)},"count":${int(Math.min(count, 10))}}`));
}

export async function sendText(token: string, userId: string, text: string): Promise<{ messageId: string }> {
  const r = await call(`${OPENAPI}/v3.0/oa/message/cs`, {
    method: 'POST',
    headers: { access_token: token, 'content-type': 'application/json' },
    body: JSON.stringify({ recipient: { user_id: digits(userId) }, message: { text } }),
  });
  return { messageId: String(r.data?.message_id ?? '') };
}

export async function userDetail(token: string, userId: string): Promise<{ name?: string; avatar?: string; phone?: string }> {
  const r = await get('/v3.0/oa/user/detail', token, `{"user_id":"${digits(userId)}"}`);
  const d = r.data ?? {};
  const avatar = d.avatars?.['240'] ?? d.avatar ?? undefined;
  const phone = d.shared_info?.phone ? String(d.shared_info.phone) : undefined;
  return { name: d.display_name || undefined, avatar, phone };
}

/** Chia tin dài thành các đoạn ≤ max ký tự, ưu tiên cắt ở xuống dòng rồi dấu câu rồi khoảng trắng. */
export function splitText(text: string, max = OA_TEXT_MAX): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const win = rest.slice(0, max);
    const cut = [win.lastIndexOf('\n'), Math.max(win.lastIndexOf('. '), win.lastIndexOf('! '), win.lastIndexOf('? ')) + 1, win.lastIndexOf(' ')].find((i) => i > max * 0.5) ?? max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * Kiểm chữ ký webhook: X-ZEvent-Signature = sha256(appId + body thô + timestamp + OA secret key) (băm thường, không phải HMAC).
 * Nhận cả dạng có tiền tố "mac=" lẫn không, hex hoa hay thường.
 */
export function verifyWebhook(appId: string, rawBody: string, timestamp: string, oaSecretKey: string, header: string | undefined): boolean {
  if (!header) return false;
  const want = crypto.createHash('sha256').update(appId + rawBody + timestamp + oaSecretKey).digest('hex');
  const got = header.replace(/^\s*mac\s*=\s*/i, '').trim().toLowerCase();
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
