// Cào bài công khai LinkedIn (trang công ty /company/ và profile /in/), không đăng nhập.
// Tải trang: curl_cffi (py/li_fetch.py, giả TLS của Chrome, kèm Referer Google) — nhanh, không cần trình duyệt.
// curl/fetch thường bị chặn HTTP 999; curl_cffi bị chặn thì dùng Playwright (Chromium ẩn) làm dự phòng.
// Video trên profile không có link file trong HTML: hỏi thêm yt-dlp theo link bài.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { runPyScript, VENV_DIR, VENV_PYTHON } from './py-runner.js';
import { defaultExec, findYtdlp } from './ytdlp.js';
import { ScraperError, type ScrapeFn, type ScrapedMedia, type ScrapedPost, type ScraperStatus } from './types.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}=("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  const v = m ? (m[2] ?? m[3] ?? '') : null;
  return v === null ? null : decode(v);
};
const num = (s: string | null | undefined): number | null => (s && /^\d+$/.test(s) ? Number(s) : null);

/** Giờ đăng ẩn trong mã bài LinkedIn: 41 bit cao của số 64 bit là ms Unix. */
export function linkedinIdTime(id: string): number | null {
  if (!/^\d{15,20}$/.test(id)) return null;
  const ms = Number(BigInt(id) >> 22n);
  return ms > 1_262_304_000_000 && ms <= Date.now() + 86_400_000 ? ms : null;
}

export interface LinkedinTarget { kind: 'company' | 'profile'; slug: string; url: string }

/** Link LinkedIn → trang công ty (/company/) hoặc profile cá nhân (/in/); link khác bị từ chối. */
export function linkedinTarget(input: string): LinkedinTarget {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  } catch {
    throw new ScraperError('Link LinkedIn không hợp lệ.', 'BAD_URL');
  }
  if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) throw new ScraperError('Link LinkedIn không hợp lệ.', 'BAD_URL');
  const [a, b] = u.pathname.split('/').filter(Boolean);
  if (!b || (a !== 'company' && a !== 'in')) throw new ScraperError('Link LinkedIn không hợp lệ: cần dạng linkedin.com/company/<tên> hoặc linkedin.com/in/<tên>.', 'BAD_URL');
  const slug = decodeURIComponent(b);
  return a === 'in'
    ? { kind: 'profile', slug, url: `https://www.linkedin.com/in/${b}/` }
    : { kind: 'company', slug, url: `https://www.linkedin.com/company/${b}/` };
}

/** "1,796,087 followers", "12K followers" → số. */
function followersOf(html: string): number | null {
  const m = /([\d][\d.,]*\s*[KM]?)\s+followers/i.exec(html);
  if (!m) return null;
  const raw = m[1]!.trim().replace(/,/g, '');
  const mult = /K$/i.test(raw) ? 1e3 : /M$/i.test(raw) ? 1e6 : 1;
  const n = Number(raw.replace(/[KM]$/i, ''));
  return Number.isFinite(n) ? Math.round(n * mult) : null;
}

