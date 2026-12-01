// YouTube channels without an API key: find the channel id, read the public RSS feed (15 latest videos with views).
// Shared by Radar and Dream 100; the id helpers moved here from modules/radar/server/collectors/sources.ts.
import { parseFeed } from './parse.js';

const YT_ID = /^UC[A-Za-z0-9_-]{22}$/;

/**
 * The owner may paste a channel id, an @handle or any channel link. Returns the id when the input already
 * holds one, else the page url to read it from, else null.
 */
export function parseYoutubeChannelInput(input: string): { id: string } | { pageUrl: string } | null {
  const v = input.trim();
  if (!v) return null;
  if (YT_ID.test(v)) return { id: v };
  const inUrl = v.match(/\/channel\/(UC[A-Za-z0-9_-]{22})/);
  if (inUrl) return { id: inUrl[1] };
  if (/^@[\w.-]+$/.test(v)) return { pageUrl: `https://www.youtube.com/${v}` };
  if (/^(https?:\/\/)?(www\.|m\.)?youtube\.com\/(@[\w.-]+|c\/[\w.-]+|user\/[\w.-]+)/i.test(v)) {
    return { pageUrl: v.startsWith('http') ? v : `https://${v}` };
  }
  return null;
}

/** Channel id read from a channel page ("externalId" or the canonical link). */
export function youtubeIdFromPage(html: string): string | null {
  const m = html.match(/"externalId":"(UC[A-Za-z0-9_-]{22})"/) ?? html.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})/);
  return m ? m[1] : null;
}

/** The channel id of a link, @handle or id; reads the channel page when the input holds no id. */
export async function resolveYoutubeChannelId(input: string, f: typeof fetch = fetch, signal?: AbortSignal): Promise<string | null> {
  const parsed = parseYoutubeChannelInput(input);
  if (!parsed) return null;
  if ('id' in parsed) return parsed.id;
  // A browser user agent: YouTube serves a consent page to unknown agents.
  const res = await f(parsed.pageUrl, {
    signal,
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', 'Accept-Language': 'en-US' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return youtubeIdFromPage(await res.text());
}

export interface FeedVideo {
  nativeId: string;
  url: string;
  title: string;
  postedAt: number | null;
  views: number | null;
  likes: number | null;
  thumbnail: string | null;
}

/** The feed's videos: id, link, publish time, views and likes (YouTube's media:statistics / starRating). */
export function parseYoutubeFeed(xml: string): FeedVideo[] {
  const entries = parseFeed(xml);
  const blocks = [...xml.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi)].map((m) => m[1]);
  return entries.map((e, i) => {
    const b = blocks[i] ?? '';
    const id = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(b)?.[1]?.trim() ?? /[?&]v=([\w-]{6,})/.exec(e.link)?.[1] ?? /shorts\/([\w-]{6,})/.exec(e.link)?.[1] ?? e.link;
    const likes = /<media:starRating[^>]*\scount=["'](\d+)["']/i.exec(b);
    const posted = e.published ? Date.parse(e.published) : NaN;
    return {
      nativeId: id,
      url: e.link,
      title: e.title,
      postedAt: Number.isFinite(posted) ? posted : null,
      views: typeof e.views === 'number' ? e.views : null,
      likes: likes ? Number(likes[1]) : null,
      thumbnail: /<media:thumbnail[^>]*\surl=["'](https:\/\/[^"'\s<>]+)["']/i.exec(b)?.[1] ?? null,
    };
  }).filter((v) => v.url);
}
