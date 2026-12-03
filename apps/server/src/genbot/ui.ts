// Tìm GenBot đang chạy trên máy và hỏi nó có cho nhúng không. AIOS không còn proxy hay sửa header của GenBot:
// GenBot tự quyết ai được nhúng nó (GB-EMBED, frame-ancestors theo danh sách origin của chủ).
/** GenBot desktop tries these UI ports in order when one is taken. */
export const GENBOT_UI_PORTS = [8799, 18799, 28799] as const;
const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

export function externalFrameUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  try {
    const u = new URL((env.AIOS_GENBOT_FRAME_URL ?? '').trim());
    if (u.protocol === 'https:' || (u.protocol === 'http:' && LOOPBACK.test(u.hostname))) return u.toString();
  } catch {
    /* unset or invalid */
  }
  return null;
}

/** GB-EMBED: 'on' khi GenBot cho nhúng, 'off' khi chủ tắt, 'unsupported' với bản GenBot chưa có tính năng này. */
export async function probeEmbed(ui: string): Promise<'on' | 'off' | 'unsupported'> {
  try {
    const res = await fetch(`${ui}/api/genbot/embed/probe`, { redirect: 'manual', signal: AbortSignal.timeout(1500) });
    if (!res.ok) return 'unsupported';
    const body = (await res.json()) as { product?: unknown; embed?: unknown };
    return body.embed === 'on' ? 'on' : body.embed === 'off' ? 'off' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

/** Finds the running GenBot desktop UI (answers /api/health). */
export async function detectGenbotUi(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  const configured = (env.AIOS_GENBOT_UI_URL ?? '').trim();
  let candidates: string[] = GENBOT_UI_PORTS.map((p) => `http://127.0.0.1:${p}`);
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === 'http:' && LOOPBACK.test(u.hostname)) candidates = [u.origin];
    } catch {
      /* ignore */
    }
  }
  for (const url of candidates) {
    try {
      const res = await fetch(`${url}/api/health`, { redirect: 'manual', signal: AbortSignal.timeout(1500) });
      if (res.ok) return url;
    } catch {
      /* next */
    }
  }
  return null;
}

/** Origin http loopback có cổng của trang đang mở AIOS (lấy từ Origin hoặc Referer), null nếu không phải máy này. */
export function pageOrigin(origin: string | undefined, referer: string | undefined): string | null {
  for (const raw of [origin, referer]) {
    if (!raw) continue;
    try {
      const u = new URL(raw);
      if (u.protocol === 'http:' && LOOPBACK.test(u.hostname) && u.port) return u.origin;
    } catch {
      /* thử cái tiếp */
    }
  }
  return null;
}

/**
 * Bảo đảm GenBot cho trang `origin` nhúng nó. GenBot so origin theo chữ: mở AIOS bằng localhost:5273 khác với 127.0.0.1:5273,
 * nên thiếu thì AIOS thêm vào danh sách nhúng của GenBot (chỉ origin loopback, GenBot chỉ nhận yêu cầu đổi từ máy này).
 * 'ok' khi đã có hoặc vừa thêm; 'fixed' khi danh sách bị khoá bằng lệnh khởi động; 'error' khi không đổi được.
 */
export async function ensureEmbedOrigin(ui: string, origin: string, f: typeof fetch = fetch): Promise<'ok' | 'fixed' | 'error'> {
  try {
    const res = await f(`${ui}/api/genbot/embed`, { redirect: 'manual', signal: AbortSignal.timeout(2000) });
    if (!res.ok) return 'error';
    const cur = (await res.json()) as { enabled?: unknown; origins?: unknown; fixed?: unknown; canChange?: unknown };
    const origins = Array.isArray(cur.origins) ? cur.origins.filter((o): o is string => typeof o === 'string') : [];
    if (origins.includes(origin)) return 'ok';
    if (cur.fixed === true) return 'fixed';
    if (cur.canChange === false) return 'error';
    const put = await f(`${ui}/api/genbot/embed`, {
      method: 'PUT',
      redirect: 'manual',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: cur.enabled !== false, origins: [...origins, origin] }),
      signal: AbortSignal.timeout(3000),
    });
    return put.ok ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

/**
 * Địa chỉ GenBot dùng cùng tên máy với trang AIOS (tài liệu nhúng của GenBot yêu cầu vậy): trang mở ở localhost thì
 * khung là localhost:<cổng GenBot>, để khung và trang cùng "site" và trình duyệt không tách cookie, bộ nhớ của GenBot.
 */
export function sameHostAs(ui: string, pageOrigin: string | null): string {
  if (!pageOrigin) return ui;
  try {
    const u = new URL(ui);
    const page = new URL(pageOrigin);
    if (!LOOPBACK.test(u.hostname) || !LOOPBACK.test(page.hostname)) return ui;
    u.hostname = page.hostname;
    return u.origin;
  } catch {
    return ui;
  }
}
