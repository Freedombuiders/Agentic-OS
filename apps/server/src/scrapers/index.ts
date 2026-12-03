// MỘT cửa vào cho mọi nền tảng. Thêm nền tảng mới = thêm một dòng vào SCRAPERS (và vào SCRAPER_PLATFORMS ở types.ts).
import { scrapeFacebook, facebookStatus } from './facebook.js';
import { scrapeInstagram, instagramStatus } from './instagram.js';
import { scrapeLinkedin, linkedinStatus } from './linkedin.js';
import { scrapeTiktok, tiktokStatus } from './tiktok.js';
import { scrapeYoutube, youtubeStatus } from './youtube.js';
import { detectPlatform } from './detect.js';
import { ScraperError, type ScrapeFn, type ScrapeOptions, type ScrapedPost, type ScraperPlatform, type ScraperStatus } from './types.js';

export const SCRAPERS: Record<ScraperPlatform, { scrape: ScrapeFn; status: () => ScraperStatus }> = {
  youtube: { scrape: (o) => scrapeYoutube(o), status: youtubeStatus },
  tiktok: { scrape: (o) => scrapeTiktok(o), status: tiktokStatus },
  instagram: { scrape: scrapeInstagram, status: instagramStatus },
  facebook: { scrape: scrapeFacebook, status: facebookStatus },
  linkedin: { scrape: scrapeLinkedin, status: linkedinStatus },
};

export const scraperPlatforms = (): string[] => Object.keys(SCRAPERS);

export function scrape(platform: string, opts: ScrapeOptions): Promise<ScrapedPost[]> {
  const s = SCRAPERS[platform as ScraperPlatform];
  if (!s) return Promise.reject(new ScraperError(`Chưa hỗ trợ cào nền tảng "${platform}".`, 'BAD_URL'));
  return s.scrape(opts);
}

export const scraperStatuses = (): ScraperStatus[] => Object.values(SCRAPERS).map((s) => s.status());

export { detectPlatform };
export { scrapeVideo, ACCEPTED_LINKS } from './video.js';
export { downloadVideo } from './download.js';
