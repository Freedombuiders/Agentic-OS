// Ảnh của tin nhắn mẫu. Mẫu đồng bộ từ Pancake chỉ lưu URL ảnh (content.pancake.vn): lúc gửi mới tải về rồi gửi lại
// qua kênh của hội thoại. Dùng cho: ô soạn (chọn mẫu kèm ảnh), nháp kèm ảnh mẫu, agent ngoài gửi nguyên mẫu.
import path from 'node:path';
import type { CareBotImage } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { loadBotImages } from './bot.js';
import { sendImagesInConversation, sendInConversation, type SendOutcome } from './outbox.js';
import type { SendActor } from '../zalo/limits.js';

/** Slug ảnh mẫu trong nháp: qr:<id mẫu>:<thứ tự ảnh>. */
export const QR_SLUG = /^qr:(\d+):(\d+)$/;
/** Một mẫu gửi tối đa chừng này ảnh (Pancake gom thành một tin). */
export const QR_MAX_IMAGES = 10;
const MAX_BYTES = 15 * 1024 * 1024;
const TYPE_EXT: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };

export interface QuickReplyRecord { id: number; accountId: string | null; shortcut: string; text: string; images: { url: string; name: string | null }[] }
export interface QrImageFile { data: Buffer; filename: string; type: string }

export async function quickReplyById(ctx: ServerContext, id: number): Promise<QuickReplyRecord | null> {
  const r = (await ctx.db.prepare('SELECT id, account_id, shortcut, text, parts_json FROM care_quick_replies WHERE id=?').get(id)) as
    { id: number; account_id: string | null; shortcut: string; text: string; parts_json: string } | undefined;
  if (!r) return null;
  let parts: { images?: { url?: unknown; name?: unknown }[] }[] = [];
  try { const v = JSON.parse(r.parts_json || '[]'); if (Array.isArray(v)) parts = v; } catch { /* mẫu cũ không có parts */ }
  const images = parts.flatMap((p) => (Array.isArray(p.images) ? p.images : []))
    .filter((im) => typeof im.url === 'string' && /^https:\/\//.test(im.url))
    .map((im) => ({ url: im.url as string, name: typeof im.name === 'string' ? im.name : null }));
  return { id: Number(r.id), accountId: r.account_id, shortcut: r.shortcut, text: r.text, images };
}

/** Mẫu có dùng được cho page này không (mẫu riêng của page, hoặc mẫu chung account_id null). */
export const quickReplyFits = (qr: QuickReplyRecord, accountId: string) => qr.accountId === null || qr.accountId === accountId;

/** Ảnh mẫu dạng ảnh nháp; url là đường xem qua AIOS để hộp thư hiện được. */
export function quickReplyDraftImages(qr: QuickReplyRecord): CareBotImage[] {
  return qr.images.slice(0, QR_MAX_IMAGES).map((im, n) => ({
    slug: `qr:${qr.id}:${n}`,
    name: im.name ?? `${qr.shortcut ? `/${qr.shortcut}` : 'Mẫu'} · ảnh ${n + 1}`,
    url: `/api/care/quick-replies/${qr.id}/images/${n}`,
  }));
}

// Bộ nhớ đệm nhỏ: mẫu QR chuyển khoản gửi cả chục lần một ngày, không tải lại mỗi lần.
const cache = new Map<string, { file: QrImageFile; at: number }>();
const CACHE_MS = 30 * 60_000;
const CACHE_MAX = 60;

/** Tải URL, thử lại tối đa 3 lần khi lỗi mạng/5xx; báo rõ nguyên nhân (mã lỗi) thay vì chỉ "fetch failed". */
async function fetchWithRetry(fetchFn: typeof fetch, url: string, tries = 3): Promise<Response> {
  let last = 'không rõ';
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(20_000) });
      if (res.ok || res.status < 500) return res;
      last = `HTTP ${res.status}`;
    } catch (e) {
      const cause = (e as { cause?: { code?: string; message?: string } }).cause;
      last = cause?.code ?? cause?.message ?? (e instanceof Error ? e.message : String(e));
    }
    if (i < tries - 1) await new Promise((r) => setTimeout(r, 700 * (i + 1)));
  }
  throw new Error(`Tải ảnh mẫu lỗi sau ${tries} lần: ${last}`);
}

