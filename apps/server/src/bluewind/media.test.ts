// Dựng/QC video bằng ffmpeg thật trên clip thử tự tạo. Bỏ qua nếu máy không có ffmpeg.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BwError } from './errors.js';
import { assembleFinal, extractKeyframe, probe, qcVideo } from './media.js';

const hasFfmpeg = (() => {
  try {
    execFileSync(process.env.AIOS_FFMPEG || 'ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasFfmpeg)('media (ffmpeg)', () => {
  let dir = '';
  const f = (n: string): string => path.join(dir, n);
  const ff = (...args: string[]): void => {
    execFileSync(process.env.AIOS_FFMPEG || 'ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'pipe' });
  };

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-media-'));
    const enc = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest'];
    // Dọc 720x1280 có tiếng, 2 s
    ff('-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '2', ...enc, f('portrait.mp4'));
    // Ngang 1152x768 có tiếng, 2 s
    ff('-f', 'lavfi', '-i', 'testsrc2=size=1152x768:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=330', '-t', '2', ...enc, f('landscape.mp4'));
    // Dọc, không audio, 2 s
    ff('-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f('noaudio.mp4'));
    // Tĩnh hoàn toàn 3 s, có tiếng (dùng kiểm freeze)
    ff('-f', 'lavfi', '-i', 'color=c=black:size=720x1280:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '3', ...enc, f('still.mp4'));
  });
  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('probe đọc đúng thông số', async () => {
    const p = await probe(f('landscape.mp4'));
    expect([p.width, p.height]).toEqual([1152, 768]);
    expect(p.hasAudio).toBe(true);
    expect(p.videoCodec).toBe('h264');
    expect(p.audioCodec).toBe('aac');
    expect(p.durationSec).toBeGreaterThan(1.9);
    expect((await probe(f('noaudio.mp4'))).hasAudio).toBe(false);
  });

  it('extractKeyframe trích khung ở cuối clip', async () => {
    const out = await extractKeyframe(f('portrait.mp4'), f('sub/kf.jpg'));
    expect(fs.statSync(out).size).toBeGreaterThan(1000);
    const out2 = await extractKeyframe(f('portrait.mp4'), f('kf2.jpg'), { atSec: 0.5 });
    expect(fs.existsSync(out2)).toBe(true);
  });

  it('assembleFinal: nối 3 clip (dọc, ngang, không audio) ra đúng 720x1280, có tiếng', async () => {
    const r = await assembleFinal({ clips: [f('portrait.mp4'), f('landscape.mp4'), f('noaudio.mp4')], trimSec: 1, outFile: f('out/final.mp4') });
    expect(r.file).toBe(f('out/final.mp4'));
    expect(r.durationSec).toBeGreaterThan(2.8);
    expect(r.durationSec).toBeLessThan(3.3);
    const p = await probe(r.file);
    expect([p.width, p.height]).toEqual([720, 1280]);
    expect(p.videoCodec).toBe('h264');
    expect(p.audioCodec).toBe('aac');
  });

  it('assembleFinal: lastClipSec và clip ngắn hơn trimSec giữ nguyên', async () => {
    const r = await assembleFinal({ clips: [f('portrait.mp4'), f('landscape.mp4')], trimSec: 5, lastClipSec: 0.5, outFile: f('out/last.mp4') });
    // clip 1 chỉ dài 2 s (< trimSec) giữ nguyên + clip cuối 0,5 s
    expect(r.durationSec).toBeGreaterThan(2.3);
    expect(r.durationSec).toBeLessThan(2.8);
  });

  it('assembleFinal: tăng tốc 1,1 lần rút ngắn thời lượng và vẫn có tiếng', async () => {
    const r = await assembleFinal({ clips: [f('portrait.mp4'), f('landscape.mp4')], trimSec: 2, speed: 1.1, outFile: f('out/fast.mp4') });
    expect(r.durationSec).toBeGreaterThan(3.4);
    expect(r.durationSec).toBeLessThan(3.8);
    expect((await probe(r.file)).hasAudio).toBe(true);
  });

  it('assembleFinal: kiểm đầu vào', async () => {
    await expect(assembleFinal({ clips: [], outFile: f('out/x.mp4') })).rejects.toBeInstanceOf(BwError);
    await expect(assembleFinal({ clips: [f('khong-co.mp4')], outFile: f('out/x.mp4') })).rejects.toMatchObject({ status: 400 });
    await expect(assembleFinal({ clips: [f('portrait.mp4')], speed: 1.5, outFile: f('out/x.mp4') })).rejects.toMatchObject({ status: 400 });
  });

  it('lỗi ffmpeg thành BwError 502', async () => {
    fs.writeFileSync(f('bad.mp4'), 'not a video');
    await expect(probe(f('bad.mp4'))).rejects.toMatchObject({ status: 502 });
    await expect(probe(f('portrait.mp4'), { ffprobe: '/khong/co/ffprobe' })).rejects.toMatchObject({ status: 502 });
  });

  it('qcVideo: file hợp lệ với minSec/maxSec nhỏ thì ok, có khung đã trích', async () => {
    const final = await assembleFinal({ clips: [f('portrait.mp4'), f('landscape.mp4'), f('noaudio.mp4')], trimSec: 1.5, outFile: f('out/qc-src.mp4') });
    // Mỗi clip dài 2 s: nội dung có chuyển động nên không đứng hình.
    const rep = await qcVideo({ file: final.file, outDir: f('qc'), sceneStartSecs: [0, 1.5, 3], minSec: 3, maxSec: 6 });
    const bad = rep.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`);
    // Clip thứ 3 không có audio nhưng đã được chèn im lặng, nên vẫn có luồng tiếng; âm lượng có thể thấp, chỉ kiểm các check cứng.
    expect(rep.width).toBe(720);
    expect(rep.height).toBe(1280);
    expect(rep.hasAudio).toBe(true);
    expect(rep.freezes).toEqual([]);
    for (const id of ['duration', 'size', 'audio', 'codec', 'freeze', 'visual']) {
      expect(rep.checks.find((c) => c.id === id)?.ok, `${id} (${bad.join(' | ')})`).toBe(true);
    }
    expect(rep.checks.find((c) => c.id === 'loudness')).toBeDefined();
    expect(rep.frames.length).toBeGreaterThan(5);
    expect(rep.frames.length).toBeLessThanOrEqual(24);
    for (const fr of rep.frames) {
      expect(path.basename(fr.file)).toMatch(/^qc-[\d.]+\.jpg$/);
      expect(fs.existsSync(fr.file)).toBe(true);
    }
    expect(rep.meanDb).not.toBeNull();
    expect(new Date(rep.createdAt).toString()).not.toBe('Invalid Date');
  });

  it('qcVideo: thời lượng ngoài khoảng thì check duration sai', async () => {
    const rep = await qcVideo({ file: f('portrait.mp4'), outDir: f('qc2'), minSec: 40, maxSec: 60 });
    expect(rep.checks.find((c) => c.id === 'duration')?.ok).toBe(false);
    expect(rep.ok).toBe(false);
  });

  it('qcVideo: phát hiện đứng hình', async () => {
    const rep = await qcVideo({ file: f('still.mp4'), outDir: f('qc3'), minSec: 2, maxSec: 6 });
    expect(rep.freezes.length).toBeGreaterThan(0);
    expect(rep.freezes[0]?.duration).toBeGreaterThanOrEqual(0.8);
    expect(rep.checks.find((c) => c.id === 'freeze')?.ok).toBe(false);
    expect(rep.ok).toBe(false);
  });

  it('qcVideo: không có audio thì check audio sai và ghi cảnh báo âm lượng', async () => {
    const rep = await qcVideo({ file: f('noaudio.mp4'), outDir: f('qc4'), minSec: 1, maxSec: 5 });
    expect(rep.hasAudio).toBe(false);
    expect(rep.checks.find((c) => c.id === 'audio')?.ok).toBe(false);
    expect(rep.checks.find((c) => c.id === 'loudness')?.detail).toMatch(/Cảnh báo/);
    expect(rep.meanDb).toBeNull();
  });
});
