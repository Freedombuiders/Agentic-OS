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