const textOf = (html: string) => decode(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').trim();

/** HTML trang công ty (khách) → bài đăng. Hàm thuần để test trên file mẫu. */
export function parseLinkedinCompanyHtml(html: string, inputUrl: string): ScrapedPost[] {
  const pageUrl = (() => {
    try { return linkedinTarget(inputUrl).url; } catch { return inputUrl; }
  })();
  const out: ScrapedPost[] = [];
  const seen = new Set<string>();
  const chunks = html.split(/(?=<article\b[^>]*data-activity-urn)/i).slice(1);
  for (const chunk of chunks) {
    const open = /^<article\b[^>]*>/i.exec(chunk)?.[0] ?? '';
    const id = /urn:li:activity:(\d+)/.exec(attr(open, 'data-activity-urn') ?? '')?.[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const body = chunk.slice(open.length).split(/<\/article>/i)[0] ?? '';
    const nameHtml = /data-tracking-control-name="[^"]*feed-actor-name"[^>]*>([\s\S]*?)<\/a>/i.exec(body)?.[1];
    const textHtml = /<p\b[^>]*attributed-text-segment-list__content[^>]*>([\s\S]*?)<\/p>/i.exec(body)?.[1];
    const media: ScrapedMedia[] = [];
    const video = /<video\b[^>]*>/i.exec(body)?.[0];
    if (video || /share-native-video|feed-native-video/i.test(body)) {
      let src: string | null = null;
      try {
        const list = JSON.parse(attr(video ?? '', 'data-sources') ?? '[]') as { src?: string; 'data-bitrate'?: number }[];
        src = list.filter((x) => x.src).sort((a, b) => (b['data-bitrate'] ?? 0) - (a['data-bitrate'] ?? 0))[0]?.src ?? null;
      } catch { /* không đọc được danh sách nguồn */ }
      media.push({ type: 'video', url: src ?? attr(video ?? '', 'src'), thumbnail: attr(video ?? '', 'data-poster-url') ?? attr(video ?? '', 'poster') });
    } else {
      for (const m of body.matchAll(/<img\b[^>]*>/gi)) {
        const u = attr(m[0], 'data-delayed-url') ?? attr(m[0], 'src');
        if (u && /feedshare|articleshare|document/i.test(u)) media.push({ type: 'photo', url: u, thumbnail: u });
      }
    }
    const timestamp = linkedinIdTime(id);
    const reactions = num(/data-num-reactions="(\d+)"/.exec(body)?.[1]);
    const comments = num(/data-num-comments="(\d+)"/.exec(body)?.[1]);
    out.push({
      platform: 'linkedin',
      postId: id,
      url: `https://www.linkedin.com/feed/update/urn:li:activity:${id}/`,
      pageName: nameHtml ? textOf(nameHtml) || null : null,
      pageUrl,
      text: textHtml ? textOf(textHtml) || null : null,
      time: timestamp === null ? null : new Date(timestamp).toISOString(),
      timestamp,
      likes: reactions,
      comments,
      shares: null, // trang khách không hiện số chia sẻ
      viewsCount: null, // LinkedIn không công khai lượt xem
      reactions: null,
      isVideo: media[0]?.type === 'video',
      durationS: null,
      media,
      pageFollowers: followersOf(body),
      inputUrl,
    });
  }
  return out;
}

/**
 * HTML profile cá nhân (khách) → bài của CHÍNH người đó. Mục "Activity" có thẻ bài lồng nhau và lặp, nên gom theo mã bài;
 * chỉ giữ thẻ có link /posts/<slug>_… (bài của người khác nằm ở tab Reactions hoặc gợi ý bị loại).
 */
export function parseLinkedinProfileHtml(html: string, inputUrl: string, slug: string): ScrapedPost[] {
  const pageUrl = `https://www.linkedin.com/in/${slug}/`;
  const secAt = html.indexOf('data-section="posts"');
  if (secAt < 0) return [];
  const panels = [...html.matchAll(/<div class="tab__panel/g)].map((m) => m.index!).filter((i) => i > secAt);
  const posts = html.slice(panels[0] ?? secAt, panels[1] ?? undefined);
  const pageName = (() => {
    const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1];
    return h1 ? textOf(h1) || null : null;
  })();
  const followers = followersOf(html.slice(secAt, secAt + 1500));
  const esc = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const own = new RegExp(`/posts/${esc}_[^"'\\s?]*?activity-(\\d+)-`, 'i');
  type Acc = { text: string | null; likes: number | null; comments: number | null; thumb: string | null; video: boolean; photo: string | null };
  const byId = new Map<string, Acc>();
  for (const chunk of posts.split(/(?=<div class="profile-activity-card)/).slice(1)) {
    const id = own.exec(chunk)?.[1];
    if (!id) continue;
    const a = byId.get(id) ?? byId.set(id, { text: null, likes: null, comments: null, thumb: null, video: false, photo: null }).get(id)!;
    const t = /data-see-more-text="[^"]*"[^>]*>([\s\S]*?)(?:<a\b[^>]*aria-label="more"|<\/div>)/i.exec(chunk)?.[1];
    if (t && !a.text) a.text = textOf(t) || null;
    const r = num(/data-num-reactions="(\d+)"/.exec(chunk)?.[1]);
    const cm = num(/data-num-comments="(\d+)"/.exec(chunk)?.[1]);
    if (r !== null) a.likes = Math.max(a.likes ?? 0, r);
    if (cm !== null) a.comments = Math.max(a.comments ?? 0, cm);
    if (/activity-video-play|videocover|<video\b/i.test(chunk)) {
      a.video = true;
      for (const m of chunk.matchAll(/https:\/\/media\.licdn\.com\/[^"'\s)]*videocover[^"'\s)]*/gi)) { a.thumb ??= decode(m[0]).replace(/&amp;/g, '&'); }
      const src = /<video\b[^>]*>/i.exec(chunk)?.[0];
      if (src) a.thumb ??= attr(src, 'data-poster-url') ?? attr(src, 'poster');
    } else {
      const img = /<img\b[^>]*data-delayed-url="(https:\/\/media\.licdn\.com\/[^"]*feedshare[^"]*)"/i.exec(chunk)?.[1];
      if (img) a.photo ??= decode(img);
    }
  }
  const out: ScrapedPost[] = [];
  for (const [id, a] of byId) {
    const timestamp = linkedinIdTime(id);
    const media: ScrapedMedia[] = a.video ? [{ type: 'video', url: null, thumbnail: a.thumb }] : a.photo ? [{ type: 'photo', url: a.photo, thumbnail: a.photo }] : [];
    out.push({
      platform: 'linkedin', postId: id, url: `https://www.linkedin.com/feed/update/urn:li:activity:${id}/`,
      pageName, pageUrl, text: a.text, time: timestamp === null ? null : new Date(timestamp).toISOString(), timestamp,
      likes: a.likes, comments: a.comments, shares: null, viewsCount: null, reactions: null,
      isVideo: a.video, durationS: null, media, pageFollowers: followers, inputUrl,
    });
  }
  return out.sort((x, y) => (y.timestamp ?? 0) - (x.timestamp ?? 0));
}

/** Link một bài LinkedIn → mã activity (…/posts/<tên>_…activity-<id>-… hoặc …/feed/update/urn:li:activity:<id>). */
export function linkedinPostId(url: string): string | null {
  return /activity[-:](\d{15,20})/.exec(url)?.[1] ?? null;
}

/** Trang công khai của MỘT bài LinkedIn (/posts/…): ld+json SocialMediaPosting + data-num-reactions. Hàm thuần để test. */
export function parseLinkedinPostHtml(html: string, inputUrl: string): ScrapedPost | null {
  const id = linkedinPostId(inputUrl) ?? linkedinPostId(html.match(/<meta property="og:url" content="([^"]+)"/)?.[1] ?? '');
  if (!id) return null;
  let ld: Record<string, unknown> | null = null;
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]!) as Record<string, unknown>;
      if (j['@type'] === 'SocialMediaPosting') { ld = j; break; }
    } catch { /* khối khác */ }
  }
  const og = (p: string) => { const v = new RegExp(`<meta property="${p}" content="([^"]*)"`, 'i').exec(html)?.[1]; return v ? decode(v) : null; };
  const text = (typeof ld?.articleBody === 'string' ? ld.articleBody : null) ?? og('og:description');
  if (!ld && !text) return null;
  const author = ld?.author as Record<string, unknown> | undefined;
  const authorUrl = typeof author?.url === 'string' ? author.url : null;
  const image = (ld?.image as { url?: string } | undefined)?.url ?? null;
  const isVideo = /<video\b|"@type":"VideoObject"/i.test(html);
  const date = typeof ld?.datePublished === 'string' ? Date.parse(ld.datePublished) : NaN;
  const timestamp = Number.isFinite(date) ? date : linkedinIdTime(id);
  const likes = num(/data-num-reactions="(\d+)"/.exec(html)?.[1]);
  const comments = num(/data-num-comments="(\d+)"/.exec(html)?.[1]) ?? (typeof ld?.commentCount === 'number' ? ld.commentCount : null);
  const slug = /linkedin\.com\/posts\/([^_/]+)_/.exec(inputUrl)?.[1] ?? null;
  return {
    platform: 'linkedin', postId: id, url: `https://www.linkedin.com/feed/update/urn:li:activity:${id}/`,
    pageName: typeof author?.name === 'string' ? author.name : null,
    pageUrl: authorUrl?.split('?')[0] ?? (slug ? `https://www.linkedin.com/in/${slug}/` : 'https://www.linkedin.com/'),
    text, time: timestamp === null ? null : new Date(timestamp).toISOString(), timestamp,
    likes, comments, shares: null, viewsCount: null, reactions: null, isVideo, durationS: null,
    media: isVideo ? [{ type: 'video', url: null, thumbnail: image }] : image ? [{ type: 'photo', url: image, thumbnail: image }] : [],
    pageFollowers: null, inputUrl, author: slug,
  };
}

// ---- trình duyệt ----
type PwModule = typeof import('playwright');
const loadPw = async (): Promise<PwModule> => {
  try {
    return await import('playwright');
  } catch {
    throw new ScraperError('Chưa cài Playwright. Chạy npm install ở thư mục gốc rồi thử lại.', 'NOT_INSTALLED');
  }
};

export function linkedinStatus(): ScraperStatus {
  const fix = 'Chạy: npx playwright install chromium';
  try {
    // import tĩnh sẽ làm hỏng cả server khi thiếu gói, nên đọc đường dẫn bằng require động
    const exe = (createRequire(import.meta.url)('playwright') as PwModule).chromium.executablePath();
    if (fs.existsSync(exe)) return { platform: 'linkedin', ready: true, reason: null };
    // curl_cffi là đường chính; thiếu Chromium chỉ mất phần dự phòng khi bị chặn
    return hasCurlCffi() ? { platform: 'linkedin', ready: true, reason: null } : { platform: 'linkedin', ready: false, reason: `Chưa có trình duyệt Chromium cho Playwright. ${fix}` };
  } catch {
    return hasCurlCffi() ? { platform: 'linkedin', ready: true, reason: null } : { platform: 'linkedin', ready: false, reason: `Chưa cài Playwright. Chạy npm install rồi ${fix}` };
  }
}

// mỗi lần một lượt cào LinkedIn (đỡ bị chặn, đỡ tốn RAM)
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
};

const BLOCKED_MSG = 'LinkedIn đang chặn (đòi đăng nhập). Thử lại sau ít phút hoặc đổi mạng.';

/** Một lượt mở trang bằng trình duyệt mới (ngữ cảnh mới); báo BLOCKED nếu gặp authwall. */
async function fetchHtmlOnce(pw: PwModule, url: string, kind: LinkedinTarget['kind'] | 'post', wantPosts: number, timeoutMs: number): Promise<string> {
  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true });
  } catch (e) {
    throw new ScraperError(`Không mở được Chromium của Playwright (${(e as Error).message.split('\n')[0]}). Chạy: npx playwright install chromium`, 'NOT_INSTALLED');
  }
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: 'en-US', viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(timeoutMs);
    // vào từ Google thì LinkedIn cho xem trang khách (cả profile); vào thẳng hay bị authwall
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs, referer: 'https://www.google.com/' }).catch((e: Error) => {
      throw new ScraperError(/timeout/i.test(e.message) ? 'LinkedIn tải quá lâu.' : `Không mở được LinkedIn: ${e.message.split('\n')[0]}`, /timeout/i.test(e.message) ? 'TIMEOUT' : 'FAILED');
    });
    const blocked = () => /authwall|\/login|\/uas\/login|checkpoint/i.test(page.url()) || res?.status() === 999;
    if (blocked()) throw new ScraperError(BLOCKED_MSG, 'BLOCKED');
    if (res && res.status() === 404) throw new ScraperError(kind === 'company' ? 'Không tìm thấy trang công ty này trên LinkedIn.' : kind === 'post' ? 'Không tìm thấy bài này trên LinkedIn.' : 'Không tìm thấy profile này trên LinkedIn.', 'BAD_URL');
    if (kind === 'company') {
      let last = -1;
      for (let i = 0; i < 6; i++) {
        const n = await page.locator('article[data-activity-urn]').count();
        if (n >= wantPosts || (i > 1 && n === last)) break;
        last = n;
        await page.mouse.wheel(0, 4000);
        await page.waitForTimeout(1200);
      }
    } else {
      await page.waitForTimeout(800); // profile: bài nằm sẵn trong HTML, không cần cuộn
    }
    if (blocked()) throw new ScraperError(BLOCKED_MSG, 'BLOCKED');
    return await page.content();
  } finally {
    await browser.close().catch(() => undefined);
  }
}

