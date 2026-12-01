// Tạo ảnh bìa sản phẩm bằng Codex CLI (gói ChatGPT, tool image_gen). Mỗi lượt là một tiến trình `codex exec` ngắn,
// chạy trong CODEX_HOME riêng (chỉ có auth.json) nên MCP/skills/config của chủ máy không lọt vào.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import type { ProductCoverJob } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { parseFrontmatter, productPath, readProduct } from './brain.js';

export const COVER_TIMEOUT_MS = 6 * 60_000;
export const MAX_COVER_JOBS = 2;
export const LOGIN_HINT = 'Chưa đăng nhập Codex. Chạy `codex login` trên máy này rồi thử lại.';

const STYLE =
  'Soft 3D clay-style illustration, warm cream background (#F7F4EE), terracotta orange accent (#D9663A), muted sage green and soft beige, gentle soft shadows, clean modern premium style, main subject centered with generous empty space around it so it can be cropped to 16:9 or 3:2. Absolutely no text, letters, numbers, logos or watermarks anywhere. After generating, reply only with DONE.';

const TYPE_EN: Record<string, string> = {
  'phan-mem': 'software',
  'khoa-hoc': 'online course',
  coaching: 'coaching program',
  'dich-vu': 'service',
};

/** Trả đường dẫn PNG vừa sinh. Ném Error với message đã phân loại khi hỏng. */
export type CoverRunner = (ctx: ServerContext, prompt: string) => Promise<{ file: string; cleanup: () => void }>;

let runner: CoverRunner = runCodexCover;
/** Dùng cho test: thay runner (null = trả về runner thật). */
export function setCoverRunner(fn: CoverRunner | null): void {
  runner = fn ?? runCodexCover;
}

const cut = (s: string | null | undefined, n: number) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function buildCoverPrompt(p: { ten: string; loai: string; moTaNgan: string | null; doiTuong: string | null }, ghiChu?: string): string {
  const ten = cut(p.ten.replace(/^VÍ DỤ\s*·\s*/i, ''), 150);
  const parts = [
    `Use your image generation tool to create ONE landscape image 1536x1024. Product cover image for a ${TYPE_EN[p.loai] ?? 'product'} named "${ten.replace(/"/g, "'")}".`,
  ];
  if (p.moTaNgan) parts.push(`What it is: ${cut(p.moTaNgan, 400)}.`);
  if (p.doiTuong) parts.push(`For: ${cut(p.doiTuong, 300)}.`);
  if (ghiChu?.trim()) parts.push(`${cut(ghiChu, 500)}.`);
  parts.push('Show a simple symbolic scene that represents the product (objects, not real people\'s faces).', STYLE);
  return parts.join(' ');
}

// ---- Công việc nền trong bộ nhớ ----
const jobs = new Map<string, ProductCoverJob>();
const IDLE: ProductCoverJob = { status: 'idle', startedAt: null, finishedAt: null, error: null };

/** Dùng cho test: xoá toàn bộ trạng thái job. */
export function resetCoverJobs(): void {
  jobs.clear();
}

export function getCoverJob(slug: string): ProductCoverJob {
  return jobs.get(slug) ?? IDLE;
}

export function runningCount(): number {
  let n = 0;
  for (const j of jobs.values()) if (j.status === 'running') n++;
  return n;
}

