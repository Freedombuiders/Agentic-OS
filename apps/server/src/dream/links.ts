import type { DreamPlatform } from '@aios/shared';
import { parsePostLink } from '../scrapers/detect.js';
import type { ScraperPlatform } from '../scrapers/types.js';

const YT_ID = /^UC[A-Za-z0-9_-]{22}$/;
const HANDLE = /^@[\w.-]{1,60}$/;

export interface ParsedChannel {
  platform: DreamPlatform;
  /** Hiển thị: @user hoặc mã. */
  handle: string;
  url: string;
  /** YouTube: đã có mã kênh. */
  youtubeId?: string;
  /** YouTube: trang cần đọc để lấy mã kênh. */
  pageUrl?: string;
}

/** Nhận diện link kênh / @handle. null = không nhận ra (hoặc là link video, không phải kênh). */
export function parseChannelInput(input: string, hint?: DreamPlatform): ParsedChannel | null {
  const v = input.trim();
  if (!v) return null;
  if (YT_ID.test(v)) return yt({ id: v });
  if (hint === 'linkedin' && /^[\w.-]{1,100}$/.test(v)) return linkedinCompany(v);
  if (HANDLE.test(v)) {
    if (hint === 'tiktok') return tiktok(v);
    if (hint === 'instagram') return { platform: 'instagram', handle: v, url: `https://www.instagram.com/${v.slice(1)}/` };
    if (hint === 'linkedin') return linkedinCompany(v.slice(1));
    if (hint === 'facebook' || hint === 'douyin') return null;
    return yt({ handle: v });
  }
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile|vm)\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  if (host === 'youtube.com') {
    const [a, b] = parts;
    if (a === 'channel' && b && YT_ID.test(b)) return yt({ id: b });
    if (a?.startsWith('@')) return yt({ handle: decodeURIComponent(a) });
    if ((a === 'c' || a === 'user') && b) return { platform: 'youtube', handle: b, url: `https://www.youtube.com/${a}/${b}`, pageUrl: `https://www.youtube.com/${a}/${b}` };
    return null;
  }
  if (host === 'tiktok.com') {
    const a = parts[0];
    return a && HANDLE.test(decodeURIComponent(a)) ? tiktok(decodeURIComponent(a)) : null;
  }
  if (host === 'instagram.com') {
    const a = parts[0];
    if (!a || ['p', 'reel', 'reels', 'stories', 'explore'].includes(a)) return null;
    return { platform: 'instagram', handle: `@${a}`, url: `https://www.instagram.com/${a}/` };
  }
  if (host === 'facebook.com' || host === 'fb.com') {
    const a = parts[0];
    if (!a || ['watch', 'reel', 'share', 'groups', 'photo', 'photo.php', 'story.php'].includes(a)) return null;
    return { platform: 'facebook', handle: a === 'profile.php' ? (u.searchParams.get('id') ?? a) : a, url: `https://www.facebook.com/${a}${a === 'profile.php' ? u.search : ''}` };
  }
  if (host === 'linkedin.com') {
    const [a, b] = parts;
    if (a === 'company' && b) return linkedinCompany(decodeURIComponent(b));
    if (a === 'in' && b) return { platform: 'linkedin', handle: `in/${decodeURIComponent(b)}`, url: `https://www.linkedin.com/in/${b}/` };
    return null;
  }
  if (host === 'douyin.com') {
    if (parts[0] === 'user' && parts[1]) return { platform: 'douyin', handle: parts[1].slice(0, 24), url: `https://www.douyin.com/user/${parts[1]}` };
    return null;
  }
  return null;
}

function yt(x: { id: string } | { handle: string }): ParsedChannel {
  if ('id' in x) return { platform: 'youtube', handle: x.id, url: `https://www.youtube.com/channel/${x.id}`, youtubeId: x.id };
  return { platform: 'youtube', handle: x.handle, url: `https://www.youtube.com/${x.handle}`, pageUrl: `https://www.youtube.com/${x.handle}` };
}

function linkedinCompany(slug: string): ParsedChannel {
  return { platform: 'linkedin', handle: slug, url: `https://www.linkedin.com/company/${slug}/` };
}

function tiktok(handle: string): ParsedChannel {
  return { platform: 'tiktok', handle, url: `https://www.tiktok.com/${handle}` };
}

/** Mã kênh trong trang kênh YouTube. */
export function youtubeIdFromPage(html: string): string | null {
  const m = html.match(/"externalId":"(UC[A-Za-z0-9_-]{22})"/) ?? html.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})/) ?? html.match(/"channelId":"(UC[A-Za-z0-9_-]{22})"/);
  return m?.[1] ?? null;
}

/** Link video/bài lẻ → nền tảng + mã video (YouTube, TikTok, Facebook, Instagram, LinkedIn). null = không nhận ra. */
export function parseVideoUrl(input: string): { platform: ScraperPlatform; nativeId: string; user?: string; tiktokUser?: string; url: string } | null {
  const p = parsePostLink(input);
  return p ? { ...p, tiktokUser: p.platform === 'tiktok' ? p.user : undefined } : null;
}
