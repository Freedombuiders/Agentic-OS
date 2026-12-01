import { Hono } from 'hono';
import { CareAssignmentSchema, CareRulesSchema, type CareActivity, type CareAction, CareDraftApproveBodySchema, CareSendBodySchema, CareThreadPatchSchema, type CareDraft, type CareMessage, type CareThread } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { runBotTurn } from './bot.js';
import { botExists, getAssignment, resolveEffective, setAssignment } from './assignment.js';
import { sendInConversation } from './outbox.js';
import { getBotStatus, getCareRules, setCareRules, logActivity } from './settings.js';
import { wireCare } from './wire.js';

const THREAD_SQL = `
  SELECT c.id, t.account_id, t.kind, t.name, t.avatar, t.phone, t.last_message_at, c.unread, c.status, c.bot_id, c.ai_mode_override, c.needs_human, c.note, t.id AS thread_id,
    EXISTS(SELECT 1 FROM zalo_optouts o WHERE o.account_id=t.account_id AND o.thread_id=t.id) AS opted_out,
    EXISTS(SELECT 1 FROM care_drafts d WHERE d.conversation_id=c.id AND d.status='open') AS has_draft,
    (SELECT text FROM zalo_messages m WHERE m.thread_id=t.id ORDER BY m.sent_at DESC, m.id DESC LIMIT 1) AS preview,
    (SELECT kind FROM zalo_messages m WHERE m.thread_id=t.id ORDER BY m.sent_at DESC, m.id DESC LIMIT 1) AS preview_kind
  FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id`;

function toThread(ctx: ServerContext, r: any): CareThread {
  const { droppedBotId: _d, ...effective } = resolveEffective(ctx, r, r.account_id, r.kind);
  const preview = r.preview || (r.preview_kind && r.preview_kind !== 'text' ? `[${r.preview_kind === 'image' ? 'Ảnh' : r.preview_kind === 'file' ? 'Tệp' : 'Tin đính kèm'}]` : '');
  return {
    id: r.id, accountId: r.account_id, kind: r.kind, name: r.name || `Khách ${String(r.id)}`, avatar: r.avatar, phone: r.phone,
    preview, lastMessageAt: r.last_message_at, unread: r.unread, status: r.status, aiMode: effective.mode, botId: r.bot_id, aiModeOverride: r.ai_mode_override, effective,
    needsHuman: !!r.needs_human, optedOut: !!r.opted_out, hasDraft: !!r.has_draft, note: r.note,
  };
}
const toDraft = (d: any): CareDraft => ({ id: d.id, conversationId: d.conversation_id, text: d.text, revision: d.revision, source: d.source === 'bot' ? 'bot' : 'manual-request', createdAt: d.created_at });

const ACTION_OF: Record<string, CareAction> = {
  'reply-draft': 'draft', skip: 'skip', handoff: 'handoff', 'bot-error': 'error', 'no-bot': 'error', 'bad-json': 'error',
};

