// Gửi tin đi: idempotent theo requestId, qua bộ chống khoá của ZaloManager.
import type { ServerContext } from '../context.js';
import type { ZaloManager, SendAttachment, SendOpts } from '../zalo/manager.js';
import type { SendActor } from '../zalo/limits.js';
import { messageSummary } from '../zalo/chat-util.js';
import type { ZaloMention } from '../zalo/types.js';
import { seqEach } from '../lib/seq.js';

/** Tuỳ chọn thêm cho tin chữ/tệp: trả lời tin có id này, nhắc tên (chỉ nhóm), mức khẩn. */
export interface SendExtras { replyToId?: number; mentions?: ZaloMention[]; urgency?: number }

interface QuoteRow { id: number; sender: string; kind: string; text: string; ext_id: string; cli_msg_id: string | null; msg_type: string | null; ts_ms: number | null; ttl: number | null; content_json: string | null; sender_uid: string; recalled: number; sent_at: string }

/** Dựng trích dẫn zca-js từ dòng tin gốc đã lưu. Trả lỗi nếu thiếu id Zalo. */
function buildQuote(row: QuoteRow, accountId: string): { quote: NonNullable<SendOpts['quote']>; stored: string } | { error: string } {
  if (row.recalled) return { error: 'Tin này đã bị thu hồi, không trả lời được.' };
  if (!row.cli_msg_id || row.ext_id.startsWith('local-')) return { error: 'Tin này chưa đủ thông tin Zalo để trả lời (tin cũ hoặc vừa gửi). Chờ vài giây hoặc chọn tin khác.' };
  const fromMe = row.sender !== 'customer';
  let content: unknown = row.text;
  if (row.content_json) { try { content = JSON.parse(row.content_json); } catch { /* giữ chữ */ } }
  // Tin của mình không có nội dung thô dạng object thì trích bằng chuỗi tóm tắt (tránh Zalo từ chối kiểu webchat).
  const isObj = content !== null && typeof content === 'object';
  const msgType = row.msg_type || 'webchat';
  if (!isObj) content = typeof content === 'string' && content ? content : messageSummary(row.kind, row.text);
  const uid = fromMe ? accountId : row.sender_uid;
  if (!uid) return { error: 'Tin này thiếu người gửi, không trả lời được.' };
  const quote = { content, msgType: isObj ? msgType : 'webchat', propertyExt: undefined, uidFrom: uid, msgId: row.ext_id, cliMsgId: row.cli_msg_id, ts: String(row.ts_ms ?? Date.parse(row.sent_at)), ttl: row.ttl ?? 0 };
  const stored = JSON.stringify({ ownerId: uid, globalMsgId: row.ext_id, cliMsgId: row.cli_msg_id, text: messageSummary(row.kind, row.text), fromName: '' });
  return { quote, stored };
}

/** Kiểm nhắc tên: pos/len nằm trong chữ, không chồng lấn quá nhiều. Trả null nếu hợp lệ. */
function checkMentions(text: string, mentions: ZaloMention[]): string | null {
  for (const m of mentions) {
    if (!Number.isInteger(m.pos) || !Number.isInteger(m.len) || m.pos < 0 || m.len < 1 || m.pos + m.len > text.length) return 'Vị trí nhắc tên (@) không khớp nội dung tin.';
  }
  return null;
}

export type SendOutcome =
  | { status: 200; body: { ok: true; messageId: number; duplicate: boolean } }
  | { status: 404 | 409 | 422; body: { ok: false; error: string; code: string } };

interface OutboxRow { id: number; state: 'pending' | 'sent' | 'failed'; code: string | null; error: string | null; conversation_id: number }

