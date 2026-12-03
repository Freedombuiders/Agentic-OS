// Module scrapers: MỌI nguồn cào bài/video công khai (không đăng nhập) của hệ thống nằm ở đây:
// YouTube, TikTok, Instagram, Facebook, LinkedIn. Tính năng khác (Dream 100…) chỉ gọi qua scrapers/index.ts hoặc /api/scrapers.
// Đầu vào và tên trường đầu ra theo kiểu actor Apify (facebook-posts-scraper) để đổi qua lại với Apify dễ.

export const SCRAPER_PLATFORMS = ['youtube', 'tiktok', 'instagram', 'facebook', 'linkedin'] as const;
export type ScraperPlatform = (typeof SCRAPER_PLATFORMS)[number];

export interface ScrapeOptions {
  /** Link kênh/trang: youtube.com/@tên, tiktok.com/@tên, instagram.com/<tên>, facebook.com/<trang>, linkedin.com/company/<tên> hoặc /in/<tên>. */
  url: string;
  /** Tối đa số bài trả về (mặc định 30). */
  resultsLimit?: number;
  /** Chỉ lấy bài mới hơn mốc này (ms). */
  newerThan?: number | null;
  /** Chỉ lấy bài cũ hơn mốc này (ms). */
  olderThan?: number | null;
  /** Facebook: đọc thêm tab Reels để có lượt xem video (mặc định true). */
  includeReels?: boolean;
  /** Hết giờ cho cả lượt cào (ms). */
  timeoutMs?: number;
}

export interface ScrapedMedia {
  type: 'video' | 'photo';
  /** Link file (video HD hoặc ảnh) nếu có. */
  url: string | null;
  thumbnail: string | null;
}

/** Một bài đăng, tên trường giống Apify (facebookUrl→pageUrl, likes, comments, shares, viewsCount…). */
export interface ScrapedPost {
  platform: ScraperPlatform;
  /** Mã bài gốc của nền tảng (Facebook post_id hoặc video_id của reel; LinkedIn số trong urn:li:activity). */
  postId: string;
  url: string;
  pageName: string | null;
  pageUrl: string;
  text: string | null;
  /** ISO 8601. */
  time: string | null;
  /** ms. */
  timestamp: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  /** Lượt xem video (YouTube, TikTok, Facebook reel; Instagram/LinkedIn không công khai). */
  viewsCount: number | null;
  /** Đếm theo loại reaction nếu nguồn có: like, love, haha, wow, sad, angry, care. */
  reactions: Record<string, number> | null;
  isVideo: boolean;
  /** Thời lượng video (giây) nếu có. */
  durationS: number | null;
  media: ScrapedMedia[];
  /** Số người theo dõi trang lúc cào (nếu đọc được). */
  pageFollowers: number | null;
  inputUrl: string;
  /** Tiêu đề riêng của bài (YouTube/TikTok); không có thì dùng dòng đầu của text. */
  title?: string | null;
  /** Mã kênh gốc của nền tảng nếu biết (YouTube UC…). */
  channelId?: string | null;
  /** Tên người đăng (@user, tên trang) nếu biết. */
  author?: string | null;
}

export interface ScraperStatus {
  platform: ScraperPlatform;
  ready: boolean;
  /** Lý do chưa sẵn sàng + cách sửa, tiếng Việt. */
  reason: string | null;
}

/** Lỗi có lời tiếng Việt để hiện cho chủ hệ thống (thiếu cài đặt, bị chặn, link sai). */
export class ScraperError extends Error {
  constructor(message: string, readonly code: 'NOT_INSTALLED' | 'BAD_URL' | 'BLOCKED' | 'FAILED' | 'TIMEOUT' = 'FAILED') {
    super(message);
  }
}

export type ScrapeFn = (opts: ScrapeOptions) => Promise<ScrapedPost[]>;
