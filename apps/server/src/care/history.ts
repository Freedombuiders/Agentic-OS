// Tin lịch sử (kéo từ Zalo sau khi nick nối): chỉ bù dữ liệu còn thiếu, KHÔNG chạy bot, không tăng chưa đọc,
// không đổi trạng thái hội thoại đã có, không ghi nhật ký hoạt động.
import type { ServerContext } from '../context.js';
import type { NormalizedMessage } from '../zalo/types.js';
import type { HistoryResult } from '../zalo/manager.js';

const DAY_MS = 24 * 3600_000;

export async function ingestHistoryMessage(ctx: ServerContext, m: NormalizedMessage): Promise<HistoryResult> {
  const db = ctx.db;
  if (!await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(m.accountId)) return { outcome: 'ignored' };
  const iso = new Date(m.sentAtMs).toISOString();
  const mediaJson = m.media ? JSON.stringify(m.media) : null;
  const quoteJson = m.quote ? JSON.stringify(m.quote) : null;

  return await db.transaction(async (): Promise<HistoryResult> => {
      let row = (await db.prepare('SELECT * FROM zalo_messages WHERE account_id=? AND ext_id=?').get(m.accountId, m.extId)) as Record<string, any> | undefined;

      // Tin mình gửi từ app có id tạm 'local-…': nhận ra qua nội dung + thời điểm rồi gắn id thật.
      if (!row && m.isSelf) {
        const th = (await db.prepare('SELECT id FROM zalo_threads WHERE account_id=? AND peer_id=?').get(m.accountId, m.peerId)) as { id: number } | undefined;
        if (th) {
          const lo = new Date(m.sentAtMs - 120_000).toISOString();
          const hi = new Date(m.sentAtMs + 120_000).toISOString();
          const local = (await db.prepare("SELECT * FROM zalo_messages WHERE thread_id=? AND ext_id LIKE 'local-%' AND sender IN ('operator','agent','self') AND (text=? OR (kind=? AND kind<>'text')) AND sent_at BETWEEN ? AND ? ORDER BY id DESC LIMIT 1").get(th.id, m.text, m.msgKind, lo, hi)) as Record<string, any> | undefined;
          if (local) {
            await db.prepare('UPDATE zalo_messages SET ext_id=? WHERE id=?').run(m.extId, local.id);
            row = { ...local, ext_id: m.extId };
          }
        }
      }

      if (row) {
        const upgradeKind = ['other', 'text'].includes(row.kind) && ['image', 'file', 'video', 'sticker', 'link'].includes(m.msgKind);
        const missing = (v: unknown) => v === null || v === undefined || v === '';
        const would =
          (missing(row.cli_msg_id) && m.cliMsgId) || (missing(row.msg_type) && m.msgType) || (missing(row.ts_ms) && m.sentAtMs) || (row.ttl == null && m.ttl != null) ||
          (missing(row.content_json) && m.contentJson) || (missing(row.media_json) && mediaJson) || (missing(row.quote_json) && quoteJson) ||
          (missing(row.sender_uid) && m.senderUid) || ((row.urgency ?? 0) === 0 && (m.urgency ?? 0) > 0) || (missing(row.text) && m.text) || upgradeKind;
        if (!would) return { outcome: 'unchanged' };
        await db.prepare(
                  `UPDATE zalo_messages SET
           cli_msg_id=COALESCE(NULLIF(cli_msg_id,''), ?), msg_type=COALESCE(NULLIF(msg_type,''), ?), ts_ms=COALESCE(ts_ms, ?), ttl=COALESCE(ttl, ?),
           content_json=COALESCE(NULLIF(content_json,''), ?), media_json=COALESCE(NULLIF(media_json,''), ?), quote_json=COALESCE(NULLIF(quote_json,''), ?),
           sender_uid=CASE WHEN sender_uid IS NULL OR sender_uid='' THEN ? ELSE sender_uid END,
           urgency=CASE WHEN COALESCE(urgency,0)=0 THEN ? ELSE urgency END,
           text=CASE WHEN text='' THEN ? ELSE text END,
           kind=CASE WHEN ? THEN ? ELSE kind END
         WHERE id=?`,
                ).run(m.cliMsgId ?? null, m.msgType ?? null, m.sentAtMs, m.ttl ?? null, m.contentJson ?? null, mediaJson, quoteJson, m.senderUid ?? '', m.urgency ?? 0, m.text, upgradeKind ? 1 : 0, m.msgKind, row.id);
        return { outcome: 'updated' };
      }

      // Tin chưa có: ghi mới. Hội thoại mới tạo sẽ được chốt trạng thái ở cuối lượt (finalize).
      const ti = await db.prepare('INSERT OR IGNORE INTO zalo_threads (account_id, peer_id, kind, name) VALUES (?, ?, ?, ?)').run(
            m.accountId, m.peerId, m.kind, m.kind === 'dm' && !m.isSelf ? m.senderName : '',
          );
      const th = (await db.prepare('SELECT id, name FROM zalo_threads WHERE account_id=? AND peer_id=?').get(m.accountId, m.peerId)) as { id: number; name: string };
      if (ti.changes === 0 && !th.name && m.kind === 'dm' && !m.isSelf && m.senderName) await db.prepare('UPDATE zalo_threads SET name=? WHERE id=?').run(m.senderName, th.id);
      const ci = await db.prepare("INSERT OR IGNORE INTO care_conversations (thread_id, status, unread) VALUES (?, 'done', 0)").run(th.id);
      const conv = (await db.prepare('SELECT id FROM care_conversations WHERE thread_id=?').get(th.id)) as { id: number };

      const ins = await db
            .prepare('INSERT OR IGNORE INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at, mentions_me, quote_of_mine, sender_name, sender_uid, cli_msg_id, msg_type, ts_ms, ttl, content_json, quote_json, media_json, urgency) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .run(m.accountId, th.id, m.extId, m.isSelf ? 'self' : 'customer', m.msgKind, m.text, iso, m.mentionsMe ? 1 : 0, m.quoteOfMine ? 1 : 0, m.kind === 'group' && !m.isSelf ? m.senderName : '', m.senderUid ?? '',
              m.cliMsgId ?? null, m.msgType ?? null, m.sentAtMs, m.ttl ?? null, m.contentJson ?? null, quoteJson, mediaJson, m.urgency ?? 0);
      if (m.kind === 'group' && !m.isSelf && m.senderUid) await db.prepare('INSERT OR IGNORE INTO zalo_group_members (account_id, thread_id, uid) VALUES (?, ?, ?)').run(m.accountId, th.id, m.senderUid);
      await db.prepare("UPDATE zalo_threads SET last_message_at = MAX(COALESCE(last_message_at, ''), ?) WHERE id=?").run(iso, th.id);
      return { outcome: ins.changes ? 'inserted' : 'unchanged', createdConversationId: ci.changes ? conv.id : undefined };
    })();
}

