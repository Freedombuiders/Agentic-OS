// Tạo ảnh bằng Codex CLI (gói ChatGPT, tool image_gen). Mỗi lượt là một tiến trình `codex exec` ngắn,
// chạy trong CODEX_HOME riêng (chỉ có auth.json) nên MCP/skills/config của chủ máy không lọt vào.
// Ảnh tham chiếu (ảnh mẫu, khuôn mặt) gửi kèm bằng `-i`, model không cần quyền đọc file.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ServerContext } from '../context.js';

export const CODEX_IMAGE_TIMEOUT_MS = 6 * 60_000;
export const LOGIN_HINT = 'Chưa đăng nhập Codex. Chạy `codex login` trên máy này rồi thử lại.';

export interface CodexImageOptions {
  /** Ảnh tham chiếu (đường dẫn tuyệt đối png/jpg/webp), gửi kèm prompt. */
  images?: string[];
  timeoutMs?: number;
}

function operatorHome(): string {
  return process.env.CODEX_HOME?.trim() || path.join(os.homedir(), '.codex');
}

function prepareHome(ctx: ServerContext): { home: string; work: string; hasAuth: boolean } {
  const home = path.join(ctx.dataDir, 'codex-home');
  const work = path.join(home, 'work');
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  fs.mkdirSync(work, { recursive: true });
  const src = path.join(operatorHome(), 'auth.json');
  const dest = path.join(home, 'auth.json');
  try {
    if (fs.existsSync(src) && (!fs.existsSync(dest) || fs.statSync(src).mtimeMs > fs.statSync(dest).mtimeMs)) {
      fs.copyFileSync(src, dest);
      fs.chmodSync(dest, 0o600);
    }
  } catch {
    /* không chép được: có thể vẫn dùng OPENAI_API_KEY */
  }
  return { home, work, hasAuth: fs.existsSync(dest) };
}

/** Xoá ảnh sinh ra và file phiên của một thread. Không ném lỗi. */
export function cleanupThread(home: string, threadId: string | null): void {
  if (!threadId || !/^[A-Za-z0-9-]+$/.test(threadId)) return;
  try {
    fs.rmSync(path.join(home, 'generated_images', threadId), { recursive: true, force: true });
  } catch {
    /* bỏ qua */
  }
  const walk = (dir: string, depth: number): void => {
    if (depth > 4) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (e.name.includes(threadId) && e.name.endsWith('.jsonl')) {
        try {
          fs.rmSync(full, { force: true });
        } catch {
          /* bỏ qua */
        }
      }
    }
  };
  walk(path.join(home, 'sessions'), 0);
}

/** Phân loại lỗi Codex thành câu tiếng Việt ngắn. Không chứa nội dung prompt. */
export function classifyCodexError(message: string): string {
  const m = message.replace(/\s+/g, ' ').slice(0, 300);
  if (/ENOENT/.test(m) && /codex|spawn/i.test(m)) return 'Không tìm thấy lệnh codex trên máy.';
  if (/not supported when using Codex with a ChatGPT account|model.*(not (supported|found|available)|does not exist)/i.test(m))
    return 'Model Codex không dùng được với gói này, đặt AIOS_CODEX_IMAGE_MODEL khác.';
  if (/unauthori[sz]ed|401|not logged in|login|auth/i.test(m)) return LOGIN_HINT;
  if (/usage limit|rate limit|429|too many requests|quota/i.test(m)) return 'Codex đang hết lượt, thử lại sau.';
  if (/safety|policy|moderation|refus/i.test(m)) return 'Codex từ chối tạo ảnh này, sửa mô tả rồi thử lại.';
  if (/timed? ?out|abort/i.test(m)) return 'Codex quá thời gian, thử lại sau.';
  return `Codex lỗi: ${m.slice(0, 120)}`;
}

function newestPng(dir: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.png$/i.test(f))
    .map((f) => path.join(dir, f))
    .filter((f) => fs.statSync(f).isFile())
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return files[0] ?? null;
}

interface CodexRun { home: string; threadId: string | null; fatal: string | null; completed: boolean; timedOut: boolean; lastMessage: string }

