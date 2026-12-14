// YouTube: RSS công khai của kênh (15 video mới nhất, có lượt xem) + yt-dlp (lần đầu, để có ~30 video). Giấy phép yt-dlp: Unlicense.
import { ScraperError } from './types.js';
import type { ScrapeFn, ScrapedPost, ScraperStatus } from './types.js';
import { decode, defaultYtdlpDeps, fetchPage, findYtdlp, rawToPost, UA, ytdlpList, type VideoIn, type YtdlpDeps } from './ytdlp.js';

const cdata = (s: string) => decode(s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')).trim();

/** RSS Atom của YouTube: video + tên kênh. Lượt xem từ media:statistics, thích từ media:starRating. */
export function parseYoutubeFeed(xml: string): { channelTitle: string | null; videos: VideoIn[] } {
  const head = xml.split(/<entry[\s>]/i)[0] ?? "";
  const channelTitle = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  const videos: VideoIn[] = [];
  for (const m of xml.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi)) {
    const b = m[1] ?? "";
    const id = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(b)?.[1]?.trim();
    if (!id) continue;
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(b)?.[1] ?? '';
    const link = /<link[^>]*\shref=["']([^"']+)["']/i.exec(b)?.[1];
    const posted = Date.parse(/<published>([^<]+)<\/published>/i.exec(b)?.[1] ?? '');
    const views = /<media:statistics[^>]*\sviews=["'](\d+)["']/i.exec(b)?.[1];
    const likes = /<media:starRating[^>]*\scount=["'](\d+)["']/i.exec(b)?.[1];
    videos.push({
      nativeId: id,
      url: link ? decode(link) : `https://www.youtube.com/watch?v=${id}`,
      title: cdata(title),
      thumbnail: /<media:thumbnail[^>]*\surl=["'](https:\/\/[^"'\s<>]+)["']/i.exec(b)?.[1] ?? null,
      postedAt: Number.isFinite(posted) ? posted : null,
      views: views ? Number(views) : null,
      likes: likes ? Number(likes) : null,
      comments: null,
    });
  }
  return { channelTitle: channelTitle ? cdata(channelTitle) : null, videos };
}

/** Đọc "1,2 Tr người đăng ký", "1.2M subscribers", "345K", "12.345 subscribers" → số. Không đọc được thì null. */
export function parseSubscriberText(text: string): number | null {
  const m = /(\d[\d.,\s\u00a0]*?)\s*(?:(K|M|B|N|Tr|Ngh\u00ecn|Tri\u1ec7u|T\u1ef7|thousand|million|billion)(?!\p{L}))?(?:\s|$)/iu.exec(text.trim());
  if (!m) return null;
  const raw = m[1]!.replace(/[\s\u00a0]/g, '');
  const suffix = (m[2] ?? '').toLowerCase();
  const mult = { k: 1e3, n: 1e3, 'nghìn': 1e3, thousand: 1e3, m: 1e6, tr: 1e6, 'triệu': 1e6, million: 1e6, b: 1e9, 'tỷ': 1e9, billion: 1e9 }[suffix] ?? 1;
  let num: number;
  if (mult > 1) num = Number(raw.replace(',', '.'));
  else num = Number(raw.replace(/[.,]/g, ''));
  return Number.isFinite(num) ? Math.round(num * mult) : null;
}

/**
 * Số người đăng ký của CHÍNH kênh trong HTML trang kênh YouTube; không chắc thì null.
 * Trang còn chứa số của kênh gợi ý / kênh nổi bật (cùng dạng "@tên • 18.1K subscribers"), nên:
 * 1) lấy @tên của chính kênh từ "vanityChannelUrl" rồi tìm đúng dòng "@tên • N subscribers";
 * 2) không có @tên thì đọc trong khối đầu trang (pageHeaderViewModel / c4TabbedHeaderRenderer).
 */
export function parseYoutubeSubscribers(html: string): number | null {
  const NUM = String.raw`(\d[\d.,\u00a0]*\s*(?:K|M|B|N|Tr|nghìn|triệu|tỷ|thousand|million|billion)?)\s*(?:subscribers?|người đăng ký)`;
  const own = /"vanityChannelUrl"\s*:\s*"https?:\/\/(?:www\.)?youtube\.com\/(@[^"\/]+)"/i.exec(html)?.[1];
  if (own) {
    const esc = own.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // "@tên • N subscribers" chung một dòng, hoặc @tên và "N subscribers" là hai phần liền nhau của dòng đầu trang.
    const hit = new RegExp(String.raw`"content"\s*:\s*"[\s\u2068\u2069\u200e]*` + esc + String.raw`(?![\w.-])[^@]{0,300}?` + NUM, 'i').exec(html)?.[1];
    if (hit) return parseSubscriberText(hit);
  }
  for (const head of ['"pageHeaderViewModel"', '"c4TabbedHeaderRenderer"']) {
    const i = html.indexOf(head);
    if (i < 0) continue;
    const hit = new RegExp(NUM, 'i').exec(html.slice(i, i + 15_000))?.[1];
    if (hit) return parseSubscriberText(hit);
  }
  return null;
}


/** Số Shorts đọc ở lần quét đầu (mỗi video một lượt mở trang). */
export const SHORTS_FIRST_SCAN = 20;

export async function fetchYoutubeFeed(d: YtdlpDeps, channelId: string) {
  const res = await d.fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`YouTube RSS trả HTTP ${res.status}`);
  return parseYoutubeFeed(await res.text());
}

