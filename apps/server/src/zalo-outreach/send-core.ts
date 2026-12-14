// Gửi một "gói" (album ảnh rồi chữ) vào một hội thoại qua đường chống khoá của care/outbox.
import type { ServerContext } from '../context.js';
import type { ZaloManager } from '../zalo/manager.js';
import { sendImagesInConversation, sendInConversation } from '../care/outbox.js';
import { loadMedia } from './media.js';

/** Mã lỗi nghĩa là "nick không gửi được nữa", dừng cả đợt thay vì thử tiếp từng người. */
export const FATAL_CODES = new Set(['LOCKED', 'SEND_OFF', 'NOT_CONNECTED', 'LIMIT']);

/** Tạo (nếu chưa có) hội thoại để tin gửi đi hiện trong hộp thư care. */
export async function ensureConversation(ctx: ServerContext, accountId: string, peerId: string, kind: 'dm' | 'group', name: string): Promise<{ threadId: number; conversationId: number }> {
  const db = ctx.db;
  await db.prepare('INSERT OR IGNORE INTO zalo_threads (account_id, peer_id, kind, name) VALUES (?, ?, ?, ?)').run(accountId, peerId, kind, name);
  const th = (await db.prepare('SELECT id, name FROM zalo_threads WHERE account_id=? AND peer_id=?').get(accountId, peerId)) as { id: number; name: string };
  if (!th.name && name) await db.prepare('UPDATE zalo_threads SET name=? WHERE id=?').run(name, th.id);
  await db.prepare("INSERT OR IGNORE INTO care_conversations (thread_id, status) VALUES (?, 'waiting')").run(th.id);
  const conv = (await db.prepare('SELECT id FROM care_conversations WHERE thread_id=?').get(th.id)) as { id: number };
  return { threadId: th.id, conversationId: conv.id };
}

export interface DeliverInput {
  conversationId: number;
  text: string;
  mediaIds: string[];
  mentionAll?: boolean;
  /** requestId gốc: `<prefix>:img` và `<prefix>:txt`. */
  requestPrefix: string;
  /** Bước đã xong: 0 chưa gì, 1 đã gửi album, 2 đã gửi chữ. */
  doneSteps?: number;
  onStep?: (steps: number) => Promise<void>;
}
export type DeliverResult = { ok: true; steps: number } | { ok: false; code: string; error: string; steps: number };

/** Gửi album (nếu có ảnh) rồi chữ (nếu có). Bước đã xong được bỏ qua; mỗi bước idempotent theo requestId. */
export async function deliver(ctx: ServerContext, mgr: ZaloManager, inp: DeliverInput): Promise<DeliverResult> {
  let steps = inp.doneSteps ?? 0;
  const clearFailed = async (rid: string) => await ctx.db.prepare("DELETE FROM care_outbox WHERE request_id=? AND state='failed'").run(rid);

  if (steps < 1) {
    const images = inp.mediaIds.length ? await loadMedia(ctx, inp.mediaIds) : [];
    if (images.length) {
      const rid = `${inp.requestPrefix}:img`;
      await clearFailed(rid);
      const r = await sendImagesInConversation(ctx, mgr, inp.conversationId, images, 'approved', rid);
      if (r.status !== 200) return { ok: false, code: r.body.ok ? 'ERROR' : r.body.code, error: r.body.ok ? 'Gửi ảnh lỗi.' : r.body.error, steps };
    }
    steps = 1;
    await inp.onStep?.(steps);
  }
  if (steps < 2) {
    if (inp.text.trim()) {
      const rid = `${inp.requestPrefix}:txt`;
      await clearFailed(rid);
      const body = inp.mentionAll ? `@All ${inp.text}` : inp.text;
      const extras = inp.mentionAll ? { mentions: [{ uid: '-1', pos: 0, len: 4 }] } : {};
      const r = await sendInConversation(ctx, mgr, inp.conversationId, body, 'approved', rid, undefined, extras);
      if (r.status !== 200) return { ok: false, code: r.body.ok ? 'ERROR' : r.body.code, error: r.body.ok ? 'Gửi tin lỗi.' : r.body.error, steps };
    }
    steps = 2;
    await inp.onStep?.(steps);
  }
  return { ok: true, steps };
}
