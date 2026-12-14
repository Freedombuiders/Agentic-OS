// Tin từ listener Zalo -> bảng hội thoại/tin nhắn của care. Một tin chỉ ghi một lần (khoá account_id + ext_id).
import type { ServerContext } from '../context.js';
import type { NormalizedMessage, ThreadProfile } from '../zalo/types.js';
import { iconToEmoji } from '../zalo/chat-util.js';
import { isOptOut, matchesHandoff } from './filters.js';
import { getCareSettings, logActivity } from './settings.js';

export interface IngestHooks {
  /** Gọi sau khi lưu tin khách ở chat 1-1 (bot gom tin rồi chạy). */
  onCustomerMessage?: (conversationId: number) => void;
  /** Lấy tên/ảnh/SĐT khách lần đầu thấy. */
  /** Xếp hàng tra tên/ảnh người gửi trong nhóm (theo uid). */
  resolvePerson?: (accountId: string, uid: string) => void;
  lookupProfile?: (accountId: string, peerId: string, kind: 'dm' | 'group') => Promise<ThreadProfile | null>;
}

// Không tra lại cùng một hội thoại quá 1 lần / 10 phút (tránh dồn Zalo khi tra không ra).
const LOOKUP_GAP_MS = 10 * 60_000;
const lastLookup = new WeakMap<object, Map<string, number>>();
export function mayLookup(ctx: ServerContext, key: string): boolean {
  let m = lastLookup.get(ctx.db);
  if (!m) { m = new Map(); lastLookup.set(ctx.db, m); }
  const now = Date.now();
  const prev = m.get(key);
  if (prev !== undefined && now - prev < LOOKUP_GAP_MS) return false;
  m.set(key, now);
  return true;
}

export type IngestOutcome = { outcome: 'stored' | 'duplicate' | 'ignored'; conversationId?: number };

