// Gửi tin đi: idempotent theo requestId, qua bộ chống khoá của ZaloManager.
import type { ServerContext } from '../context.js';
import type { ZaloManager } from '../zalo/manager.js';
import type { SendActor } from '../zalo/limits.js';

export type SendOutcome =
  | { status: 200; body: { ok: true; messageId: number; duplicate: boolean } }
  | { status: 404 | 409 | 422; body: { ok: false; error: string; code: string } };

interface OutboxRow { id: number; state: 'pending' | 'sent' | 'failed'; code: string | null; error: string | null; conversation_id: number }

function replay(ctx: ServerContext, row: OutboxRow): SendOutcome {
  if (row.state === 'sent') {
    const m = ctx.db.prepare("SELECT id FROM zalo_messages WHERE thread_id=(SELECT thread_id FROM care_conversations WHERE id=?) AND sender IN ('operator','agent') ORDER BY id DESC LIMIT 1").get(row.conversation_id) as { id: number } | undefined;
    return { status: 200, body: { ok: true, messageId: m?.id ?? 0, duplicate: true } };
  }
  if (row.state === 'pending') {
    return { status: 409, body: { ok: false, code: 'PENDING', error: 'Tin này đang gửi hoặc chưa rõ kết quả. Kiểm tra lại trong Zalo trước khi gửi lại.' } };
  }
  return { status: 422, body: { ok: false, code: row.code ?? 'ERROR', error: row.error ?? 'Gửi không thành công.' } };
}

export async function sendInConversation(
  ctx: ServerContext,
  mgr: ZaloManager,
  conversationId: number,
  text: string,
  actor: SendActor,
  requestId: string,
): Promise<SendOutcome> {
  const db = ctx.db;
  const existing = db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId) as OutboxRow | undefined;
  if (existing) return replay(ctx, existing);

  const conv = db
    .prepare('SELECT c.id, c.thread_id, t.account_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?')
    .get(conversationId) as { id: number; thread_id: number; account_id: string } | undefined;
  if (!conv) return { status: 404, body: { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy hội thoại.' } };

  const ins = db.prepare('INSERT OR IGNORE INTO care_outbox (request_id, conversation_id, text, actor) VALUES (?, ?, ?, ?)').run(requestId, conversationId, text, actor);
  if (ins.changes === 0) {
    return replay(ctx, db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId) as OutboxRow);
  }
  const outboxId = Number(ins.lastInsertRowid);

  let res;
  try {
    res = await mgr.send(conv.account_id, conv.thread_id, text, actor);
  } catch (e) {
    res = { ok: false as const, code: 'ERROR' as const, message: `Gửi lỗi: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!res.ok) {
    db.prepare("UPDATE care_outbox SET state='failed', code=?, error=? WHERE id=?").run(res.code, res.message, outboxId);
    return { status: 422, body: { ok: false, code: res.code, error: res.message } };
  }
  const messageId = db.transaction(() => {
    db.prepare("UPDATE care_outbox SET state='sent' WHERE id=?").run(outboxId);
    const mi = db
      .prepare('INSERT OR IGNORE INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(conv.account_id, conv.thread_id, res.extId, actor === 'auto' ? 'agent' : 'operator', 'text', text, res.sentAt);
    db.prepare('UPDATE zalo_threads SET last_message_at=? WHERE id=?').run(res.sentAt, conv.thread_id);
    db.prepare("UPDATE care_conversations SET status='waiting', unread=0, last_human_at_ms=CASE WHEN ?='auto' THEN last_human_at_ms ELSE ? END WHERE id=?").run(actor, Date.parse(res.sentAt), conversationId);
    db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conversationId);
    return Number(mi.lastInsertRowid);
  })();
  return { status: 200, body: { ok: true, messageId, duplicate: false } };
}
