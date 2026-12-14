// Đọc MỘT video/bài lẻ từ link, tự nhận nền tảng. yt-dlp -J cho YouTube/TikTok/Instagram/Facebook; LinkedIn đọc trang bài công khai.
import { detectPlatform, parsePostLink } from './detect.js';
import { scrapeLinkedinPost } from './linkedin.js';
import { ScraperError } from './types.js';
import type { ScrapedPost } from './types.js';
import { defaultYtdlpDeps, NO_YTDLP, parseYtdlpSingle, rawToPost, type YtdlpDeps } from './ytdlp.js';

export const ACCEPTED_LINKS = 'YouTube (watch, shorts, youtu.be), TikTok (…/video/…), Facebook (…/reel/…, …/videos/…, watch?v=…), Instagram (/p/…, /reel/…) hoặc LinkedIn (/posts/…, /feed/update/…)';

export async function scrapeVideo(url: string, d: YtdlpDeps = defaultYtdlpDeps()): Promise<ScrapedPost> {
  const p = parsePostLink(url);
  if (!p) throw new ScraperError(`Chưa nhận ra link video. Dán link ${ACCEPTED_LINKS}.`, 'BAD_URL');
  if (p.platform === 'linkedin') return scrapeLinkedinPost(p.url);
  const bin = d.ytdlp();
  if (!bin) throw new ScraperError('Chưa cài yt-dlp trên máy (brew install yt-dlp), nên chưa lấy được thông tin video.', 'NOT_INSTALLED');
  let info: Awaited<ReturnType<typeof parseYtdlpSingle>>;
  try {
    const out = await d.exec(bin, ['--ignore-config', '--no-cookies', '-J', '--skip-download', '--no-warnings', '--', p.url], 90_000);
    info = parseYtdlpSingle(JSON.parse(out));
  } catch (e) {
    throw new ScraperError(`Không đọc được video này: ${(e as Error).message}`, 'FAILED');
  }
  if (!info) throw new ScraperError('yt-dlp trả dữ liệu video không đọc được.', 'FAILED');
  const platform = p.platform as 'youtube' | 'tiktok' | 'facebook' | 'instagram';
  const author = info.uploader ?? p.user ?? null;
  const pageUrl = platform === 'youtube' && info.channelId ? `https://www.youtube.com/channel/${info.channelId}` : platform === 'tiktok' && (p.user ?? author) ? `https://www.tiktok.com/${p.user ?? `@${author!.replace(/^@/, '')}`}` : url;
  return rawToPost({ ...info, nativeId: platform === 'youtube' || platform === 'tiktok' ? p.nativeId : info.nativeId || p.nativeId, url: info.url }, {
    platform, pageName: info.channelName, pageUrl, inputUrl: url, channelId: info.channelId, author: platform === 'tiktok' ? (p.user ?? (author ? `@${author.replace(/^@/, '')}` : null)) : author,
  });
}

export { detectPlatform };
