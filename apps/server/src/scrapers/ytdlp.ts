// Phần dùng chung cho nguồn YouTube/TikTok/Instagram/Facebook qua yt-dlp (gọi như lệnh, giấy phép Unlicense).
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ScraperError } from './types.js';
import type { ScrapedPost } from './types.js';

/** Một video thô từ RSS/yt-dlp, trước khi đổi sang ScrapedPost. */
export interface VideoIn {
  nativeId: string;
  url: string;
  title: string;
  thumbnail: string | null;
  postedAt: number | null; // ms
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares?: number | null;
  description?: string | null;
  durationS?: number | null;
  /** Bài là video (true) hay chữ/ảnh (false); undefined = nguồn không nói. */
  isVideo?: boolean;
  /** Số người theo dõi của kênh (nếu nguồn có kèm). */
  channelFollowers?: number | null;
  /** Tên hiển thị của kênh/trang (nếu nguồn có kèm). */
  channelName?: string | null;
}

export const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Giờ đăng ẩn trong mã video TikTok: 32 bit cao của số 64 bit là giây Unix. */
export function tiktokIdTime(id: string): number | null {
  if (!/^\d{15,20}$/.test(id)) return null;
  const sec = Number(BigInt(id) >> 32n);
  return sec > 1_451_606_400 && sec * 1000 <= Date.now() + 86_400_000 ? sec * 1000 : null;
}

function uploadDateMs(v: unknown): number | null {
  const m = typeof v === 'string' ? /^(\d{4})(\d{2})(\d{2})$/.exec(v) : null;
  return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) : null;
}


export function parseYtdlpListing(json: unknown, limit: number, platform: 'youtube' | 'tiktok'): VideoIn[] {
  const entries = (json && typeof json === 'object' ? (json as { entries?: unknown }).entries : null);
  const out: VideoIn[] = [];
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!e || typeof e !== 'object') continue;
    const v = e as Record<string, unknown>;
    const id = s(v.id);
    const url = s(v.webpage_url) ?? s(v.url);
    if (!id || !url || !/^https:\/\//.test(url)) continue;
    const ts = n(v.timestamp);
    const thumbs = Array.isArray(v.thumbnails) ? (v.thumbnails as Record<string, unknown>[]) : [];
    const thumb = s(v.thumbnail) ?? s(thumbs[thumbs.length - 1]?.url);
    out.push({
      nativeId: id,
      url,
      title: s(v.title) ?? s(v.description) ?? '(không tiêu đề)',
      thumbnail: thumb && /^https:\/\//.test(thumb) ? thumb : null,
      postedAt: ts ? ts * 1000 : uploadDateMs(v.upload_date) ?? (platform === 'tiktok' ? tiktokIdTime(id) : null),
      views: n(v.view_count),
      likes: n(v.like_count),
      comments: n(v.comment_count),
      shares: n(v.repost_count) ?? n(v.share_count),
      description: s(v.description),
      durationS: n(v.duration) === null ? null : Math.round(n(v.duration)!),
      channelFollowers: n(v.channel_follower_count) ?? n((json as Record<string, unknown>).channel_follower_count),
    });
  }
  return out.sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0)).slice(0, limit);
}


export function parseYtdlpSingle(json: unknown): (VideoIn & { channelName: string | null; channelId: string | null; uploader: string | null }) | null {
  if (!json || typeof json !== 'object') return null;
  const v = json as Record<string, unknown>;
  const id = s(v.id);
  const url = s(v.webpage_url) ?? s(v.original_url);
  if (!id || !url || !/^https:\/\//.test(url)) return null;
  const ts = n(v.timestamp);
  const thumb = s(v.thumbnail);
  return {
    nativeId: id, url,
    title: s(v.title) ?? s(v.description) ?? '(không tiêu đề)',
    thumbnail: thumb && /^https:\/\//.test(thumb) ? thumb : null,
    postedAt: ts ? ts * 1000 : uploadDateMs(v.upload_date) ?? tiktokIdTime(id),
    views: n(v.view_count), likes: n(v.like_count), comments: n(v.comment_count),
    shares: n(v.repost_count) ?? n(v.share_count),
    description: s(v.description),
    durationS: n(v.duration) === null ? null : Math.round(n(v.duration)!),
    channelFollowers: n(v.channel_follower_count),
    channelName: s(v.channel) ?? s(v.uploader),
    channelId: s(v.channel_id),
    uploader: s(v.uploader_id) ?? s(v.uploader),
  };
}

export type Exec = (bin: string, args: string[], timeoutMs: number) => Promise<string>;

export const defaultExec: Exec = (bin, args, timeoutMs) =>
  new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (!err) return resolve(stdout);
      const lines = String(stderr || err.message).split('\n').map((l) => l.trim()).filter(Boolean);
      reject(new Error((lines.find((l) => l.startsWith('ERROR')) ?? lines[0] ?? 'yt-dlp lỗi').slice(0, 300)));
    });
  });

