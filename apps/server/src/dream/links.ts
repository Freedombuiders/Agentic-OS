import type { DreamPlatform } from '@aios/shared';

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
  if (HANDLE.test(v)) {
    if (hint === 'tiktok') return tiktok(v);
    if (hint === 'instagram') return { platform: 'instagram', handle: v, url: `https://www.instagram.com/${v.slice(1)}/` };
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

function tiktok(handle: string): ParsedChannel {
  return { platform: 'tiktok', handle, url: `https://www.tiktok.com/${handle}` };
}

/** Mã kênh trong trang kênh YouTube. */
export function youtubeIdFromPage(html: string): string | null {
  const m = html.match(/"externalId":"(UC[A-Za-z0-9_-]{22})"/) ?? html.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})/) ?? html.match(/"channelId":"(UC[A-Za-z0-9_-]{22})"/);
  return m?.[1] ?? null;
}

/** Link video lẻ → nền tảng + mã video. null = không phải link video được hỗ trợ. */
export function parseVideoUrl(input: string): { platform: 'youtube' | 'tiktok'; nativeId: string; tiktokUser?: string; url: string } | null {
  let u: URL;
  try {
    const v = input.trim();
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  const ID = /^[\w-]{6,20}$/;
  if (host === 'youtu.be') {
    const id = parts[0];
    return id && ID.test(id) ? { platform: 'youtube', nativeId: id, url: `https://www.youtube.com/watch?v=${id}` } : null;
  }
  if (host === 'youtube.com') {
    const id = parts[0] === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(parts[0] ?? '') ? parts[1] : null;
    return id && ID.test(id) ? { platform: 'youtube', nativeId: id, url: parts[0] === 'shorts' ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}` } : null;
  }
  if (host === 'tiktok.com') {
    const i = parts.indexOf('video');
    const id = i >= 1 ? parts[i + 1] : undefined;
    const user = parts[0]?.startsWith('@') ? decodeURIComponent(parts[0]) : undefined;
    return id && /^\d{10,25}$/.test(id) ? { platform: 'tiktok', nativeId: id, tiktokUser: user, url: `https://www.tiktok.com/${user ?? '@_'}/video/${id}` } : null;
  }
  return null;
}