export async function ingestMessage(ctx: ServerContext, m: NormalizedMessage, hooks: IngestHooks = {}): Promise<IngestOutcome> {
  const db = ctx.db;
  if (!await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(m.accountId)) return { outcome: 'ignored' };
  const settings = getCareSettings(ctx);
  let needProfile = false;

  const result = await db.transaction(async (): Promise<IngestOutcome> => {
      await db.prepare('INSERT OR IGNORE INTO zalo_threads (account_id, peer_id, kind, name) VALUES (?, ?, ?, ?)').run(
              m.accountId, m.peerId, m.kind, m.kind === 'dm' && !m.isSelf ? m.senderName : '',
            );
      const th = (await db.prepare('SELECT id, name FROM zalo_threads WHERE account_id=? AND peer_id=?').get(m.accountId, m.peerId)) as { id: number; name: string };
      if (!th.name && m.kind === 'dm' && !m.isSelf && m.senderName) await db.prepare('UPDATE zalo_threads SET name=? WHERE id=?').run(m.senderName, th.id);
      await db.prepare('INSERT OR IGNORE INTO care_conversations (thread_id, status) VALUES (?, ?)').run(th.id, m.isSelf ? 'waiting' : 'reply');
      const conv = (await db.prepare('SELECT id FROM care_conversations WHERE thread_id=?').get(th.id)) as { id: number };

      // Tin mình vừa gửi từ app mà echo về: không lưu lại, nhưng bù id client/loại tin/nội dung thô để thả cảm xúc, trích dẫn, thu hồi được.
      const enrich = async (rowId: number) => {
        await db.prepare(
                  `UPDATE zalo_messages SET cli_msg_id=COALESCE(cli_msg_id, ?), msg_type=COALESCE(msg_type, ?), ts_ms=COALESCE(?, ts_ms), ttl=COALESCE(ttl, ?),
           content_json=COALESCE(content_json, ?), media_json=COALESCE(media_json, ?), ext_id=CASE WHEN ext_id LIKE 'local-%' THEN ? ELSE ext_id END
         WHERE id=?`,
                ).run(m.cliMsgId ?? null, m.msgType ?? null, m.sentAtMs ?? null, m.ttl ?? null, m.contentJson ?? null, m.media ? JSON.stringify(m.media) : null, m.extId, rowId);
      };
      if (m.isSelf) {
        const byExt = (await db.prepare('SELECT id FROM zalo_messages WHERE account_id=? AND ext_id=?').get(m.accountId, m.extId)) as { id: number } | undefined;
        if (byExt) { await enrich(byExt.id); return { outcome: 'duplicate', conversationId: conv.id }; }
        const since = new Date(Date.now() - 60_000).toISOString();
        const dup = (await db.prepare("SELECT id FROM zalo_messages WHERE thread_id=? AND sender IN ('operator','agent') AND (text=? OR (kind=? AND kind<>'text')) AND sent_at>=? AND cli_msg_id IS NULL ORDER BY id DESC LIMIT 1").get(th.id, m.text, m.msgKind, since)) as { id: number } | undefined;
        if (dup) { await enrich(dup.id); return { outcome: 'duplicate', conversationId: conv.id }; }
      }

      const sender = m.isSelf ? 'self' : 'customer';
      const ins = await db
            .prepare('INSERT OR IGNORE INTO zalo_messages (account_id, thread_id, ext_id, sender, kind, text, sent_at, mentions_me, quote_of_mine, sender_name, sender_uid, cli_msg_id, msg_type, ts_ms, ttl, content_json, quote_json, media_json, urgency) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .run(m.accountId, th.id, m.extId, sender, m.msgKind, m.text, new Date(m.sentAtMs).toISOString(), m.mentionsMe ? 1 : 0, m.quoteOfMine ? 1 : 0, m.kind === 'group' && !m.isSelf ? m.senderName : '', m.senderUid ?? '',
              m.cliMsgId ?? null, m.msgType ?? null, m.sentAtMs, m.ttl ?? null, m.contentJson ?? null, m.quote ? JSON.stringify(m.quote) : null, m.media ? JSON.stringify(m.media) : null, m.urgency ?? 0);
      if (ins.changes === 0) return { outcome: 'duplicate', conversationId: conv.id };
      const msgId = Number(ins.lastInsertRowid);

      if (m.kind === 'group' && !m.isSelf && m.senderUid) await db.prepare('INSERT OR IGNORE INTO zalo_group_members (account_id, thread_id, uid) VALUES (?, ?, ?)').run(m.accountId, th.id, m.senderUid);
      await db.prepare("UPDATE zalo_threads SET last_message_at = MAX(COALESCE(last_message_at, ''), ?) WHERE id=?").run(new Date(m.sentAtMs).toISOString(), th.id);

      if (m.isSelf) {
        // Người thật trả lời từ điện thoại: bot nhường, nháp đang chờ không còn hợp.
        await db.prepare("UPDATE care_conversations SET status='waiting', unread=0, last_human_at_ms=? WHERE id=?").run(m.sentAtMs, conv.id);
        await db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conv.id);
      } else {
        await db.prepare("UPDATE care_conversations SET status='reply', unread=unread+1 WHERE id=?").run(conv.id);
        if (m.kind === 'dm') {
          if (isOptOut(m.text)) {
            await db.prepare('INSERT OR IGNORE INTO zalo_optouts (account_id, thread_id) VALUES (?, ?)').run(m.accountId, th.id);
            await db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conv.id);
            await logActivity(ctx, conv.id, 'optout', 'Khách nhờ không nhắn nữa');
          } else if (matchesHandoff(m.text, settings.handoffKeywords)) {
            await db.prepare("UPDATE care_conversations SET needs_human=1 WHERE id=?").run(conv.id);
            await db.prepare("UPDATE care_drafts SET status='discarded' WHERE conversation_id=? AND status='open'").run(conv.id);
            await logActivity(ctx, conv.id, 'handoff', 'Khách đòi gặp người thật');
          }
        }
      }
      const thr = (await db.prepare('SELECT name, avatar FROM zalo_threads WHERE id=?').get(th.id)) as { name: string; avatar: string | null };
      needProfile = !thr.name || !thr.avatar;
      void msgId;
      return { outcome: 'stored', conversationId: conv.id };
    })();

  if (result.outcome === 'stored' && result.conversationId) {
    if (m.kind === 'group' && !m.isSelf && m.senderUid) hooks.resolvePerson?.(m.accountId, m.senderUid);
    // Nhóm: chỉ gom khi bị @nhắc hoặc có người trả lời tin của mình.
    if (!m.isSelf && (m.kind === 'dm' || m.mentionsMe || m.quoteOfMine)) hooks.onCustomerMessage?.(result.conversationId);
    // Agent ngoài (AIOS_AGENT_WEBHOOK_URL): báo tin khách 1-1 mới. Không cấu hình thì không làm gì.
    if (needProfile && hooks.lookupProfile && mayLookup(ctx, `${m.accountId}:${m.peerId}`)) {
      void hooks.lookupProfile(m.accountId, m.peerId, m.kind).then(async (p) => {
        if (!p) return;
        await db.prepare("UPDATE zalo_threads SET name=CASE WHEN name='' THEN COALESCE(?, name) ELSE name END, avatar=COALESCE(?, avatar), phone=COALESCE(?, phone), member_count=COALESCE(?, member_count) WHERE account_id=? AND peer_id=?")
                    .run(p.name ?? null, p.avatar ?? null, p.phone ?? null, p.memberCount ?? null, m.accountId, m.peerId);
      }).catch(() => {});
    }
  }
  return result;
}

