// [BW] Thư viện video, KOL AI, kịch bản làm lại: đọc/ghi file trong data/, chặn đường dẫn ra ngoài.
import fs from 'node:fs';
import { BRAIN_PATHS } from '@aios/shared';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';
import { addToLibrary, listKols, listLibrary, listRemakes, proposeRemake, radar, resolveMedia, updateRemake } from './showcase.js';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
function setup(): ServerContext {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-show-'));
  tmp.push(dir);
  return { db: openDb(':memory:'), dataDir: dir, log: () => {} };
}
const write = (f: string, s = 'x') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

describe('Bluewind showcase', () => {
  it('thư viện đọc *.meta.json, bỏ thư mục _, bỏ meta trỏ tới file không có', () => {
    const ctx = setup();
    const v = path.join(ctx.dataDir, 'videos', 'lo-1');
    write(path.join(v, 'a.mp4'));
    write(path.join(v, 'a.srt'));
    write(path.join(v, 'a.meta.json'), JSON.stringify({ title: 'A', file: 'a.mp4', srt: 'a.srt', date: '2026-12-08' }));
    write(path.join(v, 'b.meta.json'), JSON.stringify({ title: 'B', file: 'b.mp4' }));
    write(path.join(ctx.dataDir, 'videos', '_tools', 'meta.json'), JSON.stringify({ title: 'X', file: 'x.mp4' }));
    const items = listLibrary(ctx);
    expect(items.map((i) => i.title)).toEqual(['A']);
    expect(items[0]).toMatchObject({ file: 'videos/lo-1/a.mp4', srt: 'videos/lo-1/a.srt', fileNosub: null });
  });

  it('bot thêm video: chỉ nhận file trong data/videos', () => {
    const ctx = setup();
    const f = path.join(ctx.dataDir, 'videos', 'k', 'r.mp4');
    write(f);
    const it1 = addToLibrary(ctx, { fileAbs: f, title: 'Review', kol: 'kim-ly' });
    expect(it1.kol).toBe('kim-ly');
    expect(fs.existsSync(path.join(path.dirname(f), 'r.meta.json'))).toBe(true);
    const out = path.join(ctx.dataDir, 'khac.mp4');
    write(out);
    expect(() => addToLibrary(ctx, { fileAbs: out, title: 'x' })).toThrow();
  });

  it('media chặn ../ và đuôi lạ', () => {
    const ctx = setup();
    write(path.join(ctx.dataDir, 'videos', 'a.mp4'));
    write(path.join(ctx.dataDir, 'aios.db'));
    expect(resolveMedia(ctx, 'videos/a.mp4').contentType).toBe('video/mp4');
    expect(() => resolveMedia(ctx, 'videos/../aios.db')).toThrow();
    expect(() => resolveMedia(ctx, '../etc/passwd')).toThrow();
  });

  it('KOL: ảnh thiếu bị bỏ khỏi danh sách nhưng vẫn có trong planned', () => {
    const ctx = setup();
    const d = path.join(ctx.dataDir, 'brain-os', BRAIN_PATHS.kol, 'kim-ly');
    write(path.join(d, 'portrait.jpg'));
    write(path.join(d, 'kol.json'), JSON.stringify({ name: 'Kim Ly', portrait: 'portrait.jpg', angles: [{ file: 'a.jpg', label: 'Chính diện' }] }));
    const [k] = listKols(ctx);
    expect(k).toMatchObject({ id: 'kim-ly', portrait: `brain-os/${BRAIN_PATHS.kol}/kim-ly/portrait.jpg`, angles: [] });
    expect(k!.planned?.angles).toHaveLength(1);
  });

  it('kịch bản làm lại: một video nguồn một kịch bản, đổi trạng thái, radar đếm chờ duyệt', () => {
    const ctx = setup();
    const src = { url: 'https://www.tiktok.com/@a/video/1', title: 't', channel: 'a' };
    const r = proposeRemake(ctx, { source: src, whyWin: 'hook mạnh, nhịp nhanh', concept: 'c', hook: 'h', script: 'kịch bản đủ dài để qua kiểm tra độ dài tối thiểu' });
    expect(r.status).toBe('de-xuat');
    expect(() => proposeRemake(ctx, { source: src, whyWin: 'x', concept: 'c', hook: 'h', script: 's' })).toThrow();
    expect(radar(ctx).counts.remakes).toBe(1);
    updateRemake(ctx, r.id, { status: 'da-duyet', note: undefined });
    expect(listRemakes(ctx)[0]).toMatchObject({ status: 'da-duyet' });
    expect(radar(ctx).counts).toMatchObject({ remakes: 0, approved: 1 });
  });
});
