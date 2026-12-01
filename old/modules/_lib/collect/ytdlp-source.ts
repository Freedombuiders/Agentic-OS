// yt-dlp as a free channel source (TikTok). yt-dlp's TikTok user extractor reads a public profile without a login and
// returns every video's numbers in one flat listing: plays, likes, comments, shares, saves, post time, length.
// Free, so no spend ledger. Titles from the network stay display data (see source.ts).
import { execFile } from 'node:child_process';
import { SourceUnavailableError, type ChannelPlatform, type ChannelSource, type ChannelVideo } from './source.js';
import { num, obj, str } from './parse.js';
import { cover } from './source.js';

export type YtdlpExec = (bin: string, args: string[], opts: { timeoutMs: number; signal?: AbortSignal }) => Promise<string>;

export interface YtdlpSourceOptions {
  /** Path of yt-dlp, or null when it is not installed (asked on every call, so installing it needs no restart). */
  bin: () => string | null;
  /** Platforms the owner chose to read through yt-dlp. */
  platforms: () => readonly ChannelPlatform[];
  exec?: YtdlpExec;
}

const SUPPORTED: readonly ChannelPlatform[] = ['tiktok'];

const defaultExec: YtdlpExec = (bin, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: opts.timeoutMs, maxBuffer: 64 * 1024 * 1024, signal: opts.signal }, (err, stdout, stderr) => {
      if (!err) return resolve(stdout);
      const lines = String(stderr || err.message).split('\n').map((l) => l.trim()).filter(Boolean);
      reject(new Error((lines.find((l) => l.startsWith('ERROR')) ?? lines[0] ?? 'yt-dlp lỗi').slice(0, 300)));
    });
  });

/**
 * Post time hidden in a TikTok/Douyin video id: the top 32 bits of the 64-bit id are the Unix second it was posted
 * (idea from mvanhorn/last30days-skill, MIT). Used only when the listing gave no timestamp; null for anything implausible.
 */
export function tiktokIdTime(id: string): number | null {
  if (!/^\d{15,20}$/.test(id)) return null;
  const sec = Number(BigInt(id) >> 32n);
  // TikTok launched in 2016; nothing can be posted in the future
  return sec > 1_451_606_400 && sec * 1000 <= Date.now() + 86_400_000 ? sec * 1000 : null;
}

/** The flat playlist JSON of a profile → videos, newest first. */
export function mapYtdlpListing(json: unknown, limit: number): ChannelVideo[] {
  const out: ChannelVideo[] = [];
  const entries = obj(json).entries;
  for (const e of Array.isArray(entries) ? entries : []) {
    const v = obj(e);
    const id = str(v.id);
    const url = str(v.webpage_url) ?? str(v.url);
    if (!id || !url || !/^https:\/\//.test(url)) continue;
    const ts = num(v.timestamp);
    out.push({
      nativeId: id,
      url,
      title: str(v.title) ?? str(v.description) ?? null,
      postedAt: ts ? ts * 1000 : tiktokIdTime(id),
      durationS: num(v.duration) ?? null,
      views: num(v.view_count) ?? null,
      likes: num(v.like_count) ?? null,
      comments: num(v.comment_count) ?? null,
      shares: num(v.repost_count) ?? null,
      saves: num(v.save_count) ?? null,
      ...cover(str(v.thumbnail) ?? str(obj((Array.isArray(v.thumbnails) ? v.thumbnails : []).at(-1)).url)),
    });
  }
  return out.sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0)).slice(0, limit);
}

export function createYtdlpSource(o: YtdlpSourceOptions): ChannelSource {
  const exec = o.exec ?? defaultExec;
  return {
    id: 'ytdlp',
    label: 'yt-dlp (miễn phí)',
    paid: false,
    // the owner's choice alone: a missing yt-dlp must say so, never let the scan fall through to a paid source
    supports: (p) => SUPPORTED.includes(p) && o.platforms().includes(p),
    async listRecent(channel, limit, signal) {
      const bin = o.bin();
      if (!bin) throw new SourceUnavailableError('Chưa cài yt-dlp trên máy (brew install yt-dlp). TikTok chờ, không chuyển sang nguồn trả phí.');
      let out: string;
      try {
        // --ignore-config: never pick up the owner's yt-dlp config (cookies, logged-in browser); the scan reads public pages only
        out = await exec(bin, ['--ignore-config', '--no-cookies', '--flat-playlist', '-J', '--no-warnings', '--playlist-end', String(Math.max(1, limit)), '--', channel.url], { timeoutMs: 120_000, signal });
      } catch (e) {
        throw new Error(`yt-dlp không đọc được kênh: ${(e as Error).message}`);
      }
      let json: unknown;
      try {
        json = JSON.parse(out);
      } catch {
        throw new Error('yt-dlp trả dữ liệu không đọc được.');
      }
      return { videos: mapYtdlpListing(json, limit), charge: null };
    },
  };
}
