// Tin từ listener Zalo -> bảng hội thoại/tin nhắn của care. Một tin chỉ ghi một lần (khoá account_id + ext_id).
import type { ServerContext } from '../context.js';
import type { NormalizedMessage } from '../zalo/types.js';
import { isOptOut, matchesHandoff } from './filters.js';
import { getCareSettings, logActivity } from './settings.js';

export interface IngestHooks {
  /** Gọi sau khi lưu tin khách ở chat 1-1 (bot gom tin rồi chạy). */
  onCustomerMessage?: (conversationId: number) => void;
  /** Lấy tên/ảnh/SĐT khách lần đầu thấy. */
  lookupProfile?: (accountId: string, peerId: string) => Promise<{ name?: string; avatar?: string; phone?: string } | null>;
}

export type IngestOutcome = { outcome: 'stored' | 'duplicate' | 'ignored'; conversationId?: number };

export function ingestMessage(ctx: ServerContext, m: NormalizedMessage, hooks: IngestHooks = {}): IngestOutcome {
  const db = ctx.db;
  if (!db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(m.accountId)) return { outcome: 'ignored' };
  const settings = getCareSettings(ctx);
  let needProfile = false;

  const result = db.transaction((): IngestOutcome => {
    db.prepare('INSERT OR IGNORE INTO zalo_threads (account_id, peer_id, kind, name) VALUES (?, ?, ?, ?)').run(
      m.accountId, m.peerId, m.kind, m.kind === 'dm' && !m.isSelf ? m.senderName : '',
    );
    const th = db.prepare('SELECT id, name FROM zalo_threads WHERE account_id=? AND peer_id=?').get(m.accountId, m.peerId) as { id: number; name: string };
    if (!th.name && m.kind === 'dm' && !m.isSelf && m.senderName) db.prepare('UPDATE zalo_threads SET name=? WHERE id=?').run(m.senderName, th.id);
    db.prepare('INSERT OR IGNORE INTO care_conversations (thread_id, status) VALUES (?, ?)').run(th.id, m.isSelf ? 'waiting' : 'reply');
    const conv = db.prepare('SELECT id FROM care_conversations WHERE thread_id=?').get(th.id) as { id: number };

    // Tin mình vừa gửi từ app mà echo về trước khi kịp ghi ext_id: bỏ qua.
    if (m.isSelf) {
      const since = new Date(Date.now() - 60_000).toISOString();
      const dup = db.prepare("SELECT 1 FROM zalo_messages WHERE thread_id=? AND sender IN ('operator','agent') AND text=? AND sent_at>=?").get(th.id, m.text, since);
      if (dup) return { outcome: 'duplicate', conversationId: conv.id };
    }

    const sender = m.isSelf ? 'self' : 'customer';
    const ins = db
      .prepare('INSERT OR IGNORE INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at, mentions_me, quote_of_mine, sender_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(m.accountId, th.id, m.extId, sender, m.msgKind, m.text, new Date(m.sentAtMs).toISOString(), m.mentionsMe ? 1 : 0, m.quoteOfMine ? 1 : 0, m.kind === 'group' && !m.isSelf ? m.senderName : '');
    if (ins.changes === 0) return { outcome: 'duplicate', conversationId: conv.id };
    const msgId = Number(ins.lastInsertRowid);

    db.prepare("UPDATE zalo_threads SET last_message_at = MAX(COALESCE(last_message_at, ''), ?) WHERE id=?").run(new Date(m.sentAtMs).toISOString(), th.id);

    if (m.isSelf) {
      // Người thật trả lời từ điện thoại: bot nhường, nháp đang chờ không còn hợp.
      db.prepare("UPDATE care_conversations SET status='waiting', unread=0, last_human_at_ms=? WHERE id=?").run(m.sentAtMs, conv.id);
      db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conv.id);
    } else {
      db.prepare("UPDATE care_conversations SET status='reply', unread=unread+1 WHERE id=?").run(conv.id);
      if (m.kind === 'dm') {
        if (isOptOut(m.text)) {
          db.prepare('INSERT OR IGNORE INTO zalo_optouts (account_id, thread_id) VALUES (?, ?)').run(m.accountId, th.id);
          db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conv.id);
          logActivity(ctx, conv.id, 'optout', 'Khách nhờ không nhắn nữa');
        } else if (matchesHandoff(m.text, settings.handoffKeywords)) {
          db.prepare("UPDATE care_conversations SET needs_human=1 WHERE id=?").run(conv.id);
          db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conv.id);
          logActivity(ctx, conv.id, 'handoff', 'Khách đòi gặp người thật');
        }
      }
    }
    const thr = db.prepare('SELECT name FROM zalo_threads WHERE id=?').get(th.id) as { name: string };
    needProfile = m.kind === 'dm' && !thr.name;
    void msgId;
    return { outcome: 'stored', conversationId: conv.id };
  })();

  if (result.outcome === 'stored' && result.conversationId) {
    // Nhóm: chỉ gom khi bị @nhắc hoặc có người trả lời tin của mình.
    if (!m.isSelf && (m.kind === 'dm' || m.mentionsMe || m.quoteOfMine)) hooks.onCustomerMessage?.(result.conversationId);
    if (needProfile && hooks.lookupProfile) {
      void hooks.lookupProfile(m.accountId, m.peerId).then((p) => {
        if (!p) return;
        db.prepare("UPDATE zalo_threads SET name=CASE WHEN name='' THEN COALESCE(?, name) ELSE name END, avatar=COALESCE(avatar, ?), phone=COALESCE(phone, ?) WHERE account_id=? AND peer_id=?")
          .run(p.name ?? null, p.avatar ?? null, p.phone ?? null, m.accountId, m.peerId);
      }).catch(() => {});
    }
  }
  return result;
}
