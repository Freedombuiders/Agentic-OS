import { Hono } from 'hono';
import { CareQuickReplyCreateSchema, CareTagCreateSchema, CareThreadTagsBodySchema, CareAssignBulkSchema, CareSimulateBodySchema, CareReactBodySchema, CareStickerSendBodySchema, type CareMember, type CareStickerItem, CareAssignmentSchema, CareRulesSchema, type CareActivity, type CareAction, CareDraftApproveBodySchema, CareSendBodySchema, CareThreadPatchSchema, type CareBotImage, type CareDraft, type CareMessage, type CareThread } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { botImageFile, runBotTurn, simulateBotTurn } from './bot.js';
import { fetchQuickReplyImage, loadDraftImages } from './quick-reply-media.js';
import fs from 'node:fs';
import path from 'node:path';
import { botExists, getAssignment, modeFromDb, modeToDb, resolveEffective, setAssignment } from './assignment.js';
import { sendImagesInConversation, sendInConversation, sendStickerInConversation } from './outbox.js';
import { RECALL_WINDOW_MS, resolveMessageContent } from '../zalo/chat-util.js';
import { getBotStatus, getCareRules, setCareRules, logActivity } from './settings.js';
import { wireCare } from './wire.js';
import { agentTarget } from './agents.js';
import { simulateAgent } from './agent-notify.js';
import { seqMap } from "../lib/seq.js";
import { getPancake } from '../pancake/service.js';
import { matchesThreadFilter, parseThreadFilter } from './thread-filters.js';
import { createLocalQuickReply, createLocalTag, deleteLocalQuickReply, listQuickReplies, listTags, threadExtras, type ThreadExtras } from './tags.js';
import { recordFeedback } from '../bot-learning/service.js';

const THREAD_SQL = `
  SELECT c.id, t.account_id, t.kind, t.name, t.avatar, t.phone, t.member_count, t.last_message_at, c.unread, c.status, c.bot_id, c.ai_mode_override, c.needs_human, c.note, t.id AS thread_id,
    EXISTS(SELECT 1 FROM zalo_optouts o WHERE o.account_id=t.account_id AND o.thread_id=t.id) AS opted_out,
    EXISTS(SELECT 1 FROM care_drafts d WHERE d.conversation_id=c.id AND d.status='open') AS has_draft,
    (SELECT text FROM zalo_messages m WHERE m.thread_id=t.id ORDER BY m.sent_at DESC, m.id DESC LIMIT 1) AS preview,
    (SELECT kind FROM zalo_messages m WHERE m.thread_id=t.id ORDER BY m.sent_at DESC, m.id DESC LIMIT 1) AS preview_kind,
    (SELECT sender FROM zalo_messages m WHERE m.thread_id=t.id ORDER BY m.sent_at DESC, m.id DESC LIMIT 1) AS last_sender,
    (SELECT platform FROM pancake_pages pp WHERE pp.account_id=t.account_id) AS pk_platform
  FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id`;

// Ảnh thành viên để ghép ảnh nhóm: tối đa 4, ưu tiên người mới nhắn trong nhóm. Chỉ tra cho tối đa MAX_COLLAGE nhóm mỗi lần.
const MAX_COLLAGE = 100;
async function memberAvatars(ctx: ServerContext, accountId: string, threadId: number): Promise<string[]> {
  const recent = ((await ctx.db.prepare("SELECT DISTINCT sender_uid AS u FROM (SELECT sender_uid FROM zalo_messages WHERE thread_id=? AND sender_uid<>'' ORDER BY id DESC LIMIT 60)").all(threadId)) as { u: string }[]).map((x) => x.u);
  const rows = (await ctx.db.prepare(
      `SELECT p.avatar FROM zalo_group_members g JOIN zalo_people p ON p.account_id=g.account_id AND p.uid=g.uid
     WHERE g.account_id=? AND g.thread_id=? AND p.avatar IS NOT NULL AND p.avatar<>''
     ORDER BY (g.uid IN (SELECT value FROM json_each(?))) DESC, g.uid LIMIT 4`,
    ).all(accountId, threadId, JSON.stringify(recent))) as { avatar: string }[];
  return rows.map((x) => x.avatar);
}