const LI_FETCH = path.join(import.meta.dirname, 'py/li_fetch.py');

/** curl_cffi đã cài trong venv của scrapers chưa (kiểm rẻ, không chạy Python). */
export function hasCurlCffi(): boolean {
  try {
    if (!fs.existsSync(VENV_PYTHON) || !fs.existsSync(LI_FETCH)) return false;
    const lib = path.join(VENV_DIR, 'lib');
    if (fs.existsSync(path.join(VENV_DIR, 'Lib/site-packages/curl_cffi'))) return true; // [BW] venv Windows
    return fs.readdirSync(lib).some((d) => fs.existsSync(path.join(lib, d, 'site-packages/curl_cffi')));
  } catch {
    return false;
  }
}

/** Tải bằng curl_cffi; trả null khi không dùng được hoặc bị chặn (để chuyển sang Playwright). */
async function fetchHtmlHttp(url: string, kind: LinkedinTarget['kind'] | 'post', timeoutMs: number): Promise<string | null> {
  if (!hasCurlCffi()) return null;
  let r: { status?: number; html?: string; blocked?: boolean; error?: string };
  try {
    r = await runPyScript(LI_FETCH, { url, timeout: Math.max(10, Math.round(timeoutMs / 1000) - 5) }, timeoutMs, 'LinkedIn');
  } catch {
    return null;
  }
  if (r.status === 404) throw new ScraperError(kind === 'company' ? 'Không tìm thấy trang công ty này trên LinkedIn.' : kind === 'post' ? 'Không tìm thấy bài này trên LinkedIn.' : 'Không tìm thấy profile này trên LinkedIn.', 'BAD_URL');
  if (r.blocked || r.error || r.status !== 200 || !r.html) return null;
  return r.html;
}

