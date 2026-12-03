// Tạo ảnh bìa sản phẩm bằng Codex CLI (gói ChatGPT, tool image_gen), qua runner chung ở codex/image.ts.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import type { ProductCoverJob } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { parseFrontmatter, productPath, readProduct } from './brain.js';
import { runCodexImage } from '../codex/image.js';

export { classifyCodexError, cleanupThread, LOGIN_HINT } from '../codex/image.js';

export const COVER_TIMEOUT_MS = 6 * 60_000;
export const MAX_COVER_JOBS = 2;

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

export function runCodexCover(ctx: ServerContext, prompt: string): Promise<{ file: string; cleanup: () => void }> {
  return runCodexImage(ctx, prompt, { timeoutMs: COVER_TIMEOUT_MS });
}