async function toThread(ctx: ServerContext, r: any, withAvatars = true, extras?: ThreadExtras): Promise<CareThread> {
  const ex = extras ?? (await threadExtras(ctx, [r.thread_id])).get(Number(r.thread_id)) ?? { tags: [], pancake: null };
  const { droppedBotId: _d, ...effective } = await resolveEffective(ctx, r, r.account_id, r.kind);
  const preview = r.preview || (r.preview_kind && r.preview_kind !== 'text' ? `[${r.preview_kind === 'image' ? 'Ảnh' : r.preview_kind === 'file' ? 'Tệp' : r.preview_kind === 'sticker' ? 'Sticker' : r.preview_kind === 'video' ? 'Video' : r.preview_kind === 'link' ? 'Liên kết' : 'Tin đính kèm'}]` : '');
  return {
    id: r.id, accountId: r.account_id, kind: r.kind, name: r.name || (r.kind === 'group' ? `Nhóm ${String(r.id)}` : `Khách ${String(r.id)}`), avatar: r.avatar, phone: r.phone, memberCount: r.member_count ?? null,
    preview, lastMessageAt: r.last_message_at, unread: r.unread, status: r.status, aiMode: effective.mode, botId: r.bot_id, aiModeOverride: modeFromDb(r.ai_mode_override), effective,
    needsHuman: !!r.needs_human, optedOut: !!r.opted_out, hasDraft: !!r.has_draft, note: r.note,
    memberAvatars: r.kind === 'group' && withAvatars ? await memberAvatars(ctx, r.account_id, r.thread_id) : [],
    tags: ex.tags, pancake: ex.pancake,
  };
}
function parseImages(j: string | null | undefined): CareBotImage[] {
  if (!j) return [];
  try {
    const a = JSON.parse(j) as unknown;
    return Array.isArray(a) ? a.filter((x): x is CareBotImage => !!x && typeof x.slug === 'string' && typeof x.name === 'string' && typeof x.url === 'string') : [];
  } catch {
    return [];
  }
}
const toDraft = (d: any): CareDraft => ({ id: d.id, conversationId: d.conversation_id, text: d.text, revision: d.revision, source: d.source === 'manual-request' ? 'manual-request' : 'bot', createdAt: d.created_at, images: parseImages(d.images_json) });

const ACTION_OF: Record<string, CareAction> = {
  'reply-sent': 'sent', 'reply-draft': 'draft', skip: 'skip', handoff: 'handoff', 'bot-error': 'error', 'no-bot': 'error', 'bad-json': 'error', 'send-error': 'error',
};

const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

/** Làm sạch tên tệp: bỏ đường dẫn/ký tự lạ, giữ đuôi; rỗng thì dùng tep.bin. */
function safeFilename(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? '').replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/^\.+/, '').trim().slice(-120);
  return /^[^.]+\.[^.]+$|\.[^.]+$/.test(base) && base.length > 2 ? base : 'tep.bin';
}


/** Cảm xúc của nhiều tin, gộp theo emoji (đếm + mình đã thả chưa). */
async function reactionsFor(ctx: ServerContext, accountId: string, ids: number[]): Promise<Map<number, CareMessage['reactions']>> {
  const out = new Map<number, CareMessage['reactions']>();
  if (ids.length === 0) return out;
  const rows = (await ctx.db.prepare(
      'SELECT message_id, emoji, COUNT(*) AS n, MAX(CASE WHEN reactor_uid=? THEN 1 ELSE 0 END) AS mine, MIN(at) AS first_at FROM zalo_reactions WHERE message_id IN (SELECT value FROM json_each(?)) GROUP BY message_id, emoji ORDER BY message_id, first_at, emoji',
    ).all(accountId, JSON.stringify(ids))) as { message_id: number; emoji: string; n: number; mine: number }[];
  for (const r of rows) {
    const list = out.get(r.message_id) ?? [];
    list.push({ emoji: r.emoji, count: r.n, mine: !!r.mine });
    out.set(r.message_id, list);
  }
  return out;
}

const hasZaloIds = (m: { ext_id: string; cli_msg_id: string | null }) => !!m.cli_msg_id && !!m.ext_id && !m.ext_id.startsWith('local-');
function canRecallRow(m: { sender: string; sent_at: string; ts_ms: number | null; recalled: number; ext_id: string; cli_msg_id: string | null }, now = Date.now()): boolean {
  if (m.sender === 'customer' || m.recalled || !hasZaloIds(m)) return false;
  const at = m.ts_ms ?? Date.parse(m.sent_at);
  return Number.isFinite(at) && now - at < RECALL_WINDOW_MS;
}
const parseJson = <T,>(s: string | null): T | null => { if (!s) return null; try { return JSON.parse(s) as T; } catch { return null; } };

