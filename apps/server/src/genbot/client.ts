// GenBot Bot API client: POST {base_url}/hooks/api/bots/{bot_id}/messages with a Bearer key.
// The key goes only to base_url: redirects are never followed, plain http:// is loopback-only.
export const MAX_MESSAGE_CHARS = 20_000;
export const RATE_LIMIT = { limit: 10, windowMs: 60_000 };
const BOT_ID_RE = /^[\w-]{1,128}$/;
const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|::1)$/i;

export interface SendOptions {
  baseUrl: string;
  botId: string;
  key: string;
  message: string;
  /** Tiếp tục luồng GenBot đã mở bằng Bot API (bỏ trống = mở luồng mới). */
  thread?: string;
  /** Số giây GenBot chờ câu trả lời trước khi trả 202 kèm luồng (mặc định 50). 0 = trả luồng ngay khi bot bắt đầu chạy. */
  wait?: number;
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

export type SendResult =
  | { ok: true; reply: string; thread?: string }
  | { ok: true; pending: true; thread: string; status: 'working' | 'needs_approval' }
  | { ok: false; status?: number; error: string };

const HINTS: Record<number, string> = {
  400: 'GenBot không nhận được yêu cầu',
  401: 'Khoá Bot API sai hoặc đã bị thay bằng khoá mới: chọn lại bot ở Chăm sóc Zalo và tạo khoá mới',
  403: 'Bot API đang tắt, sai bot_id, gói GenBot Cloud Starter không có Bot API, hoặc AI của bot không chạy nhốt được',
  404: 'Không tìm thấy bot hoặc luồng trong GenBot',
  409: 'Bot đang bận, thử lại sau',
  413: 'Yêu cầu quá lớn',
  415: 'GenBot chỉ nhận JSON',
  429: 'Quá 10 lượt gọi mỗi phút cho khoá này',
  502: 'Bot GenBot không trả lời được (xem thẻ Bot API trong app GenBot)',
};

const calls = new Map<string, number[]>();
/** Test helper. */
export function resetGate(): void {
  calls.clear();
}

function checkBaseUrl(raw: string): string | { error: string } {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { error: `base_url không hợp lệ: "${raw.slice(0, 80)}".` };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'base_url phải bắt đầu bằng http:// (máy này) hoặc https://.' };
  if (u.username || u.password) return { error: 'base_url không được chứa tên đăng nhập hay mật khẩu.' };
  if (u.search || u.hash) return { error: 'base_url không được có phần "?…" hay "#…".' };
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (u.protocol === 'http:' && !LOOPBACK.test(host)) return { error: `http:// chỉ được trỏ về máy này (127.0.0.1, localhost). Với "${host}" hãy dùng https://.` };
  return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
}

export async function sendToBot(o: SendOptions): Promise<SendResult> {
  const base = checkBaseUrl(o.baseUrl);
  if (typeof base !== 'string') return { ok: false, error: base.error };
  if (!BOT_ID_RE.test(o.botId)) return { ok: false, error: 'bot_id chỉ gồm chữ, số, "_" và "-" (tối đa 128 ký tự).' };
  if (!o.key.trim()) return { ok: false, error: 'Chưa có khoá Bot API cho bot này. Chọn bot ở Chăm sóc Zalo để AIOS tự liên kết.' };
  if (!o.message.trim()) return { ok: false, error: 'Tin gửi GenBot đang trống.' };
  const message = o.message.length > MAX_MESSAGE_CHARS ? o.message.slice(0, MAX_MESSAGE_CHARS) : o.message;

  const now = (o.now ?? Date.now)();
  const gateKey = `${base}|${o.botId}`;
  const recent = (calls.get(gateKey) ?? []).filter((t) => t > now - RATE_LIMIT.windowMs);
  if (recent.length >= RATE_LIMIT.limit) {
    const wait = Math.ceil((recent[0]! + RATE_LIMIT.windowMs - now) / 1000);
    calls.set(gateKey, recent);
    return { ok: false, status: 429, error: `Quá ${RATE_LIMIT.limit} lượt mỗi phút cho bot này. Thử lại sau ${wait} giây.` };
  }
  recent.push(now);
  calls.set(gateKey, recent);

  const redact = (s: string) => s.split(o.key).join('[redacted]');
  let res: Response;
  try {
    res = await (o.fetch ?? fetch)(`${base}/hooks/api/bots/${encodeURIComponent(o.botId)}/messages`, {
      method: 'POST',
      redirect: 'manual',
      headers: { authorization: `Bearer ${o.key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message, wait: o.wait ?? 50, ...(o.thread ? { thread: o.thread } : {}) }),
      signal: AbortSignal.timeout(o.timeoutMs ?? 60_000),
    });
  } catch {
    return { ok: false, error: 'Không kết nối được GenBot. Mở app GenBot; kiểm tra địa chỉ và cổng ở base_url.' };
  }
  if (res.status >= 300 && res.status < 400) {
    return { ok: false, status: res.status, error: `GenBot trả chuyển hướng (${res.status}). Khoá không được gửi theo: sửa base_url thành địa chỉ cuối.` };
  }
  let body: Record<string, unknown> = {};
  try {
    const p: unknown = await res.json();
    if (p && typeof p === 'object') body = p as Record<string, unknown>;
  } catch {
    /* non-JSON */
  }
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  if (res.status === 200) {
    const reply = str(body.reply);
    if (!reply?.trim()) return { ok: false, status: 200, error: 'GenBot trả 200 nhưng câu trả lời trống (xem luồng trong app GenBot).' };
    return { ok: true, reply, thread: str(body.thread) };
  }
  if (res.status === 202) {
    const thread = str(body.thread);
    if (thread && (body.status === 'working' || body.status === 'needs_approval')) return { ok: true, pending: true, thread, status: body.status };
    return { ok: false, status: 202, error: 'GenBot trả 202 với trạng thái không rõ.' };
  }
  const said = str(body.error);
  const hint = HINTS[res.status] ?? `GenBot trả mã ${res.status}`;
  return { ok: false, status: res.status, error: redact(`GenBot ${res.status}: ${hint}.${said ? ` GenBot nói: "${said.slice(0, 200)}"` : ''}`) };
}