/** Bắt đầu job nền. Đang chạy cùng slug → trả job đó; quá giới hạn → null. */
export function startCoverJob(ctx: ServerContext, slug: string, ghiChu?: string): { job: ProductCoverJob; started: boolean } | null {
  const cur = jobs.get(slug);
  if (cur?.status === 'running') return { job: cur, started: false };
  if (runningCount() >= MAX_COVER_JOBS) return null;
  const product = readProduct(ctx, slug);
  if (!product) return null;
  const prompt = buildCoverPrompt(product, ghiChu);
  const job: ProductCoverJob = { status: 'running', startedAt: new Date().toISOString(), finishedAt: null, error: null };
  jobs.set(slug, job);
  void (async () => {
    let cleanup: (() => void) | null = null;
    try {
      const out = await runner(ctx, prompt);
      cleanup = out.cleanup;
      installCover(ctx, slug, out.file);
      jobs.set(slug, { ...job, status: 'done', finishedAt: new Date().toISOString() });
      ctx.log(`[products] cover ${slug}: xong`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không tạo được ảnh.';
      jobs.set(slug, { ...job, status: 'error', finishedAt: new Date().toISOString(), error: msg });
      ctx.log(`[products] cover ${slug}: lỗi ${msg.slice(0, 120)}`);
    } finally {
      try {
        cleanup?.();
      } catch {
        /* bỏ qua */
      }
    }
  })();
  return { job, started: true };
}

/** Ghi PNG vào thư mục sản phẩm (tmp + rename) và đưa frontmatter `anh` về anh-bia.png nếu đang trỏ file khác. */
function installCover(ctx: ServerContext, slug: string, src: string): void {
  const dir = productPath(ctx, slug);
  const dest = path.join(dir, 'anh-bia.png');
  const tmp = `${dest}.${process.pid}.tmp`;
  fs.copyFileSync(src, tmp);
  fs.renameSync(tmp, dest);
  const indexPath = path.join(dir, 'index.md');
  try {
    const raw = fs.readFileSync(indexPath, 'utf8');
    const { data } = parseFrontmatter(raw);
    if (data.anh != null && data.anh !== 'anh-bia.png') {
      const m = /^(﻿?---[ \t]*\r?\n)([\s\S]*?)((?:\r?\n)?^---[ \t]*(?:\r?\n|$))/m.exec(raw);
      if (m && m.index === 0) {
        const doc = YAML.parseDocument(m[2] ?? '');
        doc.set('anh', 'anh-bia.png');
        const out = `${m[1]}${doc.toString().trimEnd()}\n---\n${raw.slice(m[0].length)}`;
        const t = `${indexPath}.${process.pid}.tmp`;
        fs.writeFileSync(t, out, 'utf8');
        fs.renameSync(t, indexPath);
      }
    }
  } catch {
    /* index.md hỏng: ảnh vẫn đã ghi */
  }
}

// ---- Runner thật ----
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
  if (/timed? ?out|abort/i.test(m)) return 'Codex quá thời gian (6 phút), thử lại sau.';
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

export async function runCodexCover(ctx: ServerContext, prompt: string): Promise<{ file: string; cleanup: () => void }> {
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
  const model = process.env.AIOS_CODEX_IMAGE_MODEL?.trim() || 'gpt-6.1-terra';
  const args = [
    'exec', '--skip-git-repo-check', '-s', 'read-only', '-m', model,
    '-c', 'features.image_generation=true',
    '-c', 'features.shell_tool=false',
    '-c', 'features.apps=false',
    '-c', 'web_search=disabled',
    '-c', 'mcp_servers={}',
    '-c', 'model_reasoning_effort=low',
    '--json', prompt,
  ];

  let threadId: string | null = null;
  let fatal: string | null = null;
  let completed = false;
  let timedOut = false;

  await new Promise<void>((resolve) => {
    const child = spawn(bin, args, { cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, COVER_TIMEOUT_MS);
    let buf = '';
    const onLine = (line: string): void => {
      if (!line.trim()) return;
      try {
        const ev = JSON.parse(line) as { type?: string; thread_id?: string; message?: string; error?: { message?: string } };
        if (ev.type === 'thread.started' && typeof ev.thread_id === 'string') threadId = ev.thread_id;
        else if (ev.type === 'turn.failed') fatal = ev.error?.message ?? 'turn failed';
        else if (ev.type === 'error') fatal = ev.message ?? 'error';
        else if (ev.type === 'turn.completed') completed = true;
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
      fatal = e.message;
      resolve();
    });
    child.on('close', () => {
      clearTimeout(timer);
      onLine(buf);
      resolve();
    });
  });

  const tid: string | null = threadId;
  const png = tid ? newestPng(path.join(home, 'generated_images', tid)) : null;
  const cleanup = (): void => cleanupThread(home, tid);
  if (!png) {
    cleanup();
    if (timedOut) throw new Error('Codex quá thời gian (6 phút), thử lại sau.');
    if (fatal) throw new Error(classifyCodexError(fatal));
    throw new Error(completed ? 'Codex không tạo ra ảnh, thử lại hoặc sửa mô tả.' : 'Codex kết thúc sớm, thử lại sau.');
  }
  return { file: png, cleanup };
}
