// Ảnh bìa video Dream 100.
// Ảnh của TikTok, Facebook, Instagram là link có chữ ký, hết hạn sau vài ngày (TikTok trả 403), nên thẻ video
// trống dần. Server lưu bản sao ảnh vào data/dream/thumbs ngay khi link còn hạn (sau mỗi lượt quét) và trả ảnh
// qua /api/dream/thumb. Ảnh chưa lưu mà link đã hết hạn thì đọc lại video bằng yt-dlp để lấy link mới.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { ServerContext } from '../context.js';
import { scrapeVideo } from '../scrapers/video.js';
import { defaultYtdlpDeps } from '../scrapers/ytdlp.js';

export interface ThumbDeps {
  /** Tải ảnh; null khi lỗi hoặc không phải ảnh. */
  download: (url: string) => Promise<Buffer | null>;
  /** Đọc lại video để lấy link ảnh bìa mới. */
  freshThumb: (videoUrl: string) => Promise<string | null>;
  now: () => number;
}

const MAX_BYTES = 8 * 1024 * 1024;
/** Lấy lại link thất bại thì nghỉ 6 giờ mới thử lại video đó. */
const RETRY_MS = 6 * 3_600_000;
/** Số lượt đọc lại bằng yt-dlp chạy cùng lúc. */
const REFRESH_CONCURRENCY = 2;

export const defaultThumbDeps = (): ThumbDeps => ({
  download: async (url) => {
    try {
      if (!/^https:\/\//.test(url)) return null;
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(15_000),
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' },
      });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      return buf.length > 0 && buf.length <= MAX_BYTES && sniffImage(buf) ? buf : null;
    } catch {
      return null;
    }
  },
  freshThumb: async (videoUrl) => {
    try {
      const post = await scrapeVideo(videoUrl, defaultYtdlpDeps());
      return post.media.find((m) => m.thumbnail)?.thumbnail ?? null;
    } catch {
      return null;
    }
  },
  now: Date.now,
});

/** Loại ảnh theo byte đầu; null khi không phải ảnh. */
export function sniffImage(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 6 && buf.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp' && /^(avif|avis|heic|heix|mif1)$/.test(buf.toString('ascii', 8, 12))) return 'image/avif';
  return null;
}

interface VideoRow { id: string; url: string; thumbnail: string | null }

export class ThumbCache {
  private inflight = new Map<string, Promise<Buffer | null>>();
  private failedAt = new Map<string, number>();
  /** Link cũ → mã video, để trang còn giữ link cũ (trước khi đổi link mới) vẫn ra ảnh. */
  private oldUrls = new Map<string, string>();
  private refreshing = 0;
  private waiters: (() => void)[] = [];
  private prefetching = false;

  constructor(private ctx: ServerContext, private deps: ThumbDeps = defaultThumbDeps()) {}

  private dir(): string {
    return path.join(this.ctx.dataDir, 'dream', 'thumbs');
  }

  private fileOf(videoId: string): string {
    return path.join(this.dir(), `${createHash('sha1').update(videoId).digest('hex')}.img`);
  }

  private readCached(videoId: string): Buffer | null {
    try {
      return fs.readFileSync(this.fileOf(videoId));
    } catch {
      return null;
    }
  }

  /** Ảnh Radar đối thủ đã lưu trước đây theo link (data/bluewind/thumbs, xem bluewind/showcase.ts cachedThumb). */
  private readLegacy(url: string): Buffer | null {
    try {
      const buf = fs.readFileSync(path.join(this.ctx.dataDir, 'bluewind', 'thumbs', `${createHash('sha1').update(url).digest('hex').slice(0, 20)}.jpg`));
      return sniffImage(buf) ? buf : null;
    } catch {
      return null;
    }
  }

  private save(videoId: string, buf: Buffer): void {
    fs.mkdirSync(this.dir(), { recursive: true });
    const f = this.fileOf(videoId);
    const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, f);
  }

  /** Mã video theo link ảnh đang lưu (hoặc link cũ đã được thay). */
  videoIdForThumb(url: string): string | null {
    const r = this.ctx.db.prepare('SELECT id FROM dream_videos WHERE thumbnail=? LIMIT 1').get(url) as { id: string } | undefined;
    return r?.id ?? this.oldUrls.get(url) ?? null;
  }

  /** Ảnh bìa của video: bản đã lưu, tải từ link đang có, hoặc đọc lại video lấy link mới. */
  get(videoId: string): Promise<Buffer | null> {
    const cached = this.readCached(videoId);
    if (cached) return Promise.resolve(cached);
    let p = this.inflight.get(videoId);
    if (!p) {
      p = this.load(videoId).finally(() => this.inflight.delete(videoId));
      this.inflight.set(videoId, p);
    }
    return p;
  }

  private async load(videoId: string): Promise<Buffer | null> {
    const row = this.ctx.db.prepare('SELECT id, url, thumbnail FROM dream_videos WHERE id=?').get(videoId) as VideoRow | undefined;
    if (!row) return null;
    if (row.thumbnail) {
      const buf = this.readLegacy(row.thumbnail) ?? (await this.deps.download(row.thumbnail));
      if (buf) {
        this.save(videoId, buf);
        return buf;
      }
    }
    const failed = this.failedAt.get(videoId);
    if (failed !== undefined && this.deps.now() - failed < RETRY_MS) return null;
    const fresh = await this.withRefreshSlot(() => this.deps.freshThumb(row.url));
    const buf = fresh && fresh !== row.thumbnail ? await this.deps.download(fresh) : null;
    if (!buf || !fresh) {
      this.failedAt.set(videoId, this.deps.now());
      return null;
    }
    if (row.thumbnail) this.oldUrls.set(row.thumbnail, videoId);
    this.ctx.db.prepare('UPDATE dream_videos SET thumbnail=? WHERE id=?').run(fresh, videoId);
    this.failedAt.delete(videoId);
    this.save(videoId, buf);
    return buf;
  }

  private async withRefreshSlot<T>(fn: () => Promise<T>): Promise<T> {
    while (this.refreshing >= REFRESH_CONCURRENCY) await new Promise<void>((r) => this.waiters.push(r));
    this.refreshing++;
    try {
      return await fn();
    } finally {
      this.refreshing--;
      this.waiters.shift()?.();
    }
  }

  /**
   * Lưu sẵn ảnh của mọi video chưa có bản sao, khi link còn hạn (chạy nền sau lượt quét và lúc server bật).
   * Chỉ tải link đang có, không đọc lại video: link hết hạn để dành cho lúc có người xem.
   */
  async prefetchMissing(concurrency = 4): Promise<number> {
    if (this.prefetching) return 0;
    this.prefetching = true;
    try {
      const rows = this.ctx.db.prepare('SELECT id, thumbnail FROM dream_videos WHERE thumbnail IS NOT NULL ORDER BY captured_at DESC').all() as { id: string; thumbnail: string }[];
      const todo = rows.filter((r) => !fs.existsSync(this.fileOf(r.id)));
      let saved = 0;
      let i = 0;
      const worker = async () => {
        while (i < todo.length) {
          const r = todo[i++]!;
          const buf = this.readLegacy(r.thumbnail) ?? (await this.deps.download(r.thumbnail));
          if (buf) {
            this.save(r.id, buf);
            saved++;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
      return saved;
    } finally {
      this.prefetching = false;
    }
  }
}

const caches = new WeakMap<ServerContext, ThumbCache>();
export function getThumbCache(ctx: ServerContext): ThumbCache {
  let c = caches.get(ctx);
  if (!c) caches.set(ctx, (c = new ThumbCache(ctx)));
  return c;
}
