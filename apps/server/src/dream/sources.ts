// Dream 100 đọc kênh qua module scrapers (một cửa vào cho mọi nền tảng). File này chỉ đổi bài đăng → video của Dream.
import { scrape as defaultScrape } from '../scrapers/index.js';
import { ScraperError, type ScrapeOptions, type ScrapedPost } from '../scrapers/types.js';
import { defaultYtdlpDeps, type VideoIn, type YtdlpDeps } from '../scrapers/ytdlp.js';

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

/** Tham số cào theo nền tảng: lần đầu lấy nhiều hơn các lần sau. */
export function scanOptions(ch: ScanChannel, first: boolean, now = Date.now()): ScrapeOptions {
  switch (ch.platform) {
    case 'youtube': return { url: ch.url, resultsLimit: first ? 30 : 15 };
    case 'tiktok': return { url: ch.url, resultsLimit: first ? 30 : 15 };
    case 'facebook': return { url: ch.url, resultsLimit: first ? 40 : 20, newerThan: now - (first ? 60 : 14) * DAY, includeReels: true };
    case 'instagram': return { url: ch.url, resultsLimit: first ? 30 : 20 };
    default: return { url: ch.url, resultsLimit: first ? 30 : 20 };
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
