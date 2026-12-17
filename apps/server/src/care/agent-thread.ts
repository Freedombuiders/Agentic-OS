// Hội thoại ở dạng gọn cho agent ngoài (webhook, REST /api/hooks/agent, MCP care). Tách riêng để không vòng import.
import type { ServerContext } from '../context.js';
import { ensureImageNotes, imageNotes } from './vision.js';
import { threadExtras } from './tags.js';
import { resolveEffective } from './assignment.js';
import { getRoute, isEscalated } from './agents.js';

/** Hội thoại ở dạng gọn cho agent: thông tin khách, thẻ, meta Pancake, N tin cuối (cũ -> mới). */
export async function agentThread(ctx: ServerContext, conversationId: number, limit = 30) {
  const db = ctx.db;
  const r = (await db.prepare(
    `SELECT c.id, c.status, c.needs_human, c.note, c.bot_id, c.escalated_at, c.escalated_reason, c.ai_mode_override, c.unread, t.id AS thread_id, t.account_id, t.kind, t.name, t.phone, t.peer_id, t.last_message_at,
       a.channel, a.label AS account_label
     FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id JOIN zalo_accounts a ON a.id=t.account_id WHERE c.id=?`,
  ).get(conversationId)) as any | undefined;
  if (!r) return null;
  const ex = (await threadExtras(ctx, [Number(r.thread_id)])).get(Number(r.thread_id));
  const { droppedBotId: _d, ...effective } = await resolveEffective(ctx, r, r.account_id, r.kind);
  const route = await getRoute(ctx, r.account_id);
  const escalated = isEscalated(r.escalated_at);
  const msgs = ((await db.prepare('SELECT id, sender, kind, text, sent_at, media_json, sender_name FROM zalo_messages WHERE thread_id=? ORDER BY sent_at DESC, id DESC LIMIT ?').all(r.thread_id, limit)) as any[]).reverse();
  // Ảnh khách gửi: phần AIOS đọc được (care/vision). Chỉ đọc ảnh mới khi lấy cả đoạn chat, không đọc khi liệt kê.
  const imgIds = msgs.filter((m) => m.sender === 'customer' && m.kind !== 'text').map((m) => Number(m.id));
  const notes = limit > 1 ? await ensureImageNotes(ctx, imgIds) : await imageNotes(ctx, imgIds);
  return {
    id: Number(r.id),
    accountId: r.account_id as string,
    accountLabel: r.account_label as string,
    channel: r.channel as string, // 'pancake' | 'zalo'
    kind: r.kind as string,
    customer: { name: r.name as string, phone: (r.phone ?? null) as string | null },
    status: r.status as string,
    needsHuman: !!r.needs_human,
    note: (r.note ?? '') as string,
    unread: Number(r.unread) || 0,
    /** Bot GenBot của AIOS đang bật cho hội thoại này không (bật thì agent ngoài nên đứng yên để tránh trả lời đôi). */
    // Đang chờ người (needs_human): agent chỉ soạn nháp, không tự gửi.
    builtinBot: { mode: r.needs_human && effective.mode === 'on' ? 'draft' : effective.mode, botName: effective.botName },
    /** Ai đang trực hội thoại: 'sdk' = agent ngoài, 'genbot' = bot GenBot (page dùng GenBot hoặc đã chuyển ca). */
    handledBy: route.engine === 'sdk' && !escalated ? 'sdk' : 'genbot',
    escalation: escalated ? { at: r.escalated_at as string, reason: (r.escalated_reason ?? '') as string } : null,
    tags: ex?.tags ?? [],
    pancake: ex?.pancake ?? null,
    lastMessageAt: r.last_message_at as string | null,
    messages: msgs.map((m) => {
      let media: { url: string | null; name: string | null } | null = null;
      try { const x = m.media_json ? JSON.parse(m.media_json) : null; if (x) media = { url: x.url ?? null, name: x.name ?? null }; } catch { /* bỏ */ }
      return { id: Number(m.id), from: m.sender === 'customer' ? 'customer' : m.sender === 'agent' ? 'bot' : 'staff', kind: m.kind as string, text: (m.text ?? '') as string, media, imageNote: notes.get(Number(m.id)) ?? null, sentAt: m.sent_at as string };
    }),
  };
}