async function replay(ctx: ServerContext, row: OutboxRow): Promise<SendOutcome> {
  if (row.state === 'sent') {
    const m = (await ctx.db.prepare("SELECT id FROM zalo_messages WHERE thread_id=(SELECT thread_id FROM care_conversations WHERE id=?) AND sender IN ('operator','agent') ORDER BY id DESC LIMIT 1").get(row.conversation_id)) as { id: number } | undefined;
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
  attachment?: SendAttachment & { kind: 'image' | 'file' },
  extras: SendExtras = {},
): Promise<SendOutcome> {
  const db = ctx.db;
  const existing = (await db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId)) as OutboxRow | undefined;
  if (existing) return await replay(ctx, existing);

  const conv = (await db
      .prepare('SELECT c.id, c.thread_id, t.account_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?')
      .get(conversationId)) as { id: number; thread_id: number; account_id: string } | undefined;
  if (!conv) return { status: 404, body: { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy hội thoại.' } };

  const th = (await db.prepare('SELECT kind FROM zalo_threads WHERE id=?').get(conv.thread_id)) as { kind: string };
  let quote: SendOpts['quote'];
  let quoteJson: string | null = null;
  if (extras.replyToId !== undefined) {
    const orig = (await db.prepare('SELECT id, sender, kind, text, ext_id, cli_msg_id, msg_type, ts_ms, ttl, content_json, sender_uid, recalled, sent_at FROM zalo_messages WHERE id=? AND thread_id=?').get(extras.replyToId, conv.thread_id)) as QuoteRow | undefined;
    if (!orig) return { status: 404, body: { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy tin cần trả lời.' } };
    const q = buildQuote(orig, conv.account_id);
    if ('error' in q) return { status: 422, body: { ok: false, code: 'NO_QUOTE', error: q.error } };
    quote = q.quote;
    quoteJson = q.stored;
  }
  // Nhắc tên chỉ có ở nhóm; chat 1-1 bỏ qua.
  const mentions = th.kind === 'group' && extras.mentions?.length ? extras.mentions : undefined;
  if (mentions) {
    const bad = checkMentions(text, mentions);
    if (bad) return { status: 422, body: { ok: false, code: 'BAD_MENTION', error: bad } };
  }
  const urgency = extras.urgency === 1 || extras.urgency === 2 ? extras.urgency : 0;

  // Có tệp: dòng outbox/tin lưu = chú thích nếu có, không thì tên tệp.
  const shownText = attachment ? (text.trim() || attachment.filename) : text;
  const ins = await db.prepare('INSERT OR IGNORE INTO care_outbox (request_id, conversation_id, text, actor) VALUES (?, ?, ?, ?)').run(requestId, conversationId, shownText, actor);
  if (ins.changes === 0) {
    return await replay(ctx, (await db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId)) as OutboxRow);
  }
  const outboxId = Number(ins.lastInsertRowid);

  let res;
  try {
    res = await mgr.send(conv.account_id, conv.thread_id, text, actor, attachment, { quote, mentions, urgency });
  } catch (e) {
    res = { ok: false as const, code: 'ERROR' as const, message: `Gửi lỗi: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!res.ok) {
    await db.prepare("UPDATE care_outbox SET state='failed', code=?, error=? WHERE id=?").run(res.code, res.message, outboxId);
    return { status: 422, body: { ok: false, code: res.code, error: res.message } };
  }
  const messageId = await db.transaction(async () => {
      await db.prepare("UPDATE care_outbox SET state='sent' WHERE id=?").run(outboxId);
      const mi = await db
            .prepare('INSERT OR IGNORE INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at, msg_type, ts_ms, content_json, quote_json, urgency, sender_uid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .run(conv.account_id, conv.thread_id, res.extId, actor === 'auto' ? 'agent' : 'operator', attachment?.kind ?? 'text', shownText, res.sentAt,
              attachment ? (attachment.kind === 'image' ? 'chat.photo' : 'share.file') : 'webchat', Date.parse(res.sentAt), attachment ? null : JSON.stringify(text), quoteJson, urgency, conv.account_id);
      await db.prepare('UPDATE zalo_threads SET last_message_at=? WHERE id=?').run(res.sentAt, conv.thread_id);
      await db.prepare("UPDATE care_conversations SET status='waiting', unread=0, last_human_at_ms=CASE WHEN ? IN ('auto','approved') THEN last_human_at_ms ELSE ? END WHERE id=?").run(actor, Date.parse(res.sentAt), conversationId);
      await db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conversationId);
      return Number(mi.lastInsertRowid);
    })();
  return { status: 200, body: { ok: true, messageId, duplicate: false } };
}

/** Gửi một sticker (idempotent theo requestId như tin chữ). Lưu kind 'sticker' kèm ảnh. */
export async function sendStickerInConversation(
  ctx: ServerContext,
  mgr: ZaloManager,
  conversationId: number,
  sticker: { id: number; cateId: number; type: number },
  actor: SendActor,
  requestId: string,
): Promise<SendOutcome> {
  const db = ctx.db;
  const existing = (await db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId)) as OutboxRow | undefined;
  if (existing) return await replay(ctx, existing);
  const conv = (await db
      .prepare('SELECT c.id, c.thread_id, t.account_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?')
      .get(conversationId)) as { id: number; thread_id: number; account_id: string } | undefined;
  if (!conv) return { status: 404, body: { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy hội thoại.' } };
  const ins = await db.prepare('INSERT OR IGNORE INTO care_outbox (request_id, conversation_id, text, actor) VALUES (?, ?, ?, ?)').run(requestId, conversationId, '[Sticker]', actor);
  if (ins.changes === 0) return await replay(ctx, (await db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId)) as OutboxRow);
  const outboxId = Number(ins.lastInsertRowid);
  let res;
  try {
    res = await mgr.send(conv.account_id, conv.thread_id, '', actor, undefined, { sticker });
  } catch (e) {
    res = { ok: false as const, code: 'ERROR' as const, message: `Gửi lỗi: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!res.ok) {
    await db.prepare("UPDATE care_outbox SET state='failed', code=?, error=? WHERE id=?").run(res.code, res.message, outboxId);
    return { status: 422, body: { ok: false, code: res.code, error: res.message } };
  }
  const media = JSON.stringify({ url: mgr.stickerImage(sticker.id), thumb: null, name: null, size: null, width: null, height: null });
  const messageId = await db.transaction(async () => {
      await db.prepare("UPDATE care_outbox SET state='sent' WHERE id=?").run(outboxId);
      const mi = await db
            .prepare("INSERT OR IGNORE INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at, msg_type, ts_ms, content_json, media_json, sender_uid) VALUES (?, ?, ?, ?, 'sticker', '', ?, 'chat.sticker', ?, ?, ?, ?)")
            .run(conv.account_id, conv.thread_id, res.extId, actor === 'auto' ? 'agent' : 'operator', res.sentAt, Date.parse(res.sentAt), JSON.stringify({ id: sticker.id, catId: sticker.cateId, type: sticker.type }), media, conv.account_id);
      await db.prepare('UPDATE zalo_threads SET last_message_at=? WHERE id=?').run(res.sentAt, conv.thread_id);
      await db.prepare("UPDATE care_conversations SET status='waiting', unread=0, last_human_at_ms=CASE WHEN ? IN ('auto','approved') THEN last_human_at_ms ELSE ? END WHERE id=?").run(actor, Date.parse(res.sentAt), conversationId);
      await db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conversationId);
      return Number(mi.lastInsertRowid);
    })();
  return { status: 200, body: { ok: true, messageId, duplicate: false } };
}

/**
 * Gửi nhiều ảnh trong MỘT tin Zalo (hiện thành một khối ảnh), idempotent theo requestId.
 * Một ảnh thì đi như gửi ảnh thường. Mỗi ảnh vẫn lưu thành một dòng tin trong app.
 */
export async function sendImagesInConversation(
  ctx: ServerContext,
  mgr: ZaloManager,
  conversationId: number,
  images: SendAttachment[],
  actor: SendActor,
  requestId: string,
): Promise<SendOutcome> {
  if (images.length === 1) return sendInConversation(ctx, mgr, conversationId, '', actor, requestId, { ...images[0]!, kind: 'image' });
  const db = ctx.db;
  const existing = (await db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId)) as OutboxRow | undefined;
  if (existing) return await replay(ctx, existing);
  if (!images.length) return { status: 422, body: { ok: false, code: 'ERROR', error: 'Không có ảnh để gửi.' } };
  const conv = (await db
      .prepare('SELECT c.id, c.thread_id, t.account_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?')
      .get(conversationId)) as { id: number; thread_id: number; account_id: string } | undefined;
  if (!conv) return { status: 404, body: { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy hội thoại.' } };
  const ins = await db.prepare('INSERT OR IGNORE INTO care_outbox (request_id, conversation_id, text, actor) VALUES (?, ?, ?, ?)').run(requestId, conversationId, `[${images.length} ảnh]`, actor);
  if (ins.changes === 0) return await replay(ctx, (await db.prepare('SELECT id, state, code, error, conversation_id FROM care_outbox WHERE request_id=?').get(requestId)) as OutboxRow);
  const outboxId = Number(ins.lastInsertRowid);
  let res;
  try {
    res = await mgr.send(conv.account_id, conv.thread_id, '', actor, images);
  } catch (e) {
    res = { ok: false as const, code: 'ERROR' as const, message: `Gửi lỗi: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!res.ok) {
    await db.prepare("UPDATE care_outbox SET state='failed', code=?, error=? WHERE id=?").run(res.code, res.message, outboxId);
    return { status: 422, body: { ok: false, code: res.code, error: res.message } };
  }
  const sentAt = res.sentAt;
  const extIds = res.extIds ?? images.map((_, i) => (i === 0 ? res.extId : `local-${requestId}-${i}`));
  const messageId = await db.transaction(async () => {
      await db.prepare("UPDATE care_outbox SET state='sent' WHERE id=?").run(outboxId);
      let first = 0;
      const stmt = db.prepare("INSERT OR IGNORE INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at, msg_type, ts_ms, sender_uid) VALUES (?, ?, ?, ?, 'image', ?, ?, 'chat.photo', ?, ?)");
      (await seqEach(images, async (im, i) => {
        const r = await stmt.run(conv.account_id, conv.thread_id, extIds[i], actor === 'auto' ? 'agent' : 'operator', im.filename, sentAt, Date.parse(sentAt), conv.account_id);
        if (i === 0) first = Number(r.lastInsertRowid);
      }));
      await db.prepare('UPDATE zalo_threads SET last_message_at=? WHERE id=?').run(sentAt, conv.thread_id);
      await db.prepare("UPDATE care_conversations SET status='waiting', unread=0, last_human_at_ms=CASE WHEN ? IN ('auto','approved') THEN last_human_at_ms ELSE ? END WHERE id=?").run(actor, Date.parse(sentAt), conversationId);
      return first;
    })();
  return { status: 200, body: { ok: true, messageId, duplicate: false } };
}
