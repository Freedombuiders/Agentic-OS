// TikTok: yt-dlp đọc danh sách video của kênh (lượt xem, thích, bình luận, chia sẻ). Cần yt-dlp (Unlicense) trên máy.
import { ScraperError } from './types.js';
import type { ScrapeFn, ScrapedPost, ScraperStatus } from './types.js';
import { defaultYtdlpDeps, findYtdlp, NO_YTDLP, rawToPost, ytdlpList, type YtdlpDeps } from './ytdlp.js';

export function tiktokStatus(): ScraperStatus {
  return findYtdlp() ? { platform: 'tiktok', ready: true, reason: null } : { platform: 'tiktok', ready: false, reason: NO_YTDLP };
}

/** Tên kênh @user từ link tiktok.com/@user. */
export function tiktokHandle(url: string): string | null {
  try {
    const a = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).pathname.split('/').filter(Boolean)[0];
    return a && /^@[\w.-]{1,60}$/.test(decodeURIComponent(a)) ? decodeURIComponent(a) : null;
  } catch {
    return null;
  }
}

export async function scrapeTiktokWith(d: YtdlpDeps, opts: Parameters<ScrapeFn>[0]): Promise<ScrapedPost[]> {
  const handle = tiktokHandle(opts.url);
  if (!handle) throw new ScraperError('Link TikTok không hợp lệ: cần dạng tiktok.com/@tên.', 'BAD_URL');
  const limit = Math.max(1, opts.resultsLimit ?? 15);
  const pageUrl = `https://www.tiktok.com/${handle}`;
  let posts = (await ytdlpList(d, pageUrl, limit, 'tiktok')).map((v) => rawToPost(v, { platform: 'tiktok', pageName: handle, pageUrl, inputUrl: opts.url, author: handle }));
  if (opts.newerThan != null) posts = posts.filter((p) => p.timestamp === null || p.timestamp >= opts.newerThan!);
  if (opts.olderThan != null) posts = posts.filter((p) => p.timestamp === null || p.timestamp <= opts.olderThan!);
  return posts.slice(0, limit);
}

export const scrapeTiktok = (opts: Parameters<ScrapeFn>[0], d: YtdlpDeps = defaultYtdlpDeps()) => scrapeTiktokWith(d, opts);
