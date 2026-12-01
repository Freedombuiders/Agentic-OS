// Nguồn đọc kênh MIỄN PHÍ: YouTube RSS, yt-dlp. Không có nguồn trả phí ở bản này.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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
  /** Số người theo dõi của kênh (nếu nguồn có kèm). */
  channelFollowers?: number | null;
}

export class SourceUnavailableError extends Error {}

const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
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

const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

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

/** JSON `yt-dlp -J --flat-playlist` của một kênh → video, mới nhất trước. */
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

/** Một video lẻ từ `yt-dlp -J` (không phải danh sách). */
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
    const f = path.join(d, 'yt-dlp');
    try {
      fs.accessSync(f, fs.constants.X_OK);
      return f;
    } catch { /* thử thư mục kế */ }
  }
  return null;
}

export interface SourceDeps {
  fetch: typeof fetch;
  ytdlp: () => string | null;
  exec: Exec;
}

export const defaultSourceDeps = (): SourceDeps => ({ fetch, ytdlp: findYtdlp, exec: defaultExec });

async function ytdlpList(d: SourceDeps, url: string, limit: number, platform: 'youtube' | 'tiktok'): Promise<VideoIn[]> {
  const bin = d.ytdlp();
  if (!bin) throw new SourceUnavailableError('Chưa cài yt-dlp trên máy (brew install yt-dlp). Kênh này chờ, không chuyển sang nguồn trả phí.');
  let out: string;
  try {
    // --ignore-config --no-cookies: chỉ đọc trang công khai, không dùng cookie hay tài khoản của máy
    out = await d.exec(bin, ['--ignore-config', '--no-cookies', '--flat-playlist', '-J', '--no-warnings', '--playlist-end', String(Math.max(1, limit)), '--', url], 120_000);
  } catch (e) {
    throw new Error(`yt-dlp không đọc được kênh: ${(e as Error).message}`);
  }
  try {
    return parseYtdlpListing(JSON.parse(out), limit, platform);
  } catch {
    throw new Error('yt-dlp trả dữ liệu không đọc được.');
  }
}

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

export async function fetchYoutubeFeed(d: SourceDeps, channelId: string) {
  const res = await d.fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`YouTube RSS trả HTTP ${res.status}`);
  return parseYoutubeFeed(await res.text());
}

export async function fetchPage(d: SourceDeps, url: string): Promise<string> {
  const res = await d.fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': UA, 'Accept-Language': 'en-US' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export interface ScanChannel { id: string; platform: string; handle: string; url: string }

/**
 * Video gần đây của một kênh. YouTube: RSS (15 video, có ngày đăng và lượt xem); lần đầu thử thêm yt-dlp để có ~30.
 * TikTok: yt-dlp (30 lần đầu, 15 các lần sau).
 */
export async function listChannelVideos(d: SourceDeps, ch: ScanChannel, first: boolean): Promise<VideoIn[]> {
  if (ch.platform === 'tiktok') return ytdlpList(d, ch.url, first ? 30 : 15, 'tiktok');
  if (ch.platform !== 'youtube') throw new SourceUnavailableError('Chưa hỗ trợ quét nền tảng này ở bản này.');
  const ytId = ch.id.slice('youtube:'.length);
  const rss = (await fetchYoutubeFeed(d, ytId)).videos;
  if (!first || !d.ytdlp()) return rss;
  try {
    const flat = await ytdlpList(d, `https://www.youtube.com/channel/${ytId}/videos`, 30, 'youtube');
    const byId = new Map(rss.map((v) => [v.nativeId, v]));
    const merged = new Map(rss.map((v) => [v.nativeId, v]));
    for (const v of flat) {
      const r = byId.get(v.nativeId);
      // yt-dlp phẳng thường thiếu ngày đăng: lấy từ RSS nếu có; video không rõ ngày thì vẫn lưu nhưng không chấm điểm
      merged.set(v.nativeId, r ? { ...r, views: v.views ?? r.views, comments: v.comments ?? r.comments } : v);
    }
    return [...merged.values()];
  } catch {
    return rss; // yt-dlp chỉ là phần thêm; RSS đã đủ
  }
}
