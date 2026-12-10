// Lenxy SMP — lưu file ảnh sản phẩm/dịch vụ trên đĩa máy chạy AIOS: data/spa-media/<uuid>.<đuôi>.
// Tên file do server sinh; loại ảnh nhận theo byte đầu file (không tin Content-Type của trình duyệt).
// Khi lên cloud thay bằng BlobStore S3 (docs/lenxy-smp/11-backend-postgres-s3.md mục BlobStore); bảng giữ nguyên.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { SpaStoredImage } from './images.js';

export const MEDIA_FILE_RE = /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;
const EXT_MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

/** Thư mục ảnh. 'spa-media' = ảnh sản phẩm/dịch vụ; 'spa-session-media' = ảnh khách trong báo cáo buổi (quyền xem khác). */
export type SpaMediaDir = 'spa-media' | 'spa-session-media';
export const mediaDir = (dataDir: string, sub: SpaMediaDir = 'spa-media'): string => path.join(dataDir, sub);

/** Nhận diện ảnh theo chữ ký đầu file và đọc kích thước nếu đọc được. null = không phải ảnh được nhận. */
export function sniffImage(b: Uint8Array): { ext: string; mime: string; width: number | null; height: number | null } | null {
  const u16be = (i: number) => (b[i]! << 8) | b[i + 1]!;
  const u16le = (i: number) => b[i]! | (b[i + 1]! << 8);
  const u24le = (i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
  const u32be = (i: number) => ((b[i]! << 24) >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!;
  if (b.length < 12) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
    return { ext: 'png', mime: EXT_MIME.png!, width: b.length >= 24 ? u32be(16) : null, height: b.length >= 24 ? u32be(20) : null };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38)
    return { ext: 'gif', mime: EXT_MIME.gif!, width: u16le(6), height: u16le(8) };
  if (String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') {
    const chunk = String.fromCharCode(...b.subarray(12, 16));
    let width: number | null = null;
    let height: number | null = null;
    if (chunk === 'VP8X' && b.length >= 30) {
      width = u24le(24) + 1;
      height = u24le(27) + 1;
    } else if (chunk === 'VP8 ' && b.length >= 30) {
      width = u16le(26) & 0x3fff;
      height = u16le(28) & 0x3fff;
    } else if (chunk === 'VP8L' && b.length >= 25) {
      const v = b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24);
      width = (v & 0x3fff) + 1;
      height = ((v >> 14) & 0x3fff) + 1;
    }
    return { ext: 'webp', mime: EXT_MIME.webp!, width, height };
  }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    // Tìm khung SOF (C0–CF trừ C4, C8, CC) để lấy kích thước.
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const m = b[i + 1]!;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
        return { ext: 'jpg', mime: EXT_MIME.jpg!, height: u16be(i + 5), width: u16be(i + 7) };
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
        i += 2;
        continue;
      }
      i += 2 + u16be(i + 2);
    }
    return { ext: 'jpg', mime: EXT_MIME.jpg!, width: null, height: null };
  }
  return null;
}

/** Ghi một ảnh xuống đĩa; trả bản ghi để đưa vào bảng. */
export function saveImage(dataDir: string, bytes: Uint8Array, sub: SpaMediaDir = 'spa-media'): SpaStoredImage | null {
  const kind = sniffImage(bytes);
  if (!kind) return null;
  const dir = mediaDir(dataDir, sub);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${randomUUID()}.${kind.ext}`;
  fs.writeFileSync(path.join(dir, file), bytes);
  return { file, mime: kind.mime, size_bytes: bytes.length, width: kind.width, height: kind.height };
}

export function removeImageFile(dataDir: string, file: string, sub: SpaMediaDir = 'spa-media'): void {
  if (!MEDIA_FILE_RE.test(file)) return;
  fs.rmSync(path.join(mediaDir(dataDir, sub), file), { force: true });
}

export function readImageFile(dataDir: string, file: string, sub: SpaMediaDir = 'spa-media'): { bytes: Uint8Array; mime: string } | null {
  if (!MEDIA_FILE_RE.test(file)) return null;
  const p = path.join(mediaDir(dataDir, sub), file);
  if (!fs.existsSync(p)) return null;
  return { bytes: new Uint8Array(fs.readFileSync(p)), mime: EXT_MIME[file.split('.').pop()!] ?? 'application/octet-stream' };
}