/** Tìm tin của nick theo id Zalo (msgId toàn cục) hoặc id client. */
async function findMessage(ctx: ServerContext, accountId: string, extId: unknown, cliId: unknown): Promise<{ id: number } | undefined> {
  const e = extId === undefined || extId === null ? '' : String(extId);
  const c = cliId === undefined || cliId === null ? '' : String(cliId);
  if (e && e !== '0') {
    const r = (await ctx.db.prepare('SELECT id FROM zalo_messages WHERE account_id=? AND ext_id=?').get(accountId, e)) as { id: number } | undefined;
    if (r) return r;
  }
  if (c && c !== '0') return (await ctx.db.prepare('SELECT id FROM zalo_messages WHERE account_id=? AND cli_msg_id=?').get(accountId, c)) as { id: number } | undefined;
  return undefined;
}

/** Sự kiện cảm xúc của listener (kể cả cảm xúc của chính nick, echo về). Cảm xúc lạ hoặc tin không có trong app: bỏ qua. */
export async function ingestReaction(ctx: ServerContext, accountId: string, raw: any): Promise<boolean> {
  const d = raw?.data;
  if (!d) return false;
  const target = d.content?.rMsg?.[0];
  const msg = await findMessage(ctx, accountId, target?.gMsgID, target?.cMsgID);
  if (!msg) return false;
  const reactor = raw.isSelf ? accountId : String(d.uidFrom ?? '');
  if (!reactor || reactor === '0') return false;
  const icon = String(d.content?.rIcon ?? '');
  if (icon === '') { // rIcon rỗng = gỡ cảm xúc
    await ctx.db.prepare('DELETE FROM zalo_reactions WHERE message_id=? AND reactor_uid=?').run(msg.id, reactor);
    return true;
  }
  const emoji = iconToEmoji(icon);
  if (!emoji) return false;
  await ctx.db.prepare("INSERT INTO zalo_reactions (account_id, message_id, reactor_uid, emoji, at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(message_id, reactor_uid) DO UPDATE SET emoji=excluded.emoji, at=excluded.at")
        .run(accountId, msg.id, reactor, emoji);
  return true;
}

/** Sự kiện thu hồi: đánh dấu tin gốc (globalMsgId/cliMsgId nằm trong content, không phải msgId của gói thu hồi). */
export async function ingestUndo(ctx: ServerContext, accountId: string, raw: any): Promise<boolean> {
  const c = raw?.data?.content;
  const msg = await findMessage(ctx, accountId, c?.globalMsgId, c?.cliMsgId);
  if (!msg) return false;
  await ctx.db.prepare('UPDATE zalo_messages SET recalled=1 WHERE id=?').run(msg.id);
  return true;
}
