// Tải clip lên cho Edit video (và ảnh/clip đầu vào của mẫu Flow): ghi thẳng ra đĩa theo luồng (clip có thể vài GB), không giữ trong bộ nhớ.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { StudioUpload } from '@aios/shared';
import { StudioError } from './errors.js';

export const UPLOAD_EXTS = ['.mp4', '.mov', '.m4v', '.webm', '.mkv'];
export const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.heic'];
export const MAX_UPLOAD_BYTES = 4 * 1024 ** 3;
export const MAX_IMAGE_BYTES = 40 * 1024 ** 2;

export function safeName(raw: string): string {
  const base = path.basename(raw.replace(/\\/g, '/')).normalize('NFC');
  const ext = path.extname(base).toLowerCase();
  const stem = base.slice(0, base.length - path.extname(base).length).replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[.-]+|-+$/g, '').slice(0, 80) || 'clip';
  return `${stem}${ext}`;
}

export async function saveUpload(dataDir: string, name: string, body: ReadableStream<Uint8Array> | null, maxBytes = MAX_UPLOAD_BYTES, exts = UPLOAD_EXTS): Promise<StudioUpload> {
  const clean = safeName(name || '');
  const ext = path.extname(clean);
  if (!exts.includes(ext)) throw new StudioError(`Chỉ nhận file ${exts.join(', ')}.`, 400);
  if (!body) throw new StudioError('Không có dữ liệu clip.', 400);
  const dir = path.join(dataDir, 'studio', 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const file = path.join(dir, `${day}-${crypto.randomBytes(3).toString('hex')}-${clean}`);
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      size += chunk.length;
      if (size > maxBytes) cb(new StudioError(maxBytes >= 1024 ** 3 ? `Clip quá lớn (tối đa ${Math.round(maxBytes / 1024 ** 3)} GB).` : `File quá lớn (tối đa ${Math.round(maxBytes / 1024 ** 2)} MB).`, 400));
      else cb(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as never), limit, fs.createWriteStream(file));
  } catch (e) {
    fs.rmSync(file, { force: true });
    if (e instanceof StudioError) throw e;
    throw new StudioError('Tải clip lên bị gián đoạn. Thử lại.', 400);
  }
  if (size === 0) {
    fs.rmSync(file, { force: true });
    throw new StudioError('Clip trống.', 400);
  }
  return { path: file, name: clean, sizeBytes: size };
}
