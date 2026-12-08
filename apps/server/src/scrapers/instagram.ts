// Instagram: py/ig_run.py dùng instaloader (thư viện pip, không đăng nhập). Không có lượt xem khi chưa đăng nhập.
import fs from 'node:fs';
import path from 'node:path';
import { runPyScript, SETUP_HINT, VENV_DIR, VENV_PYTHON } from './py-runner.js';
import { ScraperError } from './types.js';
import type { ScrapedMedia, ScrapedPost, ScrapeFn, ScraperStatus } from './types.js';

const SCRIPT = path.join(import.meta.dirname, 'py/ig_run.py');
const DEFAULT_TIMEOUT_MS = 4 * 60_000;

function hasInstaloader(): boolean {
  try {
    const lib = path.join(VENV_DIR, 'lib');
    if (fs.existsSync(path.join(VENV_DIR, 'Lib/site-packages/instaloader'))) return true; // [BW] venv Windows
    return fs.readdirSync(lib).some((d) => fs.existsSync(path.join(lib, d, 'site-packages/instaloader')));
  } catch {
    return false;
  }
}

export function instagramStatus(): ScraperStatus {
  if (!fs.existsSync(VENV_PYTHON)) return { platform: 'instagram', ready: false, reason: `Chưa cài môi trường Python. ${SETUP_HINT}` };
  if (!hasInstaloader()) return { platform: 'instagram', ready: false, reason: `Chưa cài thư viện instaloader. ${SETUP_HINT}` };
  if (!fs.existsSync(SCRIPT)) return { platform: 'instagram', ready: false, reason: 'Thiếu file py/ig_run.py.' };
  return { platform: 'instagram', ready: true, reason: null };
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** Chuẩn hoá dòng thô từ Python, bỏ dòng thiếu mã bài hoặc link. */
export function normaliseIgItems(raw: unknown, inputUrl: string): ScrapedPost[] {
  if (!Array.isArray(raw)) return [];
  const out: ScrapedPost[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const postId = o.postId === null || o.postId === undefined ? '' : String(o.postId);
    const url = str(o.url);
    if (!postId || !url) continue;
    const ts = num(o.timestamp);
    const media: ScrapedMedia[] = Array.isArray(o.media)
      ? o.media
          .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
          .map((m) => ({ type: m.type === 'video' ? 'video' : 'photo', url: str(m.url), thumbnail: str(m.thumbnail) }))
      : [];
    out.push({
      platform: 'instagram',
      postId,
      url,
      pageName: str(o.pageName),
      pageUrl: str(o.pageUrl) ?? inputUrl,
      text: str(o.text),
      time: ts === null ? null : new Date(ts).toISOString(),
      timestamp: ts,
      likes: num(o.likes),
      comments: num(o.comments),
      shares: null,
      viewsCount: num(o.viewsCount),
      reactions: null,
      isVideo: o.isVideo === true,
      durationS: num(o.durationS),
      media,
      pageFollowers: num(o.pageFollowers),
      inputUrl,
    });
  }
  return out;
}

export function checkInstagramUrl(url: string): void {
  const s = url.trim();
  if (/^@[A-Za-z0-9._]{1,30}$/.test(s)) return;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    throw new ScraperError('Link không hợp lệ.', 'BAD_URL');
  }
  if (!/(^|\.)(instagram\.com|instagr\.am)$/i.test(u.hostname)) throw new ScraperError('Link phải là trang instagram.com.', 'BAD_URL');
  const first = u.pathname.split('/').filter(Boolean)[0];
  if (!first || /^(p|reel|reels|tv|explore|accounts|stories|direct)$/i.test(first))
    throw new ScraperError('Chỉ nhận link trang cá nhân (instagram.com/<tên>), không nhận bài lẻ.', 'BAD_URL');
}

interface PyResult {
  items?: unknown;
  warnings?: string[];
  error?: string;
  code?: string;
}

function mapPyError(error: string, code?: string): ScraperError {
  if (code === 'BAD_URL') return new ScraperError(`Link Instagram không dùng được: ${error}`, 'BAD_URL');
  if (code === 'BLOCKED' || /401|429|please wait|too many|login/i.test(error))
    return new ScraperError('Instagram đang chặn hoặc giới hạn lượt truy cập khi chưa đăng nhập. Chờ vài phút rồi thử lại.', 'BLOCKED');
  return new ScraperError(`Cào Instagram thất bại: ${error}`, 'FAILED');
}

let queue: Promise<unknown> = Promise.resolve();

async function run(opts: Parameters<ScrapeFn>[0]): Promise<ScrapedPost[]> {
  const st = instagramStatus();
  if (!st.ready) throw new ScraperError(st.reason ?? SETUP_HINT, 'NOT_INSTALLED');
  checkInstagramUrl(opts.url);
  const res = await runPyScript<PyResult>(
    SCRIPT,
    { url: opts.url, resultsLimit: opts.resultsLimit ?? 30, newerThan: opts.newerThan ?? null, olderThan: opts.olderThan ?? null },
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    'Instagram',
  );
  if (res.error) throw mapPyError(res.error, res.code);
  return normaliseIgItems(res.items, opts.url);
}

// Instagram giới hạn tốc độ gắt: chạy lần lượt từng lượt cào.
export const scrapeInstagram: ScrapeFn = (opts) => {
  const p = queue.then(() => run(opts));
  queue = p.catch(() => undefined);
  return p;
};
