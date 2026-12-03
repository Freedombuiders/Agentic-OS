// Dò một link MCP: mở / cần đăng nhập OAuth / cần key / không rõ. Không bao giờ ném lỗi.
import { bearerValue, nameFromUrl, type ProbeResult } from '@aios/shared';
import type { ProbeFn } from './net-types.js';
import { discoverOAuth } from './oauth.js';

const TIMEOUT = 15_000;

export const probeMcp: ProbeFn = async (url, key, deps) => {
  const u = (url ?? '').trim();
  const f = deps?.fetch ?? fetch;
  const fallback = nameFromUrl(u);
  const res = (kind: ProbeResult['kind'], ok: boolean, status: number, error: string, name = fallback): ProbeResult => ({ ok, kind, name, status, error });
  if (!/^https?:\/\//i.test(u)) return res('unknown', false, 0, 'Link MCP phải bắt đầu bằng http:// hoặc https://');
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
    const auth = bearerValue(key);
    if (auth) headers.Authorization = auth;
    const r = await f(u, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aios', version: '0.2.0' } },
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const status = r.status;
    if (r.ok) {
      let name = fallback;
      try {
        const text = await r.text();
        let json: any = null;
        if ((r.headers.get('content-type') ?? '').includes('text/event-stream')) {
          const line = text.split('\n').find((l) => l.startsWith('data:'));
          json = line ? JSON.parse(line.slice(5)) : null;
        } else json = JSON.parse(text);
        const si = json?.result?.serverInfo;
        name = si?.title || si?.name || fallback;
      } catch {
        /* giữ tên từ tên miền */
      }
      return res('open', true, status, '', name);
    }
    r.body?.cancel().catch(() => {});
    if (status === 401 || status === 403) {
      try {
        await discoverOAuth(u, deps);
        return res('oauth', true, status, '');
      } catch {
        return res('key', true, status, 'Máy chủ yêu cầu API key.');
      }
    }
    if (status === 404) return res('unknown', false, status, 'Không tìm thấy máy chủ MCP ở link này (404).');
    if (status === 405) return res('unknown', false, status, 'Link này không nhận yêu cầu MCP kiểu HTTP (405), có thể là kiểu SSE cũ.');
    return res('unknown', false, status, `Máy chủ trả lỗi ${status}, chưa đoán được cách kết nối.`);
  } catch (e) {
    const n = (e as Error)?.name;
    if (n === 'TimeoutError' || n === 'AbortError') return res('unknown', false, 0, 'Hết thời gian chờ máy chủ (15s).');
    return res('unknown', false, 0, 'Không kết nối được tới link này.');
  }
};