/** Đường dẫn yt-dlp, null nếu chưa cài (hỏi mỗi lần gọi nên cài xong không cần khởi động lại). */
export function findYtdlp(): string | null {
  const dirs = [...(process.env.PATH ?? '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin'];
  for (const d of dirs) {
    // [BW] Windows: pip/winget cài yt-dlp.exe
    for (const name of process.platform === 'win32' ? ['yt-dlp.exe', 'yt-dlp'] : ['yt-dlp']) {
      const f = path.join(d, name);
      try {
        fs.accessSync(f, fs.constants.X_OK);
        return f;
      } catch { /* thử tên/thư mục kế */ }
    }
  }
  return null;
}

/** Phụ thuộc ngoài (tiêm vào khi test): mạng, đường dẫn yt-dlp, chạy lệnh. */
export interface YtdlpDeps {
  fetch: typeof fetch;
  ytdlp: () => string | null;
  exec: Exec;
}
export const defaultYtdlpDeps = (): YtdlpDeps => ({ fetch, ytdlp: findYtdlp, exec: defaultExec });

export const NO_YTDLP = 'Chưa cài yt-dlp trên máy (brew install yt-dlp). Kênh này chờ, không chuyển sang nguồn trả phí.';

/**
 * Danh sách video của một trang. Mặc định đọc phẳng (nhanh, thường thiếu ngày đăng).
 * `extra`: thêm đối số yt-dlp (vd ngày gần đúng của tab /videos). `full`: mở từng video (chậm, có ngày đăng thật và thời lượng).
 */
export async function ytdlpList(d: YtdlpDeps, url: string, limit: number, platform: 'youtube' | 'tiktok', o: { extra?: string[]; full?: boolean; timeoutMs?: number } = {}): Promise<VideoIn[]> {
  const bin = d.ytdlp();
  if (!bin) throw new ScraperError(NO_YTDLP, 'NOT_INSTALLED');
  let out: string;
  try {
    // --ignore-config --no-cookies: chỉ đọc trang công khai, không dùng cookie hay tài khoản của máy
    const mode = o.full ? ['--skip-download'] : ['--flat-playlist'];
    out = await d.exec(bin, ['--ignore-config', '--no-cookies', ...mode, ...(o.extra ?? []), '-J', '--no-warnings', '--playlist-end', String(Math.max(1, limit)), '--', url], o.timeoutMs ?? 120_000);
  } catch (e) {
    throw new ScraperError(`yt-dlp không đọc được kênh: ${(e as Error).message}`, 'FAILED');
  }
  try {
    return parseYtdlpListing(JSON.parse(out), limit, platform);
  } catch {
    throw new Error('yt-dlp trả dữ liệu không đọc được.');
  }
}

export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

export async function fetchPage(d: YtdlpDeps, url: string): Promise<string> {
  const res = await d.fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': UA, 'Accept-Language': 'en-US' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Video thô → bài đăng theo hợp đồng chung. */
export function rawToPost(v: VideoIn, o: { platform: 'youtube' | 'tiktok' | 'facebook' | 'instagram'; pageName: string | null; pageUrl: string; inputUrl: string; channelId?: string | null; author?: string | null }): ScrapedPost {
  return {
    platform: o.platform,
    postId: v.nativeId,
    url: v.url,
    title: v.title,
    pageName: o.pageName,
    pageUrl: o.pageUrl,
    text: v.description ?? null,
    time: v.postedAt === null ? null : new Date(v.postedAt).toISOString(),
    timestamp: v.postedAt,
    likes: v.likes,
    comments: v.comments,
    shares: v.shares ?? null,
    viewsCount: v.views,
    reactions: null,
    isVideo: true,
    durationS: v.durationS ?? null,
    media: [{ type: 'video', url: null, thumbnail: v.thumbnail }],
    pageFollowers: v.channelFollowers ?? null,
    inputUrl: o.inputUrl,
    channelId: o.channelId ?? null,
    author: o.author ?? null,
  };
}