/** Chạy một lượt `codex exec --json` trong CODEX_HOME riêng. imageGen bật tool image_gen. */
async function execCodex(ctx: ServerContext, prompt: string, opts: CodexImageOptions & { imageGen: boolean }): Promise<CodexRun> {
  const timeoutMs = opts.timeoutMs ?? CODEX_IMAGE_TIMEOUT_MS;
  const { home, work, hasAuth } = prepareHome(ctx);
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!hasAuth && !apiKey) throw new Error(LOGIN_HINT);

  const env: Record<string, string> = { CODEX_HOME: home };
  for (const k of ['PATH', 'HOME', 'USER', 'LANG', 'TMPDIR']) {
    const v = process.env[k];
    if (typeof v === 'string') env[k] = v;
  }
  if (apiKey) env.OPENAI_API_KEY = apiKey;

  const bin = process.env.AIOS_CODEX_BIN?.trim() || 'codex';
  const model = process.env.AIOS_CODEX_IMAGE_MODEL?.trim() || 'gpt-6.1-sol';
  const args = [
    'exec', '--skip-git-repo-check', '-s', 'read-only', '-m', model,
    '-c', `features.image_generation=${opts.imageGen ? 'true' : 'false'}`,
    '-c', 'features.shell_tool=false',
    '-c', 'features.apps=false',
    '-c', 'web_search=disabled',
    '-c', 'mcp_servers={}',
    '-c', 'model_reasoning_effort=low',
    ...(opts.images ?? []).flatMap((f) => ['-i', f]),
    '--json', '--', prompt,
  ];

  const run: CodexRun = { home, threadId: null, fatal: null, completed: false, timedOut: false, lastMessage: '' };
  await new Promise<void>((resolve) => {
    const child = spawn(bin, args, { cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => {
      run.timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    let buf = '';
    const onLine = (line: string): void => {
      if (!line.trim()) return;
      try {
        const ev = JSON.parse(line) as {
          type?: string; thread_id?: string; message?: string; error?: { message?: string }; item?: { type?: string; text?: string };
        };
        if (ev.type === 'thread.started' && typeof ev.thread_id === 'string') run.threadId = ev.thread_id;
        else if (ev.type === 'turn.failed') run.fatal = ev.error?.message ?? 'turn failed';
        else if (ev.type === 'error') run.fatal = ev.message ?? 'error';
        else if (ev.type === 'turn.completed') run.completed = true;
        else if (ev.type === 'item.completed' && ev.item?.type === 'agent_message' && typeof ev.item.text === 'string') run.lastMessage = ev.item.text;
      } catch {
        /* dòng không phải JSON */
      }
    };
    child.stdout.on('data', (d: Buffer) => {
      buf += d.toString('utf8');
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        onLine(buf.slice(0, i));
        buf = buf.slice(i + 1);
      }
    });
    child.stderr.on('data', () => {});
    child.on('error', (e) => {
      clearTimeout(timer);
      run.fatal = e.message;
      resolve();
    });
    child.on('close', () => {
      clearTimeout(timer);
      onLine(buf);
      resolve();
    });
  });
  return run;
}

export async function runCodexImage(ctx: ServerContext, prompt: string, opts: CodexImageOptions = {}): Promise<{ file: string; cleanup: () => void }> {
  const mins = Math.round((opts.timeoutMs ?? CODEX_IMAGE_TIMEOUT_MS) / 60_000);
  const r = await execCodex(ctx, prompt, { ...opts, imageGen: true });
  const png = r.threadId ? newestPng(path.join(r.home, 'generated_images', r.threadId)) : null;
  const cleanup = (): void => cleanupThread(r.home, r.threadId);
  if (!png) {
    cleanup();
    if (r.timedOut) throw new Error(`Codex quá thời gian (${mins} phút), thử lại sau.`);
    if (r.fatal) throw new Error(classifyCodexError(r.fatal));
    throw new Error(r.completed ? 'Codex không tạo ra ảnh, thử lại hoặc sửa mô tả.' : 'Codex kết thúc sớm, thử lại sau.');
  }
  return { file: png, cleanup };
}

/** Một lượt Codex chỉ trả chữ (vd ChatGPT đọc ảnh rồi chấm điểm). Trả câu trả lời cuối cùng. */
export async function runCodexText(ctx: ServerContext, prompt: string, opts: CodexImageOptions = {}): Promise<string> {
  const r = await execCodex(ctx, prompt, { timeoutMs: 3 * 60_000, ...opts, imageGen: false });
  cleanupThread(r.home, r.threadId);
  if (r.lastMessage.trim()) return r.lastMessage;
  if (r.timedOut) throw new Error('Codex quá thời gian, thử lại sau.');
  if (r.fatal) throw new Error(classifyCodexError(r.fatal));
  throw new Error('Codex không trả lời.');
}

/** Codex dùng được: có auth.json (codex login) hoặc OPENAI_API_KEY. Không chạy codex. */
export function codexReady(): boolean {
  if (process.env.OPENAI_API_KEY?.trim()) return true;
  try {
    return fs.existsSync(path.join(operatorHome(), 'auth.json'));
  } catch {
    return false;
  }
}