/** Hội thoại mới tạo từ lịch sử: 'waiting' nếu tin cuối là của mình; 'reply' nếu tin khách cuối trong 24h; còn lại 'done'. Không đụng hội thoại đã bị sửa. */
export async function finalizeHistoryConversations(ctx: ServerContext, accountId: string, conversationIds: number[], nowMs: number): Promise<void> {
  const db = ctx.db;
  for (const id of conversationIds) {
    const c = (await db.prepare("SELECT c.id, c.status, c.unread, t.id AS tid FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=? AND t.account_id=?").get(id, accountId)) as { id: number; status: string; unread: number; tid: number } | undefined;
    if (!c || c.status !== 'done' || c.unread !== 0) continue;
    const last = (await db.prepare('SELECT sender, sent_at FROM zalo_messages WHERE thread_id=? ORDER BY sent_at DESC, id DESC LIMIT 1').get(c.tid)) as { sender: string; sent_at: string } | undefined;
    if (!last) continue;
    const status = last.sender !== 'customer' ? 'waiting' : nowMs - new Date(last.sent_at).getTime() <= DAY_MS ? 'reply' : 'done';
    if (status !== 'done') await db.prepare("UPDATE care_conversations SET status=? WHERE id=? AND status='done' AND unread=0").run(status, c.id);
  }
}
