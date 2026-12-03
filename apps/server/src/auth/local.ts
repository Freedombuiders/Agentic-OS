// Phân loại yêu cầu: "localDirect" = trình duyệt/curl chạy thẳng trên máy này, KHÔNG đi qua proxy hay tunnel.
// Không bao giờ tin chỉ vì IP là loopback: Cloudflare Tunnel cũng nối từ 127.0.0.1 nhưng mang Host công khai và header proxy.
import type { Context } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { AuthDeps } from './types.js';

const LOOPBACK_HOST = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(:\d{1,5})?$/i;
const LOOPBACK_ORIGIN_HOST = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

/** Header chỉ có khi yêu cầu đã đi qua proxy/CDN. */
const PROXY_HEADERS = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'cf-connecting-ip', 'cf-ray', 'true-client-ip', 'via'];

export function isLoopbackAddress(addr: string | undefined): boolean {
  if (!addr) return false;
  const a = addr.toLowerCase();
  return a === '::1' || /^127(\.\d{1,3}){3}$/.test(a) || /^::ffff:127(\.\d{1,3}){3}$/.test(a);
}

export function isLoopbackHostHeader(host: string | undefined): boolean {
  return !!host && LOOPBACK_HOST.test(host.trim());
}

/** Origin http loopback (kể cả cổng). */
export function isLoopbackHttpOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return u.protocol === 'http:' && LOOPBACK_ORIGIN_HOST.test(u.hostname);
  } catch {
    return false;
  }
}

export function hasProxyHeaders(headers: Headers): boolean {
  for (const h of PROXY_HEADERS) if (headers.has(h)) return true;
  for (const name of headers.keys()) if (name.startsWith('cf-') || name.startsWith('x-forwarded-')) return true;
  return false;
}

/** Địa chỉ TCP của bên gọi; không có socket (vd app.request trong test) thì undefined. */
export function peerAddressOf(c: Context, deps: AuthDeps): string | undefined {
  if (deps.peerAddress) return deps.peerAddress(c);
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined;
  }
}

export function isLocalDirect(c: Context, deps: AuthDeps): boolean {
  if (!isLoopbackAddress(peerAddressOf(c, deps))) return false;
  if (!isLoopbackHostHeader(c.req.header('host'))) return false;
  return !hasProxyHeaders(c.req.raw.headers);
}
