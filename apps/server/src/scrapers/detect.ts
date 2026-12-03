// Nhận ra nền tảng và loại link (kênh hay video lẻ) từ một đường link.
import type { ScraperPlatform } from './types.js';

function hostOf(url: string): { host: string; parts: string[]; u: URL } | null {
  try {
    const u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
    return { host: u.hostname.toLowerCase().replace(/^(www|m|mobile|vm|music|web|mbasic|in)\./, ''), parts: u.pathname.split('/').filter(Boolean), u };
  } catch {
    return null;
  }
}

/** Nền tảng của link; null nếu không nhận ra. */
export function detectPlatform(url: string): ScraperPlatform | null {
  const h = hostOf(url);
  if (!h) return null;
  if (h.host === 'youtube.com' || h.host === 'youtu.be') return 'youtube';
  if (h.host === 'tiktok.com') return 'tiktok';
  if (h.host === 'instagram.com') return 'instagram';
  if (h.host === 'facebook.com' || h.host === 'fb.com' || h.host === 'fb.watch') return 'facebook';
  if (h.host === 'linkedin.com') return 'linkedin';
  return null;
}

/** Link một video/bài lẻ → nền tảng + mã; null nếu là link kênh hoặc lạ. */
export function parsePostLink(url: string): { platform: ScraperPlatform; nativeId: string; url: string; user?: string } | null {
  const h = hostOf(url);
  const platform = detectPlatform(url);
  if (!h || !platform) return null;
  const { parts, u } = h;
  const ID = /^[\w-]{6,20}$/;
  if (platform === 'youtube') {
    if (h.host === 'youtu.be') return parts[0] && ID.test(parts[0]) ? { platform, nativeId: parts[0], url: `https://www.youtube.com/watch?v=${parts[0]}` } : null;
    const id = parts[0] === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(parts[0] ?? '') ? parts[1] : null;
    return id && ID.test(id) ? { platform, nativeId: id, url: parts[0] === 'shorts' ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}` } : null;
  }
  if (platform === 'tiktok') {
    const i = parts.indexOf('video');
    const id = i >= 1 ? parts[i + 1] : undefined;
    const user = parts[0]?.startsWith('@') ? decodeURIComponent(parts[0]) : undefined;
    return id && /^\d{10,25}$/.test(id) ? { platform, nativeId: id, user, url: `https://www.tiktok.com/${user ?? '@_'}/video/${id}` } : null;
  }
  if (platform === 'instagram') {
    const i = parts.findIndex((p) => ['p', 'reel', 'reels', 'tv'].includes(p));
    const code = i >= 0 ? parts[i + 1] : undefined;
    return code && /^[\w-]{5,20}$/.test(code) ? { platform, nativeId: code, url: `https://www.instagram.com/${parts[i] === 'p' ? 'p' : 'reel'}/${code}/` } : null;
  }
  if (platform === 'facebook') {
    if (h.host === 'fb.watch') return parts[0] ? { platform, nativeId: parts[0], url: u.toString() } : null;
    const reel = parts[0] === 'reel' ? parts[1] : null;
    const watch = parts[0] === 'watch' ? u.searchParams.get('v') : null;
    const vi = parts.indexOf('videos');
    const vid = vi >= 0 ? parts.slice(vi + 1).find((p) => /^\d{6,}$/.test(p)) : null;
    const id = [reel, watch, vid].find((x) => x && /^\d{6,}$/.test(x));
    if (!id) return null;
    return { platform, nativeId: id, user: vi > 0 ? parts[0] : undefined, url: reel ? `https://www.facebook.com/reel/${id}` : watch ? `https://www.facebook.com/watch/?v=${id}` : u.toString().split('?')[0]! };
  }
  // linkedin
  const m = /activity[-:](\d{15,20})/.exec(u.pathname + u.search);
  if (!m || !(parts[0] === 'posts' || parts[0] === 'feed')) return null;
  const slug = parts[0] === 'posts' ? parts[1]?.split('_')[0] : undefined;
  return { platform, nativeId: m[1]!, user: slug, url: parts[0] === 'posts' ? u.toString().split('?')[0]! : `https://www.linkedin.com/feed/update/urn:li:activity:${m[1]}/` };
}
