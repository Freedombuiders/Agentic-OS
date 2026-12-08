// Facebook: chạy py/fb_run.py (fb-graphql-scraper + Chrome ẩn) trong venv riêng, đọc JSON từ stdout.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../env.js';
import { ScraperError } from './types.js';
import type { ScrapedMedia, ScrapedPost, ScrapeFn, ScraperStatus } from './types.js';

const PYTHON = path.join(ROOT, process.platform === 'win32' ? 'data/scrapers/venv/Scripts/python.exe' : 'data/scrapers/venv/bin/python'); // [BW] Windows
const VENDOR = path.join(ROOT, 'vendor/fb-graphql-scraper');
const SCRIPT = path.join(import.meta.dirname, 'py/fb_run.py');
const DEFAULT_TIMEOUT_MS = 6 * 60_000;
const SETUP_HINT = 'Chạy `npm run scrapers:setup` để cài môi trường cào Facebook.';

export function facebookStatus(): ScraperStatus {
  if (!fs.existsSync(PYTHON)) return { platform: 'facebook', ready: false, reason: `Chưa cài môi trường Python. ${SETUP_HINT}` };
  if (!fs.existsSync(VENDOR)) return { platform: 'facebook', ready: false, reason: 'Thiếu thư mục vendor/fb-graphql-scraper.' };
  if (!fs.existsSync(SCRIPT)) return { platform: 'facebook', ready: false, reason: 'Thiếu file py/fb_run.py.' };
  return { platform: 'facebook', ready: true, reason: null };
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** Chuẩn hoá dòng thô từ Python thành ScrapedPost, bỏ dòng hỏng (thiếu mã bài hoặc link). */
export function normaliseFbItems(raw: unknown, pageUrl: string, inputUrl: string): ScrapedPost[] {
  if (!Array.isArray(raw)) return [];
  const out: ScrapedPost[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const postId = o.postId === null || o.postId === undefined ? '' : String(o.postId);
    const url = str(o.url);
    if (!postId || postId === 'undefined' || postId === 'None' || !url) continue;
    const ts = num(o.timestamp);
    const media: ScrapedMedia[] = Array.isArray(o.media)
      ? o.media
          .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
          .map((m) => ({ type: m.type === 'photo' ? 'photo' : 'video', url: str(m.url), thumbnail: str(m.thumbnail) }))
      : [];
    let reactions: Record<string, number> | null = null;
    if (o.reactions && typeof o.reactions === 'object') {
      const e = Object.entries(o.reactions as Record<string, unknown>).flatMap(([k, v]) => {
        const n = num(v);
        return n === null ? [] : [[k, n] as const];
      });
      reactions = e.length ? Object.fromEntries(e) : null;
    }
    out.push({
      platform: 'facebook',
      postId,
      url,
      pageName: str(o.pageName),
      pageUrl: str(o.pageUrl) ?? pageUrl,
      text: str(o.text),
      time: ts === null ? null : new Date(ts).toISOString(),
      timestamp: ts,
      likes: num(o.likes),
      comments: num(o.comments),
      shares: num(o.shares),
      viewsCount: num(o.viewsCount),
      reactions,
      isVideo: o.isVideo === true,
      durationS: num(o.durationS),
      media,
      pageFollowers: num(o.pageFollowers),
      inputUrl,
    });
  }
  return out;
}

/** Link phải là trang Facebook; trả lỗi tiếng Việt sớm, trước khi bật Chrome. */
export function checkFacebookUrl(url: string): void {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
  } catch {
    throw new ScraperError('Link không hợp lệ.', 'BAD_URL');
  }
  if (!/(^|\.)(facebook\.com|fb\.com)$/i.test(u.hostname)) throw new ScraperError('Link phải là trang facebook.com.', 'BAD_URL');
  if (u.pathname.replace(/\//g, '') === '') throw new ScraperError('Link thiếu tên trang Facebook.', 'BAD_URL');
}

// Chỉ một Chrome chạy một lúc.
let queue: Promise<unknown> = Promise.resolve();

interface PyResult {
  items?: unknown;
  warnings?: string[];
  error?: string;
  code?: string;
}

function runPython(input: object, timeoutMs: number): Promise<PyResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(PYTHON, [SCRIPT], {
      env: { ...process.env, PYTHONPATH: VENDOR, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }, // [BW] Windows
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const killTree = () => {
      try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killTree();
    }, timeoutMs);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr = (stderr + d).slice(-4000)));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new ScraperError(`Không chạy được Python (${e.message}). ${SETUP_HINT}`, 'NOT_INSTALLED'));
    });
    child.on('close', () => {
      clearTimeout(timer);
      killTree(); // dọn Chrome còn sót
      if (timedOut) return reject(new ScraperError(`Cào Facebook quá ${Math.round(timeoutMs / 1000)} giây, đã dừng.`, 'TIMEOUT'));
      try {
        resolve(JSON.parse(stdout) as PyResult);
      } catch {
        const hint = /No module named|ModuleNotFoundError/.test(stderr) ? ` ${SETUP_HINT}` : '';
        reject(new ScraperError(`Cào Facebook thất bại, không đọc được kết quả.${hint} ${stderr.split('\n').slice(-3).join(' ').trim()}`.trim(), hint ? 'NOT_INSTALLED' : 'FAILED'));
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

function mapPyError(error: string, code?: string): ScraperError {
  if (code === 'BAD_URL') return new ScraperError(`Link Facebook không dùng được: ${error}`, 'BAD_URL');
  if (/graphql payload|login|đăng nhập/i.test(error))
    return new ScraperError('Facebook chặn hoặc bắt đăng nhập, không lấy được bài. Thử lại sau hoặc dùng proxy.', 'BLOCKED');
  if (/chrome|webdriver|selenium/i.test(error) && /not found|cannot find|unable to obtain|session not created/i.test(error))
    return new ScraperError('Không mở được Chrome. Cần cài Google Chrome.', 'NOT_INSTALLED');
  return new ScraperError(`Cào Facebook thất bại: ${error}`, 'FAILED');
}

async function run(opts: Parameters<ScrapeFn>[0]): Promise<ScrapedPost[]> {
  const st = facebookStatus();
  if (!st.ready) throw new ScraperError(st.reason ?? SETUP_HINT, 'NOT_INSTALLED');
  checkFacebookUrl(opts.url);
  const res = await runPython(
    {
      url: opts.url,
      resultsLimit: opts.resultsLimit ?? 30,
      newerThan: opts.newerThan ?? null,
      olderThan: opts.olderThan ?? null,
      includeReels: opts.includeReels ?? true,
    },
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  if (res.error) throw mapPyError(res.error, res.code);
  const items = normaliseFbItems(res.items, opts.url, opts.url);
  if (!items.length && res.warnings?.length)
    throw new ScraperError(`Không lấy được bài nào từ Facebook. ${res.warnings.join(' ')}`, 'BLOCKED');
  return items;
}

export const scrapeFacebook: ScrapeFn = (opts) => {
  const p = queue.then(() => run(opts));
  queue = p.catch(() => undefined);
  return p;
};