async function fetchHtml(url: string, kind: LinkedinTarget['kind'] | 'post', wantPosts: number, timeoutMs: number): Promise<string> {
  const viaHttp = await fetchHtmlHttp(url, kind, timeoutMs);
  if (viaHttp) return viaHttp;
  const pw = await loadPw();
  try {
    return await fetchHtmlOnce(pw, url, kind, wantPosts, timeoutMs);
  } catch (e) {
    if (e instanceof ScraperError && e.code === 'BLOCKED') return fetchHtmlOnce(pw, url, kind, wantPosts, timeoutMs); // thử lại một lần với ngữ cảnh mới
    throw e;
  }
}

export const scrapeLinkedin: ScrapeFn = async (opts) => {
  const t = linkedinTarget(opts.url);
  const limit = Math.max(1, opts.resultsLimit ?? 30);
  return serial(async () => {
    const html = await fetchHtml(t.url, t.kind, limit, opts.timeoutMs ?? 60_000);
    let posts = t.kind === 'company' ? parseLinkedinCompanyHtml(html, opts.url) : parseLinkedinProfileHtml(html, opts.url, t.slug);
    if (!posts.length) throw new ScraperError(t.kind === 'company' ? 'LinkedIn không trả bài nào (trang trống hoặc cấu trúc đã đổi).' : 'Profile này không có bài đăng công khai nào (hoặc cấu trúc trang đã đổi).', 'FAILED');
    if (opts.newerThan != null) posts = posts.filter((p) => p.timestamp === null || p.timestamp >= opts.newerThan!);
    if (opts.olderThan != null) posts = posts.filter((p) => p.timestamp === null || p.timestamp <= opts.olderThan!);
    posts = posts.slice(0, limit);
    await fillVideoFiles(posts);
    return posts;
  });
};