export async function fetchQuickReplyImage(ctx: ServerContext, id: number, n: number, fetchFn: typeof fetch = fetch): Promise<QrImageFile> {
  const qr = await quickReplyById(ctx, id);
  const im = qr?.images[n];
  if (!qr || !im || n >= QR_MAX_IMAGES) throw new Error('Mẫu không có ảnh này.');
  const key = `${id}:${n}:${im.url}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.file;
  const res = await fetchWithRetry(fetchFn, im.url);
  if (!res.ok) throw new Error(`Tải ảnh mẫu lỗi HTTP ${res.status}.`);
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!type.startsWith('image/')) throw new Error('Tệp của mẫu không phải ảnh.');
  const data = Buffer.from(await res.arrayBuffer());
  if (!data.length || data.length > MAX_BYTES) throw new Error('Ảnh mẫu rỗng hoặc quá 15 MB.');
  const fromUrl = path.extname(new URL(im.url).pathname).toLowerCase();
  const ext = TYPE_EXT[type] ?? (/^\.(jpe?g|png|webp|gif)$/.test(fromUrl) ? fromUrl : '.jpg');
  const file = { data, type, filename: `mau-${id}-${n + 1}${ext}` };
  cache.set(key, { file, at: Date.now() });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return file;
}

/** Ảnh của một nháp: ảnh sản phẩm bot (file trong brain) hoặc ảnh mẫu (tải từ Pancake). Ảnh lỗi ghi lại, không chặn ảnh khác. */
export async function loadDraftImages(ctx: ServerContext, imgs: CareBotImage[], fetchFn: typeof fetch = fetch): Promise<{ files: { data: Buffer; filename: string }[]; errors: string[] }> {
  const files: { data: Buffer; filename: string }[] = [];
  const errors: string[] = [];
  for (const im of imgs) {
    const m = QR_SLUG.exec(im.slug);
    if (!m) {
      const r = loadBotImages(ctx, [im]);
      files.push(...r.files);
      errors.push(...r.errors);
      continue;
    }
    try {
      const f = await fetchQuickReplyImage(ctx, Number(m[1]), Number(m[2]), fetchFn);
      files.push({ data: f.data, filename: f.filename });
    } catch (e) {
      errors.push(`${im.name}: ${e instanceof Error ? e.message : 'không tải được ảnh'}`);
    }
  }
  return { files, errors };
}

/**
 * Gửi nguyên một mẫu vào hội thoại: chữ (có thể đã sửa, ví dụ đổi giá) rồi ảnh của mẫu trong một tin.
 * requestId dùng cho chữ, `${requestId}:imgs` cho ảnh, nên thử lại không gửi trùng.
 */
export async function sendQuickReply(
  ctx: ServerContext,
  conversationId: number,
  qr: QuickReplyRecord,
  text: string | undefined,
  actor: SendActor,
  requestId: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ outcome: SendOutcome | null; imageCount: number; imageErrors: string[] }> {
  const body = (text ?? qr.text).trim();
  const mgr = getZaloManager(ctx);
  let outcome: SendOutcome | null = null;
  if (body) {
    outcome = await sendInConversation(ctx, mgr, conversationId, body, actor, requestId);
    if (outcome.status !== 200) return { outcome, imageCount: 0, imageErrors: [] };
  }
  const { files, errors } = await loadDraftImages(ctx, quickReplyDraftImages(qr), fetchFn);
  if (files.length) {
    const ir = await sendImagesInConversation(ctx, mgr, conversationId, files, actor, `${requestId}:imgs`);
    if (ir.status !== 200) errors.push(`Gửi ${files.length} ảnh: ${ir.body.ok ? 'lỗi' : ir.body.error}`);
    outcome ??= ir;
  }
  return { outcome, imageCount: files.length, imageErrors: errors };
}
