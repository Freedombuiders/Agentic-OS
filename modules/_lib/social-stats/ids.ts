// Post-id mapping: the id a platform returns when a post is published, the link people share, and the id the
// account listing returns are the same post. These helpers turn one into the other so a post published by KOL
// Studio and the same post seen in the account's own listing are recognised as one.
import type { SocialPlatform } from './types.js';

export function youtubePermalink(videoId: string, short: boolean): string {
  return short ? `https://www.youtube.com/shorts/${videoId}` : `https://www.youtube.com/watch?v=${videoId}`;
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video id of a YouTube link (watch, youtu.be, shorts, embed, live) or of a bare id; null otherwise. */
export function youtubeVideoIdOf(value: string): string | null {
  const v = value.trim();
  if (YT_ID.test(v)) return v;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'music.youtube.com') {
    id = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] ?? null;
  }
  return id && YT_ID.test(id) ? id : null;
}

/** The shortcode of an Instagram post link (/p/, /reel/, /reels/, /tv/), or null. */
export function instagramShortcodeOf(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)instagram\.com$/.test(url.hostname)) return null;
  return url.pathname.match(/^\/(?:[^/]+\/)?(?:p|reels?|tv)\/([A-Za-z0-9_-]+)/)?.[1] ?? null;
}

export interface PostRef {
  externalId: string | null;
  permalink: string;
}

/**
 * Whether two references name the same post of one platform: same platform id, or the same video id / shortcode
 * read from the links (a post published by KOL Studio may have a permalink and no id, or the other way round).
 */
export function samePost(platform: SocialPlatform, a: PostRef, b: PostRef): boolean {
  if (a.externalId && b.externalId && a.externalId === b.externalId) return true;
  if (platform === 'youtube') {
    const ida = a.externalId && YT_ID.test(a.externalId) ? a.externalId : youtubeVideoIdOf(a.permalink);
    const idb = b.externalId && YT_ID.test(b.externalId) ? b.externalId : youtubeVideoIdOf(b.permalink);
    return !!ida && ida === idb;
  }
  const sa = a.permalink ? instagramShortcodeOf(a.permalink) : null;
  const sb = b.permalink ? instagramShortcodeOf(b.permalink) : null;
  return !!sa && sa === sb;
}