async function buildMessage(ctx: ServerContext, thread: any, m: any, reactionMap: Map<number, CareMessage['reactions']>): Promise<CareMessage> {
  const recalled = !!m.recalled;
  let quote: CareMessage['quote'] = null;
  const q = parseJson<{ ownerId: string; globalMsgId: string; cliMsgId: string; text: string; fromName: string }>(m.quote_json);
  if (q) {
    const target = (await ctx.db.prepare("SELECT id, sender, sender_name, sender_uid FROM zalo_messages WHERE thread_id=? AND ((ext_id=? AND ?<>'') OR (cli_msg_id=? AND ?<>'')) LIMIT 1")
          .get(thread.thread_id, q.globalMsgId, q.globalMsgId, q.cliMsgId, q.cliMsgId)) as { id: number; sender: string; sender_name: string; sender_uid: string } | undefined;
    const fromMe = String(q.ownerId) === thread.account_id;
    let name = fromMe ? 'Bạn' : q.fromName || target?.sender_name || '';
    if (!name && !fromMe) {
      const uid = target?.sender_uid || q.ownerId;
      name = ((await ctx.db.prepare('SELECT name FROM zalo_people WHERE account_id=? AND uid=?').get(thread.account_id, uid)) as { name: string } | undefined)?.name || (thread.kind === 'dm' ? thread.name : '') || '';
    }
    quote = { messageId: target?.id ?? null, senderName: name, fromMe, text: q.text ?? '' };
  }
  const media = recalled ? null : parseJson<CareMessage['media']>(m.media_json);
  const resolved = recalled ? { kind: m.kind, text: '', link: null } : resolveMessageContent(m.kind, m.msg_type, m.text, parseJson<unknown>(m.content_json));
  const ids = hasZaloIds(m) && !recalled;
  return {
    id: m.id, sender: m.sender, kind: resolved.kind, text: resolved.text, sentAt: m.sent_at, senderName: m.sender_name ?? '', senderAvatar: m.sender_avatar ?? null,
    quote, reactions: recalled ? [] : reactionMap.get(m.id) ?? [], recalled, media, link: resolved.link, urgency: m.urgency === 1 || m.urgency === 2 ? m.urgency : 0,
    canReact: ids, canRecall: canRecallRow(m),
  };
}

