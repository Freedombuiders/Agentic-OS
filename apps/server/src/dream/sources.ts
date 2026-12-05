// Dream 100 đọc kênh qua module scrapers (một cửa vào cho mọi nền tảng). File này chỉ đổi bài đăng → video của Dream.
import { scrape as defaultScrape } from '../scrapers/index.js';
import { ScraperError, type ScrapeOptions, type ScrapedPost } from '../scrapers/types.js';
import { defaultYtdlpDeps, type VideoIn, type YtdlpDeps } from '../scrapers/ytdlp.js';
import { DREAM_FIRST_SCAN_DAYS } from '@aios/shared';

export type { VideoIn };

export class SourceUnavailableError extends Error {}

export interface SourceDeps extends YtdlpDeps {
  /** Cào bài đăng của mọi nền tảng; tiêm vào để test. */
  scrape: (platform: string, opts: ScrapeOptions) => Promise<ScrapedPost[]>;
}

export const defaultSourceDeps = (): SourceDeps => ({ ...defaultYtdlpDeps(), scrape: defaultScrape });

/** Nền tảng mà bài chữ/ảnh cũng là nội dung nên giữ cả bài không có video (chấm điểm bằng tương tác). */
export const KEEP_ALL_POSTS: readonly string[] = ['linkedin', 'instagram'];

/** Bài đăng đã cào → video của Dream 100. YouTube/TikTok/Facebook chỉ giữ video; LinkedIn/Instagram giữ mọi bài. */
export function scrapedToVideos(posts: readonly ScrapedPost[], keepAll = false): VideoIn[] {
  const out: VideoIn[] = [];
  for (const p of posts) {
    if (!keepAll && !p.isVideo && !KEEP_ALL_POSTS.includes(p.platform)) continue;
    const first = (p.text ?? '').split('\n').map((l) => l.trim()).find(Boolean);
    out.push({
      nativeId: p.postId,
      url: p.url,
      title: p.title?.trim() || (first ? first.slice(0, 120) : p.isVideo ? `Video của ${p.pageName ?? 'kênh'}` : `Bài của ${p.pageName ?? 'kênh'}`),
      thumbnail: p.media.find((m) => m.thumbnail)?.thumbnail ?? null,
      postedAt: p.timestamp,
      views: p.viewsCount,
      likes: p.likes,
      comments: p.comments,
      shares: p.shares,
      description: p.text,
      durationS: p.durationS,
      isVideo: p.isVideo,
      channelFollowers: p.pageFollowers,
      channelName: p.pageName,
    });
  }
  return out;
}

export interface ScanChannel { id: string; platform: string; handle: string; url: string }

const DAY = 86_400_000;

/**
 * Tham số cào theo nền tảng. Lần đầu (kênh mới) lấy hết video đăng trong DREAM_FIRST_SCAN_DAYS ngày (có trần số bài để
 * không quét quá lâu); các lần sau chỉ lấy bài mới.
 */
export function scanOptions(ch: ScanChannel, first: boolean, now = Date.now()): ScrapeOptions {
  const since = now - DREAM_FIRST_SCAN_DAYS * DAY;
  switch (ch.platform) {
    case 'youtube': return first ? { url: ch.url, resultsLimit: 60, newerThan: since } : { url: ch.url, resultsLimit: 15 };
    case 'tiktok': return first ? { url: ch.url, resultsLimit: 120, newerThan: since } : { url: ch.url, resultsLimit: 15 };
    case 'facebook': return { url: ch.url, resultsLimit: first ? 120 : 20, newerThan: first ? since : now - 14 * DAY, includeReels: true, ...(first ? { timeoutMs: 10 * 60_000 } : {}) };
    // Instagram không đăng nhập bị giới hạn tốc độ: lượt đầu chỉ lấy ~30 bài gần nhất (trong 3 tháng), được bao nhiêu dùng bấy nhiêu.
    case 'instagram': return first ? { url: ch.url, resultsLimit: 30, newerThan: since } : { url: ch.url, resultsLimit: 20 };
    default: return { url: ch.url, resultsLimit: first ? 30 : 20, ...(first ? { newerThan: since } : {}) };
  }
}

/** Video gần đây của một kênh, đọc qua scrapers. Thiếu công cụ cài đặt thì kênh chờ (SourceUnavailableError). */
export async function listChannelVideos(d: SourceDeps, ch: ScanChannel, first: boolean): Promise<VideoIn[]> {
  if (!['youtube', 'tiktok', 'facebook', 'instagram', 'linkedin'].includes(ch.platform)) throw new SourceUnavailableError('Chưa hỗ trợ quét nền tảng này ở bản này.');
  try {
    return scrapedToVideos(await d.scrape(ch.platform, scanOptions(ch, first)));
  } catch (e) {
    if (e instanceof ScraperError && e.code === 'NOT_INSTALLED') throw new SourceUnavailableError(e.message);
    throw e;
  }
}
