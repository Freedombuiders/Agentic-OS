// Ảnh dùng trong chiến dịch gửi hàng loạt: lưu ở data/zalo-outreach/<uuid><đuôi> + một dòng zalo_outreach_media.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ZgMedia } from '@aios/shared';
import type { ServerContext } from '../context.js';

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };

interface MediaRow { id: string; filename: string; mime: string; size: number }

export const mediaDir = (ctx: ServerContext): string => path.join(ctx.dataDir, 'zalo-outreach');
const fileOf = (ctx: ServerContext, r: MediaRow): string => path.join(mediaDir(ctx), r.id + (EXT[r.mime] ?? ''));

export function toZgMedia(r: MediaRow): ZgMedia {
  return { id: r.id, filename: r.filename, mime: r.mime, size: r.size, url: `/api/zalo-outreach/media/${r.id}` };
}

export type SaveMediaResult = { ok: true; media: ZgMedia } | { ok: false; error: string };

export async function saveMedia(ctx: ServerContext, data: Buffer, filename: string, mime: string): Promise<SaveMediaResult> {
  const m = mime.toLowerCase().split(';')[0]!.trim();
  if (!EXT[m]) return { ok: false, error: 'Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF.' };
  if (data.length === 0) return { ok: false, error: 'Tệp ảnh trống.' };
  if (data.length > MAX_MEDIA_BYTES) return { ok: false, error: 'Ảnh quá lớn (tối đa 10 MB).' };
  const id = crypto.randomUUID();
  const clean = path.basename(filename || 'anh').replace(/[\r\n]/g, ' ').slice(0, 120) || 'anh';
  fs.mkdirSync(mediaDir(ctx), { recursive: true });
  const row: MediaRow = { id, filename: clean, mime: m, size: data.length };
  fs.writeFileSync(fileOf(ctx, row), data);
  await ctx.db.prepare('INSERT INTO zalo_outreach_media (id, filename, mime, size) VALUES (?, ?, ?, ?)').run(id, clean, m, data.length);
  return { ok: true, media: toZgMedia(row) };
}

export async function getMediaRow(ctx: ServerContext, id: string): Promise<MediaRow | undefined> {
  return (await ctx.db.prepare('SELECT id, filename, mime, size FROM zalo_outreach_media WHERE id=?').get(id)) as MediaRow | undefined;
}

/** Đọc file ảnh để phục vụ GET /media/:id. */
export async function readMedia(ctx: ServerContext, id: string): Promise<{ data: Buffer; mime: string } | null> {
  const r = await getMediaRow(ctx, id);
  if (!r) return null;
  try { return { data: fs.readFileSync(fileOf(ctx, r)), mime: r.mime }; } catch { return null; }
}

/** Danh sách ZgMedia theo thứ tự id (bỏ id không còn). */
export async function mediaList(ctx: ServerContext, ids: string[]): Promise<ZgMedia[]> {
  const out: ZgMedia[] = [];
  for (const id of ids) { const r = await getMediaRow(ctx, id); if (r) out.push(toZgMedia(r)); }
  return out;
}

/** Nạp bytes ảnh để gửi. Ảnh thiếu (xoá/mất file) bị bỏ qua kèm cảnh báo. */
export async function loadMedia(ctx: ServerContext, ids: string[]): Promise<{ data: Buffer; filename: string }[]> {
  const out: { data: Buffer; filename: string }[] = [];
  for (const id of ids) {
    const r = await getMediaRow(ctx, id);
    let data: Buffer | null = null;
    if (r) { try { data = fs.readFileSync(fileOf(ctx, r)); } catch { data = null; } }
    if (!r || !data) { ctx.log(`[zalo-outreach] bỏ qua ảnh ${id}: không còn trên máy`); continue; }
    out.push({ data, filename: r.filename });
  }
  return out;
}
