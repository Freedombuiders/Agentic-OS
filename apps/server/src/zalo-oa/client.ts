// [BW] Gọi API Zalo Official Account (openapi.zalo.me) và OAuth v4 (oauth.zaloapp.com).
// Chưa chạy thử với OA thật: cần App ID + Secret key của ứng dụng Zalo for Developers và token OA của Bluewind.
import crypto from 'node:crypto';

const OPENAPI = 'https://openapi.zalo.me';
const OAUTH = 'https://oauth.zaloapp.com';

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
  const body = await res.json().catch(() => null);
  if (!body) throw new OaError(`Zalo trả về không đọc được (HTTP ${res.status}).`);
  if (typeof body.error === 'number' && body.error !== 0) {
    throw new OaError(`Zalo OA: ${body.message ?? 'lỗi'} (mã ${body.error})`, body.error, AUTH_CODES.has(body.error) || /token/i.test(String(body.message)));
  }
  return body;
}

const get = (path: string, token: string, data?: unknown) =>
  call(`${OPENAPI}${path}${data === undefined ? '' : `?data=${encodeURIComponent(JSON.stringify(data))}`}`, { headers: { access_token: token } });

export interface OaInfo { oaId: string; name: string; avatar: string | null }

export async function getOaInfo(token: string): Promise<OaInfo> {
  const r = await get('/v2.0/oa/getoa', token);
  const d = r.data ?? {};
  return { oaId: String(d.oa_id ?? ''), name: String(d.name ?? ''), avatar: d.avatar ?? null };
}

export interface OaTokens { accessToken: string; refreshToken: string; expiresAt: string }

/** Gia hạn token OA. Refresh token chỉ dùng được một lần: luôn lưu cái mới. */
export async function refreshTokens(appId: string, secretKey: string, refreshToken: string): Promise<OaTokens> {
  const r = await call(`${OAUTH}/v4/oa/access_token`, {
    method: 'POST',
    headers: { secret_key: secretKey, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ app_id: appId, grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  if (!r.access_token) throw new OaError(`Zalo không gia hạn được token: ${r.error_description ?? r.error_name ?? r.message ?? 'lỗi'}`, undefined, true);
  return { accessToken: r.access_token, refreshToken: r.refresh_token ?? refreshToken, expiresAt: new Date(Date.now() + Number(r.expires_in ?? 90000) * 1000).toISOString() };
}

/** Một tin trong listrecentchat / conversation. src = 1: người dùng gửi tới OA; src = 0: OA gửi đi. */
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

export async function listRecentChat(token: string, offset = 0, count = 10): Promise<OaRawMessage[]> {
  const r = await get('/v2.0/oa/listrecentchat', token, { offset, count });
  return Array.isArray(r.data) ? r.data : [];
}

export async function conversation(token: string, userId: string, offset = 0, count = 10): Promise<OaRawMessage[]> {
  const r = await get('/v2.0/oa/conversation', token, { user_id: userId, offset, count });
  return Array.isArray(r.data) ? r.data : [];
}

export async function sendText(token: string, userId: string, text: string): Promise<{ messageId: string }> {
  const r = await call(`${OPENAPI}/v3.0/oa/message/cs`, {
    method: 'POST',
    headers: { access_token: token, 'content-type': 'application/json' },
    body: JSON.stringify({ recipient: { user_id: userId }, message: { text } }),
  });
  return { messageId: String(r.data?.message_id ?? '') };
}

export async function userDetail(token: string, userId: string): Promise<{ name?: string; avatar?: string; phone?: string }> {
  const r = await get('/v3.0/oa/user/detail', token, { user_id: userId });
  const d = r.data ?? {};
  const avatar = d.avatars?.['240'] ?? d.avatar ?? undefined;
  const phone = d.shared_info?.phone ? String(d.shared_info.phone) : undefined;
  return { name: d.display_name || undefined, avatar, phone };
}

/** Kiểm chữ ký webhook: X-ZEvent-Signature = "mac=" + sha256(appId + body thô + timestamp + OA secret key). */
export function verifyWebhook(appId: string, rawBody: string, timestamp: string, oaSecretKey: string, header: string | undefined): boolean {
  if (!header) return false;
  const want = crypto.createHash('sha256').update(appId + rawBody + timestamp + oaSecretKey).digest('hex');
  const got = header.replace(/^mac=/, '').trim();
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
