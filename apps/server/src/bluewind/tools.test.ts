// Công cụ MCP phòng Bluewind: chạy trọn công thức (tạo video → kịch bản → prompt → clip → nối → QC) với ffmpeg thật.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { seedBluewind } from './seed.js';
import { BLUEWIND_TOOLS } from './tools.js';

let tmp: string;
let ctx: ServerContext;
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const call = async (name: string, args: unknown = {}) => {
  const t = BLUEWIND_TOOLS.find((x) => x.name === name);
  if (!t) throw new Error(`thiếu tool ${name}`);
  return (await t.run(ctx, t.schema.parse(args) as never)) as Record<string, any>;
};

function makeClip(file: string, sec: number, color: string): void {
  execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', `testsrc2=size=720x1280:rate=30:duration=${sec}`, '-f', 'lavfi', '-i', `sine=frequency=440:duration=${sec}`, '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', file], { stdio: 'ignore' });
  void color;
}

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-bw-tools-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  if (hasFfmpeg) {
    // ảnh seed giả (seed lấy ở <dataDir>/bluewind/seed/photos/image1..9.jpg)
    const seedDir = path.join(tmp, 'bluewind', 'seed', 'photos');
    fs.mkdirSync(seedDir, { recursive: true });
    for (let i = 1; i <= 9; i++) execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=white:s=64x64', '-frames:v', '1', path.join(seedDir, `image${i}.jpg`)], { stdio: 'ignore' });
  }
  seedBluewind(ctx);
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('bluewind tools', () => {
  it('tên công cụ duy nhất và đều bắt đầu bằng bluewind_', () => {
    const names = BLUEWIND_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((n) => n.startsWith('bluewind_'))).toBe(true);
  });

  it('bluewind_guide: luật, 10 concept, sản phẩm kèm số mâu thuẫn chưa xử lý', async () => {
    const g = await call('bluewind_guide');
    expect(g.section).toBe('bluewind');
    expect(g.concepts).toHaveLength(10);
    expect(g.rules.length).toBeGreaterThan(5);
    const gt = g.products.find((p: any) => p.slug === 'german-trainer');
    expect(gt.openConflicts).toBe(4);
    expect(g.skill.file).toMatch(/SKILL\.md$/);
  });

  it('bluewind_product_get: khối lock từng màu + ảnh thật + cảnh báo draft', async () => {
    const p = await call('bluewind_product_get', { productId: 'german-trainer', colorId: 'be' });
    expect(p.colors).toHaveLength(1);
    expect(p.colors[0].lock).toContain('BEIGE colorway');
    expect(p.colors[0].lock).not.toContain('{{COLORWAY}}');
    expect(p.colors[0].photos.some((x: any) => x.role === 'hero')).toBe(true);
    expect(p.warnings.join(' ')).toMatch(/chưa xác nhận/);
    expect(p.warnings.join(' ')).toMatch(/Bảo hành CHƯA xác nhận/);
    // compavo chưa có khối lock và ảnh: bot phải được báo không tạo video AI
    const c = await call('bluewind_product_get', { productId: 'compavo' });
    expect(c.warnings.join(' ')).toMatch(/Chưa có khối khoá/);
    expect(c.warnings.join(' ')).toMatch(/Chưa có ảnh thật/);
  });

  it('bluewind_lint: bắt "giày độn đế" và giá sai theo khoá sản phẩm', async () => {
    const bad = await call('bluewind_lint', { text: 'Giày độn đế êm nhất, chỉ 499.000đ', productId: 'german-trainer' });
    expect(bad.ok).toBe(false);
    const rules = bad.issues.map((i: any) => i.rule);
    expect(rules).toContain('khong-do-de');
    expect(rules).toContain('gia-sai');
    const ok = await call('bluewind_lint', { text: 'Đế khoảng bốn phân, tôn dáng khoảng ba phân. Sáu trăm chín mươi chín nghìn.', productId: 'german-trainer' });
    expect(ok.ok).toBe(true);
  });

  it('script_save từ chối cảnh sai concept/thiếu cảnh; prompt_build cần kịch bản trước', async () => {
    const v = await call('bluewind_video_create', { title: 'K11 thử', productId: 'german-trainer', colorId: 'be', conceptId: 'K7', voiceMode: 'direct' });
    expect(v.status).toBe('brief');
    expect(v.next).toMatch(/kịch bản/i);
    await expect(call('bluewind_prompt_build', { videoId: v.id, sceneN: 1 })).rejects.toThrow(/chưa có cảnh 1/);
    await expect(call('bluewind_video_create', { title: 'x', productId: 'german-trainer', colorId: 'khong-co', conceptId: 'K1', voiceMode: 'direct' })).rejects.toThrow();
  });

  it.skipIf(!hasFfmpeg)('chạy trọn: kịch bản → prompt → clip → keyframe → nối → QC', async () => {
    const v = await call('bluewind_video_create', { title: 'K7 Be before/after', productId: 'german-trainer', colorId: 'be', conceptId: 'K7', voiceMode: 'direct' });
    const scenes = [
      { n: 1, durationSec: 10, line: 'Mình cao một mét năm lăm, thử đứng cạnh thước đo xem đôi giày này đổi được gì.', action: 'Full-body locked-off shot of a young Vietnamese woman beside a door frame with a height ruler, putting on the shoes.', photoRole: 'hero' },
      { n: 2, durationSec: 10, line: 'Đế khoảng bốn phân, tôn dáng khoảng ba phân, nhìn gọn chân hơn mà không phải đi cao gót.', action: 'Close-up slow pan from toe to heel of the real shoe in hand.' },
      { n: 3, durationSec: 4, line: 'German Trainer Bluewind, sáu trăm chín mươi chín nghìn, size ba lăm đến bốn mươi. Chưa chắc size cứ nhắn shop tư vấn.', action: 'Packshot of the real product photo on a clean cream background.' },
    ];
    const saved = await call('bluewind_script_save', { videoId: v.id, scenes });
    expect(saved.lint.issues.filter((i: any) => i.severity === 'error')).toEqual([]);
    expect(saved.video.status).toBe('script');
    expect(saved.video.scenes[1].startSec).toBe(9.5);

    const p1 = await call('bluewind_prompt_build', { videoId: v.id, sceneN: 1 });
    expect(p1.prompt).toContain('BEIGE colorway');
    expect(p1.prompt).toContain('No text, no captions');
    expect(p1.prompt).toContain('saying exactly');
    expect(p1.firstFramePath).toMatch(/be-hero-/);
    expect(fs.existsSync(p1.firstFramePath)).toBe(true);

    // chưa có keyframe clip 1 thì cảnh 2 phải được cảnh báo
    const p2early = await call('bluewind_prompt_build', { videoId: v.id, sceneN: 2 });
    expect(p2early.notes.join(' ')).toMatch(/keyframe/i);

    const dir = path.join(tmp, 'flow-out');
    fs.mkdirSync(dir, { recursive: true });
    const files = [1, 2, 3].map((n) => path.join(dir, `scene-0${n}.mp4`));
    files.forEach((f, i) => makeClip(f, i === 2 ? 2 : 3, ''));

    await expect(call('bluewind_clip_report', { videoId: v.id, n: 1, status: 'done', file: path.join(dir, 'khong-co.mp4') })).rejects.toThrow(/file clip/);
    const r1 = await call('bluewind_clip_report', { videoId: v.id, n: 1, status: 'done', file: files[0] });
    expect(r1.clips[0].keyframe).toMatch(/clip-1\.jpg$/);
    expect(fs.existsSync(r1.clips[0].keyframe)).toBe(true);
    const p2 = await call('bluewind_prompt_build', { videoId: v.id, sceneN: 2 });
    expect(p2.firstFramePath).toBe(r1.clips[0].keyframe);

    await expect(call('bluewind_assemble', { videoId: v.id })).rejects.toThrow(/Cảnh 2 chưa có clip/);
    await call('bluewind_clip_report', { videoId: v.id, n: 2, status: 'done', file: files[1] });
    await call('bluewind_clip_report', { videoId: v.id, n: 3, status: 'done', file: files[2] });

    const asm = await call('bluewind_assemble', { videoId: v.id });
    expect(fs.existsSync(asm.finalFile)).toBe(true);
    expect(asm.durationSec).toBeGreaterThan(7);
    expect(asm.video.status).toBe('edit');

    const qc = await call('bluewind_qc', { videoId: v.id });
    // video thử chỉ ~8 s nên check thời lượng 40–60 s phải KHÔNG đạt, các check kỹ thuật còn lại đạt
    const byId = Object.fromEntries(qc.checks.map((c: any) => [c.id, c.ok]));
    expect(byId.duration).toBe(false);
    expect(byId.size).toBe(true);
    expect(byId.audio).toBe(true);
    expect(qc.ok).toBe(false);
    expect(qc.frames.length).toBeGreaterThanOrEqual(3);
    expect(fs.existsSync(qc.frames[0].file)).toBe(true);
    const after = await call('bluewind_video_get', { videoId: v.id });
    expect(after.status).toBe('qc');
    expect(after.qc.ok).toBe(false);
  }, 60_000);
});