/** Chọn link mp4 tốt nhất trong JSON `yt-dlp -J` của một bài LinkedIn. Hàm thuần để test. */
export function bestLinkedinVideoUrl(json: unknown): string | null {
  const fmts = (json as { formats?: { url?: unknown; ext?: unknown; height?: unknown; tbr?: unknown }[] } | null)?.formats ?? [];
  const mp4 = fmts.filter((f) => typeof f.url === 'string' && /^https?:/.test(f.url) && (f.ext === 'mp4' || f.ext === undefined));
  if (!mp4.length) return null;
  const score = (f: { height?: unknown; tbr?: unknown }) => (typeof f.height === 'number' ? f.height * 1000 : 0) + (typeof f.tbr === 'number' ? f.tbr : 0);
  // yt-dlp xếp định dạng từ kém đến tốt; khi không có height/tbr thì lấy cái cuối
  return (mp4.reduce((best, f) => (score(f) >= score(best) ? f : best), mp4[0]!).url as string);
}

/** Bài video chưa có link file (profile cá nhân): hỏi yt-dlp theo link bài, tối đa vài bài mỗi lượt. Lỗi thì bỏ qua. */
async function fillVideoFiles(posts: ScrapedPost[], max = 5): Promise<void> {
  const bin = findYtdlp();
  if (!bin) return;
  const todo = posts.filter((p) => p.isVideo && !p.media.some((m) => m.type === 'video' && m.url)).slice(0, max);
  for (const p of todo) {
    try {
      const out = await defaultExec(bin, ['--ignore-config', '--no-cookies', '-J', '--skip-download', '--no-warnings', '--', `https://www.linkedin.com/feed/update/urn:li:activity:${p.postId}/`], 45_000);
      const url = bestLinkedinVideoUrl(JSON.parse(out));
      if (!url) continue;
      const v = p.media.find((m) => m.type === 'video');
      if (v) v.url = url;
      else p.media.unshift({ type: 'video', url, thumbnail: p.media[0]?.thumbnail ?? null });
    } catch { /* video là phần thêm, không làm hỏng lượt cào */ }
  }
}

/** Đọc một bài LinkedIn lẻ (link /posts/… hoặc /feed/update/…). */
export async function scrapeLinkedinPost(url: string, timeoutMs = 60_000): Promise<ScrapedPost> {
  const id = linkedinPostId(url);
  if (!id) throw new ScraperError('Link bài LinkedIn không hợp lệ: cần dạng linkedin.com/posts/… hoặc linkedin.com/feed/update/urn:li:activity:…', 'BAD_URL');
  const target = /\/posts\//.test(url) ? url.split('?')[0]! : `https://www.linkedin.com/feed/update/urn:li:activity:${id}/`;
  return serial(async () => {
    const post = parseLinkedinPostHtml(await fetchHtml(target, 'post', 1, timeoutMs), url);
    if (!post) throw new ScraperError('Không đọc được bài LinkedIn này (bài riêng tư hoặc cấu trúc trang đã đổi).', 'FAILED');
    return post;
  });
}
