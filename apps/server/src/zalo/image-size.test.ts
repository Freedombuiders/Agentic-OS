import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { imageSize } from './image-size.js';

const png = (w: number, h: number) => {
  const b = Buffer.alloc(33);
  b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
};
const jpeg = (w: number, h: number) =>
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 0, 0, 0, 0, 0, 0]);

describe('imageSize', () => {
  it('PNG, JPEG, GIF', () => {
    expect(imageSize(png(1200, 630))).toEqual({ width: 1200, height: 630 });
    expect(imageSize(jpeg(4032, 3024))).toEqual({ width: 4032, height: 3024 });
    const gif = Buffer.from('GIF89a\x40\x01\xf0\x00\x00\x00', 'latin1');
    expect(imageSize(gif)).toEqual({ width: 320, height: 240 });
  });
  it('không phải ảnh hoặc hỏng -> null', () => {
    expect(imageSize(Buffer.from('%PDF-1.7 hello'))).toBeNull();
    expect(imageSize(Buffer.from([0xff, 0xd8, 0xff]))).toBeNull();
  });
  it('ảnh bìa sản phẩm thật trong repo (nếu có)', () => {
    const dir = path.resolve(import.meta.dirname, '../products/seed');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)) : [];
    for (const f of files) expect(imageSize(fs.readFileSync(path.join(dir, f))), f).not.toBeNull();
  });
});