/** Mount tại /api/care (xem app.ts). */
export function careRoutes(ctx: ServerContext): Hono {
  wireCare(ctx);
  const r = new Hono();
  const db = ctx.db;

  r.get('/overview', (c) => {
    const bs = getBotStatus(ctx);
    const n = (db.prepare("SELECT COUNT(*) AS n FROM care_conversations WHERE status='reply'").get() as { n: number }).n;
    return c.json({ botMissing: bs.missing, botMessage: bs.message, needReply: n });
  });

  r.get('/threads', (c) => {
    const tab = c.req.query('tab') ?? 'all';
    const q = (c.req.query('q') ?? '').trim().toLowerCase();
    const unreadOnly = c.req.query('unread') === '1';
    const overrideOnly = c.req.query('override') === '1';
    const rows = db.prepare(`${THREAD_SQL} ORDER BY t.last_message_at DESC, c.id DESC LIMIT 500`).all() as any[];
    const list = rows
      .filter((x) => (tab === 'all' ? true : x.status === tab) && (!unreadOnly || x.unread > 0))
      .filter((x) => !overrideOnly || x.bot_id != null || x.ai_mode_override != null)
      .filter((x) => q === '' || `${x.name} ${x.phone ?? ''} ${x.preview ?? ''}`.toLowerCase().includes(q))
      .map((x) => toThread(ctx, x));
    return c.json({ threads: list });
  });

  const loadThread = (id: number) => db.prepare(`${THREAD_SQL} WHERE c.id=?`).get(id) as any | undefined;

  r.get('/threads/:id', (c) => {
    const id = Number(c.req.param('id'));
    const row = loadThread(id);
    if (!row) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    const msgs = (db.prepare('SELECT id, sender, kind, text, sent_at FROM zalo_messages WHERE thread_id=? ORDER BY sent_at DESC, id DESC LIMIT 100').all(row.thread_id) as any[])
      .reverse()
      .map((m): CareMessage => ({ id: m.id, sender: m.sender, kind: m.kind, text: m.text, sentAt: m.sent_at }));
    const d = db.prepare("SELECT * FROM care_drafts WHERE conversation_id=? AND status='open' ORDER BY id DESC LIMIT 1").get(id);
    return c.json({ thread: toThread(ctx, row), messages: msgs, draft: d ? toDraft(d) : null });
  });

  r.get('/accounts/:id/assignment', (c) => {
    const id = c.req.param('id');
    if (!db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return c.json({ error: 'Không tìm thấy nick Zalo.' }, 404);
    return c.json(getAssignment(ctx, id));
  });

  r.put('/accounts/:id/assignment', async (c) => {
    const id = c.req.param('id');
    if (!db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(id)) return c.json({ error: 'Không tìm thấy nick Zalo.' }, 404);
    const p = CareAssignmentSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    for (const b of [p.data.dm.botId, p.data.group.botId]) if (b && !botExists(ctx, b)) return c.json({ error: 'Bot này không còn tồn tại.' }, 400);
    setAssignment(ctx, id, p.data);
    return c.json(getAssignment(ctx, id));
  });

  r.post('/threads/:id/read', (c) => {
    db.prepare('UPDATE care_conversations SET unread=0 WHERE id=?').run(Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  r.patch('/threads/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const row = loadThread(id);
    if (!row) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    const p = CareThreadPatchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    const v = p.data;
    if (v.botId && !botExists(ctx, v.botId)) return c.json({ error: 'Bot này không còn tồn tại.' }, 400);
    db.transaction(() => {
      if (v.aiMode !== undefined) db.prepare('UPDATE care_conversations SET ai_mode_override=? WHERE id=?').run(v.aiMode, id);
      if (v.botId !== undefined) db.prepare('UPDATE care_conversations SET bot_id=? WHERE id=?').run(v.botId, id);
      if (v.status) db.prepare('UPDATE care_conversations SET status=? WHERE id=?').run(v.status, id);
      if (v.note !== undefined) db.prepare('UPDATE care_conversations SET note=? WHERE id=?').run(v.note, id);
      if (v.needsHuman !== undefined) db.prepare('UPDATE care_conversations SET needs_human=? WHERE id=?').run(v.needsHuman ? 1 : 0, id);
      if (v.optedOut === true) db.prepare('INSERT OR IGNORE INTO zalo_optouts (account_id, thread_id) VALUES (?, ?)').run(row.account_id, row.thread_id);
      if (v.optedOut === false) db.prepare('DELETE FROM zalo_optouts WHERE account_id=? AND thread_id=?').run(row.account_id, row.thread_id);
    })();
    return c.json({ thread: toThread(ctx, loadThread(id)) });
  });

  r.post('/threads/:id/messages', async (c) => {
    const p = CareSendBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ ok: false, code: 'BAD_REQUEST', error: 'Tin nhắn trống hoặc thiếu requestId.' }, 400);
    const res = await sendInConversation(ctx, getZaloManager(ctx), Number(c.req.param('id')), p.data.text, 'manual', p.data.requestId);
    return c.json(res.body, res.status);
  });

  r.post('/threads/:id/ask-bot', async (c) => {
    const id = Number(c.req.param('id'));
    if (!loadThread(id)) return c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
    const res = await runBotTurn(ctx, id, { manual: true });
    return c.json(res);
  });

  r.post('/drafts/:id/approve', async (c) => {
    const id = Number(c.req.param('id'));
    const p = CareDraftApproveBodySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ ok: false, code: 'BAD_REQUEST', error: 'Thiếu requestId.' }, 400);
    const d = db.prepare('SELECT * FROM care_drafts WHERE id=?').get(id) as any;
    if (!d || d.status !== 'open') return c.json({ ok: false, code: 'GONE', error: 'Nháp này không còn chờ duyệt (đã gửi, bỏ hoặc bị thay).' }, 409);
    if (p.data.expectedRevision !== undefined && p.data.expectedRevision !== d.revision) {
      return c.json({ ok: false, code: 'STALE', error: 'Nháp vừa đổi, tải lại rồi duyệt lại.' }, 409);
    }
    let text: string = d.text;
    if (p.data.text !== undefined && p.data.text !== d.text) {
      text = p.data.text;
      db.prepare('UPDATE care_drafts SET text=?, revision=revision+1 WHERE id=?').run(text, id);
    }
    const res = await sendInConversation(ctx, getZaloManager(ctx), d.conversation_id, text, 'approved', p.data.requestId);
    if (res.status === 200) {
      db.prepare("UPDATE care_drafts SET status='approved' WHERE id=?").run(id);
      logActivity(ctx, d.conversation_id, 'draft-approved', text === d.text ? 'Gửi nguyên văn' : 'Sửa rồi gửi');
    }
    return c.json(res.body, res.status);
  });

  r.post('/drafts/:id/discard', (c) => {
    const id = Number(c.req.param('id'));
    const d = db.prepare('SELECT conversation_id FROM care_drafts WHERE id=? AND status=\'open\'').get(id) as { conversation_id: number } | undefined;
    if (!d) return c.json({ error: 'Nháp này không còn chờ duyệt.' }, 409);
    db.prepare("UPDATE care_drafts SET status='discarded' WHERE id=?").run(id);
    logActivity(ctx, d.conversation_id, 'draft-discarded', 'Chủ bỏ nháp');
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
  r.get('/activity', (c) => {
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
    const rows = db.prepare(
      `SELECT a.id, a.conversation_id, a.kind, a.reason, a.at, t.name AS thread_name, t.kind AS thread_kind, z.label AS account_label,
         (SELECT u.reason FROM care_activity u WHERE u.conversation_id=a.conversation_id AND u.kind='bot-used' AND u.id<a.id ORDER BY u.id DESC LIMIT 1) AS used
       FROM care_activity a
       LEFT JOIN care_conversations cc ON cc.id=a.conversation_id
       LEFT JOIN zalo_threads t ON t.id=cc.thread_id
       LEFT JOIN zalo_accounts z ON z.id=t.account_id
       WHERE ${where.join(' AND ')} ORDER BY a.id DESC LIMIT ?`,
    ).all(...args, limit + 1) as any[];
    const page = rows.slice(0, limit);
    const activity = page.map((a): CareActivity => {
      const [botName, src] = typeof a.used === 'string' ? a.used.split(' · nguồn: ') : [null, null];
      const needsBot = a.kind === 'reply-draft' || a.kind === 'handoff' || a.kind === 'bad-json' || a.kind === 'bot-error';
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