export function youtubeStatus(): ScraperStatus {
  return findYtdlp()
    ? { platform: 'youtube', ready: true, reason: null }
    : { platform: 'youtube', ready: true, reason: 'Chưa cài yt-dlp (brew install yt-dlp): vẫn đọc được 15 video mới nhất qua RSS, chưa lấy được ~30 video lần đầu.' };
}

/** Mã kênh UC… từ link /channel/UC…, hoặc mở trang @tên/c/user để tìm. */
async function resolveChannelId(d: YtdlpDeps, url: string): Promise<{ id: string; followers: number | null }> {
  const direct = /youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})/.exec(url)?.[1];
  if (direct) return { id: direct, followers: null };
  let html: string;
  try {
    html = await fetchPage(d, url);
  } catch (e) {
    throw new ScraperError(`Không mở được trang kênh YouTube: ${(e as Error).message}`, 'FAILED');
  }
  const id = /"externalId":"(UC[A-Za-z0-9_-]{22})"/.exec(html)?.[1] ?? /youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})/.exec(html)?.[1] ?? /"channelId":"(UC[A-Za-z0-9_-]{22})"/.exec(html)?.[1];
  if (!id) throw new ScraperError('Không tìm ra mã kênh YouTube từ link này. Thử link dạng youtube.com/channel/UC…', 'BAD_URL');
  return { id, followers: parseYoutubeSubscribers(html) };
}

/**
 * Video mới của một kênh: RSS (15 video). resultsLimit > 15 và có yt-dlp (lần quét đầu) thì gộp thêm tab /videos (~30 video dài)
 * và tab /shorts (tối đa SHORTS_FIRST_SCAN). Link Shorts luôn dạng /shorts/ID: Dream 100 dựa vào đó để tách video ngắn và dài.
 * Lượt xem lấy từ RSS/yt-dlp; số người đăng ký từ trang kênh.
 */
export async function scrapeYoutubeWith(d: YtdlpDeps, opts: Parameters<ScrapeFn>[0]): Promise<ScrapedPost[]> {
  const limit = Math.max(1, opts.resultsLimit ?? 15);
  const { id, followers: pageFollowers } = await resolveChannelId(d, opts.url);
  const pageUrl = `https://www.youtube.com/channel/${id}`;
  let feed;
  try {
    feed = await fetchYoutubeFeed(d, id);
  } catch (e) {
    throw new ScraperError((e as Error).message, 'FAILED');
  }
  const merged = new Map(feed.videos.map((v) => [v.nativeId, v]));
  const add = (list: VideoIn[]) => {
    for (const v of list) {
      const r = merged.get(v.nativeId);
      // RSS có ngày giờ chính xác: giữ nó; yt-dlp bổ sung lượt xem, bình luận, thời lượng, ngày (nếu RSS không có)
      merged.set(v.nativeId, r ? { ...r, views: v.views ?? r.views, comments: v.comments ?? r.comments, durationS: v.durationS ?? r.durationS, postedAt: r.postedAt ?? v.postedAt } : v);
    }
  };
  // Nếu RSS đã trả bài nhưng toàn bộ đều cũ hơn newerThan thì kênh không có video mới trong khoảng thời gian cần quét: bỏ qua yt-dlp.
  const rssAllOlder = opts.newerThan != null && feed.videos.length > 0 && feed.videos.every((v) => v.postedAt !== null && v.postedAt < opts.newerThan!);
  if (limit > 15 && d.ytdlp() && !rssAllOlder) {
    // Video dài: tab /videos, ngày đăng gần đúng ("2 tuần trước") để chấm hệ số được.
    try { add(await ytdlpList(d, `${pageUrl}/videos`, limit, 'youtube', { extra: ['--extractor-args', 'youtubetab:approximate_date'] })); } catch { /* yt-dlp chỉ là phần thêm; RSS đã đủ */ }
    // Shorts: tab /shorts không có ngày, phải mở từng video (~3 giây/video) nên lấy ít hơn.
    try {
      const shorts = await ytdlpList(d, `${pageUrl}/shorts`, Math.min(limit, SHORTS_FIRST_SCAN), 'youtube', { full: true, timeoutMs: 240_000 });
      add(shorts.map((v) => ({ ...v, url: `https://www.youtube.com/shorts/${v.nativeId}` })));
    } catch { /* kênh không có Shorts, hoặc YouTube chặn: bỏ qua */ }
  }
  let followers = pageFollowers;
  if (followers === null) {
    try { followers = parseYoutubeSubscribers(await fetchPage(d, pageUrl)); } catch { /* số phụ */ }
  }
  let posts = [...merged.values()].map((v) => rawToPost({ ...v, channelFollowers: followers }, { platform: 'youtube', pageName: feed.channelTitle, pageUrl, inputUrl: opts.url, channelId: id }));
  if (opts.newerThan != null) posts = posts.filter((p) => p.timestamp === null || p.timestamp >= opts.newerThan!);
  if (opts.olderThan != null) posts = posts.filter((p) => p.timestamp === null || p.timestamp <= opts.olderThan!);
  return posts.slice(0, Math.max(limit + SHORTS_FIRST_SCAN, feed.videos.length));
}

export const scrapeYoutube = (opts: Parameters<ScrapeFn>[0], d: YtdlpDeps = defaultYtdlpDeps()) => scrapeYoutubeWith(d, opts);
