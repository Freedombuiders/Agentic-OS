// Đọc/ghi bảng settings cho MCP "aios" (khoá, tự đăng ký) và thư mục Kho kiến thức của Học từ bài đăng.
import crypto from 'node:crypto';
import type { ServerContext } from '../context.js';
import { settingsOf } from '../pg/settings.js';

export const K_TOKEN = 'mcp.token';
export const K_AUTO = 'mcp.autoRegister';
export const K_REG_HASH = 'mcp.registeredTokenHash';

export function getSetting(ctx: ServerContext, key: string): string {
  return settingsOf(ctx.db).get(key) ?? '';
}

export function setSetting(ctx: ServerContext, key: string, value: string | null): void {
  if (value === null) void settingsOf(ctx.db).set(key, null);
  else void settingsOf(ctx.db).set(key, value);
}

/** Khoá Bearer của /api/mcp; sinh lần đầu cần. Không bao giờ ghi ra log. */
export function mcpToken(ctx: ServerContext): string {
  const cur = getSetting(ctx, K_TOKEN);
  if (cur) return cur;
  const t = crypto.randomBytes(32).toString('hex');
  setSetting(ctx, K_TOKEN, t);
  return t;
}

export const tokenHash = (t: string) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);

export const autoRegister = (ctx: ServerContext) => getSetting(ctx, K_AUTO) !== '0';

/** Thư mục Kho kiến thức mà Học từ bài đăng dùng ('' = chưa chọn). */
export const learnFolder = (ctx: ServerContext) => getSetting(ctx, 'learn.folder').trim();

export function mcpUrl(): string {
  const port = Number(process.env.AIOS_PORT) || 4480;
  return `http://127.0.0.1:${port}/api/mcp`;
}
