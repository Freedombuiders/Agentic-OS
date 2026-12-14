// Cổng cho tiến trình agent có sẵn (apps/care-agent): lấy danh sách agent "có sẵn" kèm khoá để một tiến trình chạy được
// nhiều agent (mỗi fanpage một agent) mà không phải dán khoá vào .env.
// Xác thực bằng mã bí mật runner: AIOS tạo một lần ở data/.care-runner-secret (thư mục data đã gitignore, quyền 600);
// tiến trình agent đọc cùng tệp đó. Chỉ nhận gọi từ máy này.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import { runnerAgents, runnerUrl } from './agents.js';

export const RUNNER_SECRET_FILE = '.care-runner-secret';

/** Đọc (hoặc tạo) mã bí mật runner trong thư mục data. */
export function runnerSecret(dataDir: string): string {
  const file = path.join(dataDir, RUNNER_SECRET_FILE);
  try {
    const s = fs.readFileSync(file, 'utf8').trim();
    if (s.length >= 32) return s;
  } catch { /* chưa có */ }
  const s = crypto.randomBytes(32).toString('base64url');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, `${s}\n`, { mode: 0o600 });
  return s;
}

const sameSecret = (a: string, b: string) => {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function agentRunnerRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.get('/agents', async (c) => {
    const got = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    if (!got || !sameSecret(got, runnerSecret(ctx.dataDir))) return c.json({ error: 'Sai mã bí mật runner.' }, 401);
    return c.json({ agents: await runnerAgents(ctx) });
  });
  return r;
}

/** Tiến trình agent có sẵn có đang chạy không (để giao diện báo). */
export async function runnerStatus(env: NodeJS.ProcessEnv = process.env): Promise<{ url: string; up: boolean; models: string[] }> {
  const url = runnerUrl(env);
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1500) });
    const j = (await res.json()) as { models?: string[] };
    return { url, up: res.ok, models: j.models ?? [] };
  } catch {
    return { url, up: false, models: [] };
  }
}