/** Mount tại /api/care (xem app.ts). */
export function careRoutes(ctx: ServerContext): Hono {
  wireCare(ctx);
  const r = new Hono();
  const db = ctx.db;

  r.get('/overview', async (c) => {
    const bs = await getBotStatus(ctx);
    const n = ((await db.prepare("SELECT COUNT(*) AS n FROM care_conversations WHERE status='reply'").get()) as { n: number }).n;
    return c.json({ botMissing: bs.missing, botMessage: bs.message, needReply: n });
  });

  r.get('/threads', async (c) => {
    const tab = c.req.query('tab') ?? 'all';
    const q = (c.req.query('q') ?? '').trim().toLowerCase();
    const unreadOnly = c.req.query('unread') === '1';
    const account = c.req.query('account');
    const overrideOnly = c.req.query('override') === '1';
    const kind = c.req.query('kind');
    const f = parseThreadFilter((k) => c.req.query(k));
    // Có lọc/tìm thì quét rộng hơn (page Pancake dễ quá 500 hội thoại), trả tối đa 500 dòng.
    const narrowing = !!(q || unreadOnly || account || Object.keys(f).some((k) => k !== 'tagMode'));
    const rows = (await db.prepare(`${THREAD_SQL} ORDER BY t.last_message_at DESC, c.id DESC LIMIT ${narrowing ? 5000 : 500}`).all()) as any[];
    const base = rows
              .filter((x) => !account || x.account_id === account)
              .filter((x) => (kind === 'group' || kind === 'dm' ? x.kind === kind : true))
              .filter((x) => (tab === 'all' ? true : x.status === tab) && (!unreadOnly || x.unread > 0))
              .filter((x) => !overrideOnly || x.bot_id != null || x.ai_mode_override != null)
              .filter((x) => q === '' || `${x.name} ${x.phone ?? ''} ${x.preview ?? ''}`.toLowerCase().includes(q));
    const extras = await threadExtras(ctx, base.map((x) => Number(x.thread_id)));
    const picked = base.filter((x) => matchesThreadFilter(x, extras.get(Number(x.thread_id)), f)).slice(0, 500);
    const list = await seqMap(picked, async (x, i) => await toThread(ctx, x, i < MAX_COLLAGE, extras.get(Number(x.thread_id))));
    return c.json({ threads: list });
  });

  // Nhân viên Pancake của page (để lọc theo người phụ trách).
  r.get('/staff', async (c) => {
    const account = c.req.query('account');
    const args = account ? [account] : [];
    const where = account ? 'WHERE account_id=?' : '';
    const rows = (await db.prepare(`SELECT account_id, user_id, name FROM pancake_staff ${where} ORDER BY name`).all(...args)) as { account_id: string; user_id: string; name: string }[];
    // Pancake không trả người phụ trách/mã quảng cáo cho mọi page: giao diện chỉ hiện mục lọc khi có dữ liệu.
    const has = (await db.prepare(
      `SELECT COUNT(*) FILTER (WHERE assignee_ids NOT IN ('[]','')) AS a, COUNT(*) FILTER (WHERE ad_ids NOT IN ('[]','')) AS ad, COUNT(*) FILTER (WHERE post_id IS NOT NULL) AS p FROM pancake_threads ${where}`,
    ).get(...args)) as { a: number; ad: number; p: number };
    return c.json({
      staff: rows.map((x) => ({ accountId: x.account_id, id: x.user_id, name: x.name })),
      hasAssignments: Number(has.a) > 0, hasAds: Number(has.ad) > 0, hasPosts: Number(has.p) > 0,
    });
  });

  // Giả lập: không đọc/ghi hội thoại thật, không gửi Zalo.
  r.post('/simulate', async (c) => {
    const p = CareSimulateBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    if (p.data.agentId) {
      const target = await agentTarget(ctx, p.data.agentId);
      if (!target) return c.json({ error: 'Agent này đang tắt hoặc không còn.' }, 400);
      return c.json(await simulateAgent(ctx, target, p.data));
    }
    if (p.data.botId && !botExists(ctx, p.data.botId)) return c.json({ error: 'Bot này không còn tồn tại.' }, 400);
    return c.json(await simulateBotTurn(ctx, p.data));
  });

  // Giao nhiều hội thoại (thường là nhóm) cho một bot cùng lúc; botId null = bỏ giao.
  r.post('/threads/assign', async (c) => {
    const p = CareAssignBulkSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    const { ids, botId } = p.data;
    if (botId && !botExists(ctx, botId)) return c.json({ error: 'Bot này không còn tồn tại.' }, 400);
    const up = db.prepare('UPDATE care_conversations SET bot_id=? WHERE id=?');
    let changed = 0;
    db.transaction(() => { for (const id of ids) changed += (up.run(botId, id)).changes; })();
    return c.json({ ok: true, changed });
  });

  const loadThread = async (id: number) => (await db.prepare(`${THREAD_SQL} WHERE c.id=?`).get(id)) as any | undefined;

  r.get('/threads/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const row = await loadThread(id);
    if (!row) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    const rows = ((await db.prepare(`SELECT m.id, m.sender, m.kind, m.text, m.sent_at, m.sender_name, m.account_id, m.ext_id, m.cli_msg_id, m.msg_type, m.ts_ms, m.content_json, m.quote_json, m.media_json, m.urgency, m.recalled,
        CASE WHEN m.sender<>'customer' THEN NULL ELSE COALESCE(
          NULLIF((SELECT p.avatar FROM zalo_people p WHERE p.account_id=m.account_id AND p.uid=m.sender_uid AND m.sender_uid<>''), ''),
          NULLIF((SELECT p.avatar FROM zalo_group_members g JOIN zalo_people p ON p.account_id=g.account_id AND p.uid=g.uid WHERE m.sender_uid='' AND m.sender_name<>'' AND g.account_id=m.account_id AND g.thread_id=m.thread_id AND p.name=m.sender_name AND p.avatar IS NOT NULL AND p.avatar<>'' LIMIT 1), '')
        ) END AS sender_avatar
      FROM zalo_messages m WHERE m.thread_id=? ORDER BY m.sent_at DESC, m.id DESC LIMIT 100`).all(row.thread_id)) as any[]).reverse();
    const reactionMap = await reactionsFor(ctx, row.account_id, rows.map((m) => m.id));
    const msgs = await seqMap(rows, async (m): Promise<CareMessage> => await buildMessage(ctx, row, m, reactionMap));
    const d = await db.prepare("SELECT * FROM care_drafts WHERE conversation_id=? AND status='open' ORDER BY id DESC LIMIT 1").get(id);
    return c.json({ thread: await toThread(ctx, row), messages: msgs, draft: d ? toDraft(d) : null });
  });

  r.get('/accounts/:id/assignment', async (c) => {
    const id = c.req.param('id');
    if (!await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return c.json({ error: 'Không tìm thấy nick Zalo.' }, 404);
    return c.json(await getAssignment(ctx, id));
  });

  r.put('/accounts/:id/assignment', async (c) => {
    const id = c.req.param('id');
    if (!await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return c.json({ error: 'Không tìm thấy nick Zalo.' }, 404);
    const p = CareAssignmentSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    for (const b of [p.data.dm.botId, p.data.group.botId]) if (b && !botExists(ctx, b)) return c.json({ error: 'Bot này không còn tồn tại.' }, 400);
    await setAssignment(ctx, id, p.data);
    return c.json(await getAssignment(ctx, id));
  });

  r.post('/threads/:id/read', async (c) => {
    const id = Number(c.req.param('id'));
    await db.prepare('UPDATE care_conversations SET unread=0 WHERE id=?').run(id);
    // Page Pancake: đánh dấu đọc trên Pancake luôn (chạy nền, lỗi chỉ ghi log).
    const row = (await db.prepare('SELECT thread_id FROM care_conversations WHERE id=?').get(id)) as { thread_id: number } | undefined;
    if (row) void getPancake(ctx).markReadRemote(row.thread_id);
    return c.json({ ok: true });
  });

  // ---------- thẻ ----------
  r.get('/tags', async (c) => c.json({ tags: await listTags(ctx, c.req.query('account') || null) }));
  r.post('/tags', async (c) => {
    const p = CareTagCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Tên thẻ không hợp lệ.' }, 400);
    if (!await db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(p.data.accountId)) return c.json({ error: 'Không tìm thấy nick/page.' }, 404);
    return c.json({ tag: await createLocalTag(ctx, p.data) }, 201);
  });
  // Đổi toàn bộ thẻ của hội thoại. Thẻ Pancake được gắn/gỡ trên Pancake trước.
  r.put('/threads/:id/tags', async (c) => {
    const p = CareThreadTagsBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    const row = await loadThread(Number(c.req.param('id')));
    if (!row) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    const res = await getPancake(ctx).setThreadTags(Number(row.thread_id), [...new Set(p.data.tagIds)]);
    if (!res.ok) return c.json({ error: res.error }, res.status);
    return c.json({ thread: await toThread(ctx, row) });
  });

  // ---------- mẫu trả lời nhanh ----------
  r.get('/quick-replies', async (c) => c.json({ quickReplies: await listQuickReplies(ctx, c.req.query('account') || null) }));
  r.post('/quick-replies', async (c) => {
    const p = CareQuickReplyCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Mẫu trống hoặc quá dài.' }, 400);
    return c.json({ quickReply: await createLocalQuickReply(ctx, p.data) }, 201);
  });
  // Ảnh của mẫu (mẫu Pancake chỉ lưu URL): tải qua AIOS để hộp thư xem và ô soạn gửi kèm.
  r.get('/quick-replies/:id/images/:n', async (c) => {
    try {
      const f = await fetchQuickReplyImage(ctx, Number(c.req.param('id')), Number(c.req.param('n')));
      return c.body(new Uint8Array(f.data), 200, { 'content-type': f.type, 'cache-control': 'private, max-age=3600', 'content-disposition': `inline; filename="${f.filename}"` });
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : 'Không tải được ảnh mẫu.' }, 404);
    }
  });
  r.delete('/quick-replies/:id', async (c) => (await deleteLocalQuickReply(ctx, Number(c.req.param('id'))) ? c.json({ ok: true }) : c.json({ error: 'Chỉ xoá được mẫu tạo trong AIOS (mẫu Pancake sửa trên Pancake).' }, 404)));

  r.patch('/threads/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const row = await loadThread(id);
    if (!row) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    const p = CareThreadPatchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    const v = p.data;
    if (v.botId && !botExists(ctx, v.botId)) return c.json({ error: 'Bot này không còn tồn tại.' }, 400);
    db.transaction(() => {
            if (v.aiMode !== undefined) db.prepare('UPDATE care_conversations SET ai_mode_override=? WHERE id=?').run(v.aiMode === null ? null : modeToDb(v.aiMode), id);
            if (v.botId !== undefined) db.prepare('UPDATE care_conversations SET bot_id=? WHERE id=?').run(v.botId, id);
            if (v.status) db.prepare('UPDATE care_conversations SET status=? WHERE id=?').run(v.status, id);
            if (v.note !== undefined) db.prepare('UPDATE care_conversations SET note=? WHERE id=?').run(v.note, id);
            if (v.needsHuman !== undefined) db.prepare('UPDATE care_conversations SET needs_human=? WHERE id=?').run(v.needsHuman ? 1 : 0, id);
            if (v.optedOut === true) db.prepare('INSERT OR IGNORE INTO zalo_optouts (account_id, thread_id) VALUES (?, ?)').run(row.account_id, row.thread_id);
            if (v.optedOut === false) db.prepare('DELETE FROM zalo_optouts WHERE account_id=? AND thread_id=?').run(row.account_id, row.thread_id);
          })();
    return c.json({ thread: await toThread(ctx, await loadThread(id)) });
  });

  r.post('/threads/:id/messages', async (c) => {
    const p = CareSendBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ ok: false, code: 'BAD_REQUEST', error: 'Tin nhắn trống hoặc thiếu requestId.' }, 400);
    const res = await sendInConversation(ctx, getZaloManager(ctx), Number(c.req.param('id')), p.data.text, 'manual', p.data.requestId, undefined, { replyToId: p.data.replyToId, mentions: p.data.mentions, urgency: p.data.urgency });
    return c.json(res.body, res.status);
  });

  // Gửi 1 ảnh/tệp (multipart/form-data): file, requestId, caption?
  r.post('/threads/:id/attachments', async (c) => {
    const bad = (status: 400 | 413, code: string, error: string) => c.json({ ok: false, code, error }, status);
    const body = await c.req.parseBody().catch(() => null);
    const file = body?.file;
    const requestId = typeof body?.requestId === 'string' ? body.requestId : '';
    const caption = typeof body?.caption === 'string' ? body.caption.trim() : '';
    if (!(file instanceof File) || requestId.length < 8 || requestId.length > 80 || caption.length > 2000) {
      return bad(400, 'BAD_REQUEST', 'Thiếu tệp hoặc requestId, hoặc chú thích quá dài.');
    }
    if (file.size === 0) return bad(400, 'BAD_REQUEST', 'Tệp rỗng.');
    if (file.size > MAX_ATTACHMENT_BYTES) return bad(413, 'TOO_LARGE', 'Tệp quá lớn (tối đa 25 MB).');
    const filename = safeFilename(file.name);
    const kind = /^image\/(png|jpe?g|gif|webp)$/i.test(file.type) ? 'image' : 'file';
    const data = Buffer.from(await file.arrayBuffer());
    const res = await sendInConversation(ctx, getZaloManager(ctx), Number(c.req.param('id')), caption, 'manual', requestId, { data, filename, kind });
    return c.json(res.body, res.status);
  });


  // ---------- tính năng chat kiểu Zalo Web ----------

  const loadMessage = async (id: number) => (await db.prepare(
      `SELECT m.id, m.account_id, m.thread_id, m.sender, m.ext_id, m.cli_msg_id, m.recalled, m.sent_at, m.ts_ms FROM zalo_messages m WHERE m.id=?`,
    ).get(id)) as { id: number; account_id: string; thread_id: number; sender: string; ext_id: string; cli_msg_id: string | null; recalled: number; sent_at: string; ts_ms: number | null } | undefined;
  const fail = (code: string, error: string) => ({ ok: false as const, code, error });

  r.post('/messages/:msgId/reactions', async (c) => {
    const p = CareReactBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json(fail('BAD_REQUEST', 'Cảm xúc không hợp lệ.'), 400);
    const m = await loadMessage(Number(c.req.param('msgId')));
    if (!m) return c.json(fail('NOT_FOUND', 'Không tìm thấy tin nhắn.'), 404);
    if (m.recalled) return c.json(fail('RECALLED', 'Tin này đã bị thu hồi.'), 422);
    if (!hasZaloIds(m)) return c.json(fail('NO_ZALO_ID', 'Tin này chưa đủ thông tin Zalo để thả cảm xúc (tin cũ hoặc vừa gửi, chờ vài giây).'), 422);
    const res = await getZaloManager(ctx).react(m.account_id, m.thread_id, { extId: m.ext_id, cliMsgId: m.cli_msg_id! }, p.data.emoji);
    if (!res.ok) return c.json(fail(res.code, res.message), 422);
    if (p.data.emoji === null) await db.prepare('DELETE FROM zalo_reactions WHERE message_id=? AND reactor_uid=?').run(m.id, m.account_id);
    else await db.prepare("INSERT INTO zalo_reactions (account_id, message_id, reactor_uid, emoji, at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(message_id, reactor_uid) DO UPDATE SET emoji=excluded.emoji, at=excluded.at").run(m.account_id, m.id, m.account_id, p.data.emoji);
    return c.json({ ok: true, reactions: (await reactionsFor(ctx, m.account_id, [m.id])).get(m.id) ?? [] });
  });

  r.post('/messages/:msgId/recall', async (c) => {
    const m = await loadMessage(Number(c.req.param('msgId')));
    if (!m) return c.json(fail('NOT_FOUND', 'Không tìm thấy tin nhắn.'), 404);
    if (m.sender === 'customer') return c.json(fail('NOT_OWN', 'Chỉ thu hồi được tin do bạn gửi.'), 422);
    if (m.recalled) return c.json(fail('RECALLED', 'Tin này đã được thu hồi.'), 422);
    if (!hasZaloIds(m)) return c.json(fail('NO_ZALO_ID', 'Tin này chưa đủ thông tin Zalo để thu hồi (tin cũ hoặc vừa gửi, chờ vài giây).'), 422);
    if (!canRecallRow({ ...m }) ) return c.json(fail('EXPIRED', 'Đã quá hạn thu hồi tin (Zalo chỉ cho thu hồi trong khoảng 24 giờ).'), 422);
    const res = await getZaloManager(ctx).recall(m.account_id, m.thread_id, { extId: m.ext_id, cliMsgId: m.cli_msg_id! });
    if (!res.ok) return c.json(fail(res.code, res.message), 422);
    await db.prepare('UPDATE zalo_messages SET recalled=1 WHERE id=?').run(m.id);
    return c.json({ ok: true });
  });

  r.post('/threads/:id/sticker', async (c) => {
    const p = CareStickerSendBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json(fail('BAD_REQUEST', 'Sticker không hợp lệ hoặc thiếu requestId.'), 400);
    const { requestId, ...sticker } = p.data;
    const res = await sendStickerInConversation(ctx, getZaloManager(ctx), Number(c.req.param('id')), sticker, 'manual', requestId);
    return c.json(res.body, res.status);
  });

  // ?q= từ khoá (rỗng = gợi ý mặc định), ?account= nick dùng để tra (mặc định nick đầu đang kết nối).
  r.get('/stickers', async (c) => {
    try {
      const items: CareStickerItem[] | null = await getZaloManager(ctx).searchStickers(c.req.query('account') || undefined, c.req.query('q') ?? '');
      if (!items) return c.json({ error: 'Chưa có nick Zalo nào đang kết nối để tìm sticker.' }, 409);
      return c.json(items);
    } catch (e) {
      return c.json({ error: `Không tải được sticker: ${e instanceof Error ? e.message : String(e)}` }, 502);
    }
  });

  r.get('/threads/:id/members', async (c) => {
    const row = await loadThread(Number(c.req.param('id')));
    if (!row) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    if (row.kind !== 'group') return c.json([] as CareMember[]);
    const rows = (await db.prepare(
          `SELECT g.uid, p.name, p.avatar FROM zalo_group_members g LEFT JOIN zalo_people p ON p.account_id=g.account_id AND p.uid=g.uid
       WHERE g.account_id=? AND g.thread_id=? AND g.uid<>? ORDER BY (p.name IS NULL OR p.name=''), p.name COLLATE NOCASE, g.uid`,
        ).all(row.account_id, row.thread_id, row.account_id)) as { uid: string; name: string | null; avatar: string | null }[];
    return c.json(rows.map((x): CareMember => ({ uid: x.uid, name: x.name || `Thành viên ${x.uid.slice(-4)}`, avatar: x.avatar || null })));
  });

  r.post('/threads/:id/ask-bot', async (c) => {
    const id = Number(c.req.param('id'));
    if (!await loadThread(id)) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    const res = await runBotTurn(ctx, id, { manual: true });
    return c.json(res);
  });

  r.post('/drafts/:id/approve', async (c) => {
    const id = Number(c.req.param('id'));
    const p = CareDraftApproveBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ ok: false, code: 'BAD_REQUEST', error: 'Thiếu requestId.' }, 400);
    const d = (await db.prepare('SELECT * FROM care_drafts WHERE id=?').get(id)) as any;
    if (!d || d.status !== 'open') return c.json({ ok: false, code: 'GONE', error: 'Nháp này không còn chờ duyệt (đã gửi, bỏ hoặc bị thay).' }, 409);
    if (p.data.expectedRevision !== undefined && p.data.expectedRevision !== d.revision) {
      return c.json({ ok: false, code: 'STALE', error: 'Nháp vừa đổi, tải lại rồi duyệt lại.' }, 409);
    }
    const originalText: string = d.text;
    let text: string = d.text;
    if (p.data.text !== undefined && p.data.text !== d.text) {
      text = p.data.text;
      await db.prepare('UPDATE care_drafts SET text=?, revision=revision+1 WHERE id=?').run(text, id);
    }
    const res = await sendInConversation(ctx, getZaloManager(ctx), d.conversation_id, text, 'approved', p.data.requestId);
    if (res.status === 200) {
      await db.prepare("UPDATE care_drafts SET status='approved' WHERE id=?").run(id);
      await logActivity(ctx, d.conversation_id, 'draft-approved', text === originalText ? 'Gửi nguyên văn' : 'Sửa rồi gửi');
      if (text.trim() !== originalText.trim()) {
        const meta = (await db.prepare(
          `SELECT t.name AS thread_name,
                  (SELECT m.text FROM zalo_messages m WHERE m.thread_id = t.id AND m.sender = 'customer' AND trim(m.text) <> '' ORDER BY m.id DESC LIMIT 1) AS last_customer
           FROM care_conversations c JOIN zalo_threads t ON t.id = c.thread_id WHERE c.id = ?`,
        ).get(d.conversation_id)) as { thread_name?: string; last_customer?: string | null } | undefined;
        const summary = [meta?.thread_name ? `Khách: ${meta.thread_name}` : null, meta?.last_customer ? `Hỏi: ${meta.last_customer.slice(0, 220)}` : null].filter(Boolean).join(' · ') || null;
        recordFeedback(ctx, {
          area: 'care',
          action: 'edited',
          botId: d.source || null,
          sourceRef: `care_draft:${id}`,
          contextSummary: summary,
          originalText,
          finalText: text,
        });
      }
      // Chữ đã đi thì gửi tiếp từng ảnh (mỗi ảnh một requestId riêng nên thử lại không gửi trùng).
      const keep = p.data.images;
      const imgs = parseImages(d.images_json).filter((im) => !keep || keep.includes(im.slug));
      // Tất cả ảnh đi trong MỘT tin Zalo (một khối ảnh), một requestId nên thử lại không gửi trùng.
      const { files, errors: imageErrors } = await loadDraftImages(ctx, imgs);
      if (files.length) {
        try {
          const ir = await sendImagesInConversation(ctx, getZaloManager(ctx), d.conversation_id, files, 'approved', `${p.data.requestId}:imgs`);
          if (ir.status !== 200) imageErrors.push(`Gửi ${files.length} ảnh: ${ir.body.ok ? 'lỗi' : ir.body.error}`);
        } catch (e) {
          imageErrors.push(`Gửi ${files.length} ảnh: ${e instanceof Error ? e.message : 'lỗi gửi ảnh'}`);
        }
      }
      if (imageErrors.length) await logActivity(ctx, d.conversation_id, 'image-error', imageErrors.join('; ').slice(0, 200));
      return c.json({ ...res.body, imageErrors }, res.status);
    }
    return c.json(res.body, res.status);
  });

  r.post('/drafts/:id/discard', async (c) => {
    const id = Number(c.req.param('id'));
    const body = (await c.req.json().catch(() => ({}))) as { reason?: unknown } | null;
    const reason = typeof body?.reason === 'string' && body.reason.trim() ? body.reason.trim() : null;
    const d = (await db.prepare("SELECT conversation_id, text, source FROM care_drafts WHERE id=? AND status='open'").get(id)) as
      | { conversation_id: number; text: string; source: string | null }
      | undefined;
    if (!d) return c.json({ error: 'Nháp này không còn chờ duyệt.' }, 409);
    await db.prepare("UPDATE care_drafts SET status='discarded' WHERE id=?").run(id);
    await logActivity(ctx, d.conversation_id, 'draft-discarded', 'Chủ bỏ nháp');
    const meta = (await db.prepare(
      `SELECT t.name AS thread_name,
              (SELECT m.text FROM zalo_messages m WHERE m.thread_id = t.id AND m.sender = 'customer' AND trim(m.text) <> '' ORDER BY m.id DESC LIMIT 1) AS last_customer
       FROM care_conversations c JOIN zalo_threads t ON t.id = c.thread_id WHERE c.id = ?`,
    ).get(d.conversation_id)) as { thread_name?: string; last_customer?: string | null } | undefined;
    const summary = [meta?.thread_name ? `Khách: ${meta.thread_name}` : null, meta?.last_customer ? `Hỏi: ${meta.last_customer.slice(0, 220)}` : null].filter(Boolean).join(' · ') || null;
    recordFeedback(ctx, {
      area: 'care',
      action: 'discarded',
      botId: d.source || null,
      sourceRef: `care_draft:${id}`,
      contextSummary: summary,
      originalText: d.text,
      reason,
    });
    return c.json({ ok: true });
  });

  r.get('/rules', (c) => c.json(getCareRules(ctx)));
  r.put('/rules', async (c) => {
    const p = CareRulesSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return c.json({ error: p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    setCareRules(ctx, p.data);
    return c.json(getCareRules(ctx));
  });

  // ?conversationId= lọc theo hội thoại, ?action=draft|skip|handoff|error lọc loại, ?before=<id>&limit= phân trang (id giảm dần).
  r.get('/activity', async (c) => {
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit')) || 50));
    const where = ["a.kind <> 'bot-used'"];
    const args: unknown[] = [];
    const conv = c.req.query('conversationId');
    if (conv) { where.push('a.conversation_id = ?'); args.push(Number(conv)); }
    const before = Number(c.req.query('before'));
    if (before > 0) { where.push('a.id < ?'); args.push(before); }
    const action = c.req.query('action');
    if (action && action !== 'all') {
      const kinds = (Object.entries(ACTION_OF).filter(([, v]) => v === action).map(([k]) => k));
      if (!kinds.length) return c.json({ error: 'Loại hành động không hợp lệ.' }, 400);
      where.push(`a.kind IN (${kinds.map(() => '?').join(',')})`); args.push(...kinds);
    }
    const rows = (await db.prepare(
          `SELECT a.id, a.conversation_id, a.kind, a.reason, a.at, t.name AS thread_name, t.kind AS thread_kind, z.label AS account_label,
         (SELECT u.reason FROM care_activity u WHERE u.conversation_id=a.conversation_id AND u.kind='bot-used' AND u.id<a.id ORDER BY u.id DESC LIMIT 1) AS used
       FROM care_activity a
       LEFT JOIN care_conversations cc ON cc.id=a.conversation_id
       LEFT JOIN zalo_threads t ON t.id=cc.thread_id
       LEFT JOIN zalo_accounts z ON z.id=t.account_id
       WHERE ${where.join(' AND ')} ORDER BY a.id DESC LIMIT ?`,
        ).all(...args, limit + 1)) as any[];
    const page = rows.slice(0, limit);
    const activity = page.map((a): CareActivity => {
      const [botName, src] = typeof a.used === 'string' ? a.used.split(' · nguồn: ') : [null, null];
      const needsBot = a.kind === 'reply-sent' || a.kind === 'reply-draft' || a.kind === 'handoff' || a.kind === 'bad-json' || a.kind === 'bot-error';
      return {
        id: a.id, conversationId: a.conversation_id, kind: a.kind, reason: a.reason.replace(/^[A-Za-z_-]+: /, ''), at: a.at,
        action: ACTION_OF[a.kind] ?? 'other', account: a.account_label ?? null, thread: a.thread_name ?? (a.conversation_id ? `Hội thoại ${a.conversation_id}` : null),
        botName: needsBot ? botName ?? null : null, botSource: needsBot ? src ?? null : null,
      };
    });
    return c.json({ activity, nextBefore: rows.length > limit ? page[page.length - 1].id : null });
  });

  return r;
}
