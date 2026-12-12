import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { ThumbCache, sniffImage, type ThumbDeps } from './thumbs.js';

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

function setup(over: Partial<ThumbDeps> = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbs-'));
  dirs.push(dataDir);
  const ctx = { db: openDb(':memory:'), dataDir, log: () => {} };
  ctx.db.prepare("INSERT INTO dream_channels (id, platform, handle, name, url) VALUES ('tiktok:@a','tiktok','@a','A','https://www.tiktok.com/@a')").run();
  ctx.db.prepare("INSERT INTO dream_videos (id, channel_id, title, url, thumbnail, captured_at, platform) VALUES ('tiktok:1','tiktok:@a','t','https://www.tiktok.com/@a/video/1','https://cdn/old.jpg',1,'tiktok')").run();
  const calls = { download: [] as string[], fresh: 0 };
  const deps: ThumbDeps = {
    download: async (u) => { calls.download.push(u); return u === 'https://cdn/new.jpg' ? JPG : null; },
    freshThumb: async () => { calls.fresh++; return 'https://cdn/new.jpg'; },
    now: () => 1000,
    ...over,
  };
  return { ctx, cache: new ThumbCache(ctx, deps), calls };
}

describe('ThumbCache', () => {
  it('link cũ hết hạn: đọc lại video lấy link mới, lưu ảnh, cập nhật DB', async () => {
    const { ctx, cache, calls } = setup();
    expect(await cache.get('tiktok:1')).toEqual(JPG);
    expect(calls.fresh).toBe(1);
    expect((ctx.db.prepare("SELECT thumbnail FROM dream_videos WHERE id='tiktok:1'").get() as { thumbnail: string }).thumbnail).toBe('https://cdn/new.jpg');
    // lần sau lấy từ bản lưu, không gọi mạng
    expect(await cache.get('tiktok:1')).toEqual(JPG);
    expect(calls.download).toEqual(['https://cdn/old.jpg', 'https://cdn/new.jpg']);
    // trang còn giữ link cũ vẫn ra đúng video
    expect(cache.videoIdForThumb('https://cdn/old.jpg')).toBe('tiktok:1');
    expect(cache.videoIdForThumb('https://cdn/new.jpg')).toBe('tiktok:1');
  });

  it('lấy link mới thất bại thì nghỉ, không đọc lại liên tục', async () => {
    let fresh = 0;
    const { cache } = setup({ freshThumb: async () => { fresh++; return null; } });
    expect(await cache.get('tiktok:1')).toBeNull();
    expect(await cache.get('tiktok:1')).toBeNull();
    expect(fresh).toBe(1);
  });

  it('dùng lại ảnh Radar đã lưu theo link và lưu sẵn khi prefetch', async () => {
    const { ctx, cache, calls } = setup({ download: async () => null });
    const legacy = path.join(ctx.dataDir, 'bluewind', 'thumbs');
    fs.mkdirSync(legacy, { recursive: true });
    const { createHash } = await import('node:crypto');
    fs.writeFileSync(path.join(legacy, `${createHash('sha1').update('https://cdn/old.jpg').digest('hex').slice(0, 20)}.jpg`), JPG);
    expect(await cache.prefetchMissing()).toBe(1);
    expect(await cache.get('tiktok:1')).toEqual(JPG);
    expect(calls.fresh).toBe(0);
  });

  it('nhận dạng ảnh theo byte đầu', () => {
    expect(sniffImage(JPG)).toBe('image/jpeg');
    expect(sniffImage(Buffer.from('<html>'))).toBeNull();
  });
});
