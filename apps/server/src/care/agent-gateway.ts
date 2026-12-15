// Cổng cho agent ngoài (Vercel AI SDK, Transbot, n8n…) tự chăm và trả lời khách trong hộp thư Chăm sóc.
// Tài liệu đầy đủ: docs/CARE-AGENT-API.md.
//
// - Khoá: mỗi agent tạo ở Chăm sóc › Tài khoản › Agent có khoá riêng, chỉ thấy hội thoại của page giao cho nó.
//   Khoá .env (AIOS_AGENT_API_KEY) là agent mặc định, thấy mọi hội thoại. Chưa có agent nào thì cả cổng tắt (404).
// - Vào (REST): /api/hooks/agent/* với `Authorization: Bearer <khoá>`. Đọc hội thoại, gửi tin, gắn thẻ, chuyển ca.
// - MCP: POST /api/hooks/agent/mcp (cùng khoá): công cụ care_* và pos_* (tra khách, đơn, sản phẩm Pancake POS).
// - Ra (webhook): xem agent-notify.ts. Bộ định tuyến (care/bot.ts) quyết định page nào báo agent nào.
import { Hono } from 'hono';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { getPancake } from '../pancake/service.js';
import { sendInConversation } from './outbox.js';
import { listQuickReplies, listTags } from './tags.js';
import { agentAccounts, agentByKey, agentCanAccess, isEscalated, hasAnyAgent, markEscalated, type AgentTarget } from './agents.js';
import { resolveEffective } from './assignment.js';
import { agentThread } from './agent-thread.js';
import { scheduleBotTurn } from './bot.js';
import { careDeliver } from './wire.js';
import { logActivity } from './settings.js';
import { handleBody } from '../mcp/protocol.js';
import { careToolSet } from './care-tools.js';
import { profileForAgent } from './agent-profile.js';
import { logRun } from './agent-runs.js';
import { posProductsForAccount } from '../pos/service.js';
import { PosError } from '../pos/client.js';
import { CareAgentRunLogSchema, emailAddressSchema, emailMessageSchema, type CareEmailTarget } from '@aios/shared';
import { ConnectionsError, getConnectionsService } from '../connections/service.js';
import { quickReplyById, quickReplyDraftImages, quickReplyFits, sendQuickReply } from './quick-reply-media.js';

export { agentThread } from './agent-thread.js';
export { notifyAgent, signBody } from './agent-notify.js';

/** Khoá .env (giữ cho mã cũ): khoá ≥ 16 ký tự, webhook http(s). */
export interface AgentGatewayConfig { apiKey: string | null; webhookUrl: string | null }
export function agentConfig(env: NodeJS.ProcessEnv = process.env): AgentGatewayConfig {
  const key = (env.AIOS_AGENT_API_KEY ?? '').trim();
  const url = (env.AIOS_AGENT_WEBHOOK_URL ?? '').trim();
  return { apiKey: key.length >= 16 ? key : null, webhookUrl: /^https?:\/\//.test(url) ? url : null };
}

const SendSchema = z.object({ text: z.string().trim().min(1).max(2000), requestId: z.string().min(8).max(80) });
const EmailSchema = emailMessageSchema.extend({ messageId: z.number().int().positive(), connectionId: z.string().min(1).max(80) });
const PatchSchema = z.object({ status: z.enum(['reply', 'waiting', 'done']).optional(), needsHuman: z.boolean().optional(), note: z.string().max(2000).optional() });
const DraftSchema = z.object({ text: z.string().trim().min(1).max(2000), reason: z.string().trim().max(300).optional(), quickReplyId: z.number().int().positive().optional() });
const QuickSendSchema = z.object({ quickReplyId: z.number().int().positive(), requestId: z.string().min(8).max(80), text: z.string().trim().min(1).max(2000).optional() });
const TagsSchema = z.object({ tagIds: z.array(z.number().int()).max(50) });
const EscalateSchema = z.object({ to: z.enum(['genbot', 'human']).default('genbot'), reason: z.string().trim().min(1).max(300) });

/** Chuyển ca: 'genbot' -> bot GenBot của page trực hội thoại 24 giờ và trả lời ngay tin khách đang chờ; 'human' -> Cần bạn. */
export async function escalateConversation(ctx: ServerContext, conversationId: number, to: 'genbot' | 'human', reason: string): Promise<void> {
  if (to === 'human') {
    await ctx.db.prepare('UPDATE care_conversations SET needs_human=1 WHERE id=?').run(conversationId);
    await logActivity(ctx, conversationId, 'handoff', `Agent nhờ người thật: ${reason}`.slice(0, 200));
    return;
  }
  await markEscalated(ctx, conversationId, reason);
  // Cho phép lượt GenBot xử lý lại tin khách agent đã nhận.
  await ctx.db.prepare('UPDATE care_conversations SET last_customer_msg_id=0 WHERE id=?').run(conversationId);
  scheduleBotTurn(ctx, conversationId, careDeliver(ctx));
}

/** Mount tại /api/hooks/agent (bỏ qua đăng nhập; tự kiểm khoá Bearer). */
export function agentGatewayRoutes(ctx: ServerContext, env: NodeJS.ProcessEnv = process.env) {
  const r = new Hono<{ Variables: { agent: AgentTarget } }>();
  r.use('*', async (c, next) => {
    if (!(await hasAnyAgent(ctx, env))) return c.json({ error: 'Cổng agent đang tắt (chưa tạo agent nào, chưa đặt AIOS_AGENT_API_KEY).' }, 404);
    const m = /^Bearer\s+(.+)$/i.exec(c.req.header('authorization') ?? '');
    const agent = await agentByKey(ctx, m?.[1]?.trim() ?? '', env);
    if (!agent) return c.json({ error: 'Sai khoá.' }, 401);
    c.set('agent', agent);
    await next();
  });
  /** Hội thoại agent được đụng vào: trả account_id, hoặc null (coi như không có). */
  const own = async (agent: AgentTarget, id: number) => {
    const row = (await ctx.db.prepare('SELECT c.thread_id, t.account_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?').get(id)) as { thread_id: number; account_id: string } | undefined;
    return row && (await agentCanAccess(ctx, agent, row.account_id)) ? row : null;
  };
  // Kiểm tra lại sau lúc suy luận vì nhân viên có thể vừa đổi chế độ.
  function canSend(id: number): boolean {
    const row = ctx.db.prepare(`SELECT c.bot_id,c.ai_mode_override,c.needs_human,c.escalated_at,t.account_id,t.kind
      FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?
      AND NOT EXISTS (SELECT 1 FROM zalo_optouts o WHERE o.thread_id=t.id AND o.account_id=t.account_id)`).get(id) as
      { bot_id: string | null; ai_mode_override: string | null; needs_human: number; escalated_at: string | null; account_id: string; kind: string } | undefined;
    return !!row && row.kind === 'dm' && !row.needs_human && !isEscalated(row.escalated_at)
      && resolveEffective(ctx, row, row.account_id, row.kind).mode === 'on';
  }
  const blocked = { ok: false, code: 'SEND_OFF', error: 'Hội thoại không cho phép agent tự gửi tin.' };
  const NF = { error: 'Không tìm thấy hội thoại.' };

  // Đọc lại cả phân công và tin cuối lúc gửi. Không lấy địa chỉ từ lời nhân viên, ảnh hoặc lịch sử đã trả lời.
  function emailTarget(agent: AgentTarget, id: number, threadId: number): CareEmailTarget | null {
    const connectionId = ctx.db.prepare(`SELECT a.email_connection_id FROM care_agents a
      JOIN care_account_assignments x ON x.sdk_agent_id=a.id AND x.dm_engine='sdk'
      JOIN zalo_threads t ON t.account_id=x.account_id
      JOIN zalo_accounts z ON z.id=t.account_id AND z.send_enabled=1 AND z.locked_reason IS NULL
      WHERE a.id=? AND a.enabled=1 AND t.id=?`).pluck().get(agent.id, threadId) as string | null;
    if (!connectionId || !canSend(id) || !getConnectionsService(ctx).canSendEmail(connectionId)) return null;
    const messages = ctx.db.prepare('SELECT id, sender, text FROM zalo_messages WHERE thread_id=? ORDER BY sent_at DESC, id DESC LIMIT 30')
      .all(threadId) as { id: number; sender: string; text: string }[];
    const recipients = new Set<string>();
    for (const m of messages) {
      if (m.sender !== 'customer') break;
      for (const word of m.text.split(/[\s,;:<>()[\]"]+/)) {
        if (!word.includes('@')) continue;
        const address = word.replace(/[.!?]+$/, '');
        if (emailAddressSchema.safeParse(address).success) recipients.add(address);
      }
    }
    if (recipients.size !== 1) return null;
    return { connectionId, messageId: messages[0]!.id, to: [...recipients][0]! };
  }

  // MCP chăm sóc (Streamable HTTP, không phiên): chỉ công cụ care_* và pos_*, giới hạn theo page của agent.
  r.post('/mcp', async (c) => {
    let body: unknown;
    try { body = await c.req.json(); } catch { return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
    const out = await handleBody(ctx, body, careToolSet(c.get('agent')));
    return out === undefined ? c.body(null, 202) : c.json(out);
  });
  r.on(['GET', 'DELETE'], '/mcp', (c) => c.json({ error: 'Chỉ hỗ trợ POST (MCP Streamable HTTP, không giữ phiên).' }, 405));

  // Danh sách hội thoại: ?status=reply|waiting|done&account=&tag=&limit=
  r.get('/threads', async (c) => {
    const status = c.req.query('status');
    const account = c.req.query('account');
    const tag = Number(c.req.query('tag') ?? '');
    const limit = Math.min(Math.max(Number(c.req.query('limit') ?? 50) || 50, 1), 200);
    const where: string[] = ["t.kind='dm'"];
    const args: unknown[] = [];
    if (status) { where.push('c.status=?'); args.push(status); }
    if (account) { where.push('t.account_id=?'); args.push(account); }
    const allowed = await agentAccounts(ctx, c.get('agent'));
    if (allowed) {
      if (!allowed.length) return c.json({ threads: [] });
      where.push(`t.account_id IN (${allowed.map(() => '?').join(',')})`); args.push(...allowed);
    }
    if (Number.isInteger(tag) && tag > 0) { where.push('EXISTS (SELECT 1 FROM care_thread_tags x WHERE x.thread_id=t.id AND x.tag_id=?)'); args.push(tag); }
    const rows = (await ctx.db.prepare(`SELECT c.id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE ${where.join(' AND ')} ORDER BY t.last_message_at DESC NULLS LAST LIMIT ?`).all(...args, limit)) as { id: number }[];
    const out = [];
    for (const x of rows) { const th = await agentThread(ctx, Number(x.id), 1); if (th) out.push(th); }
    return c.json({ threads: out });
  });

  r.get('/threads/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const agent = c.get('agent');
    const row = await own(agent, id);
    if (!row) return c.json(NF, 404);
    const th = await agentThread(ctx, id, Math.min(Number(c.req.query('limit') ?? 30) || 30, 100));
    if (!th) return c.json(NF, 404);
    const email = emailTarget(agent, id, row.thread_id);
    return c.json({ ...th, email: email?.messageId === th.messages.at(-1)?.id ? email : null });
  });

  r.post('/threads/:id/email', async (c) => {
    const p = EmailSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return c.json({ error: 'Dữ liệu email không hợp lệ.' }, 400);
    const id = Number(c.req.param('id'));
    const agent = c.get('agent');
    const row = await own(agent, id);
    if (!row) return c.json(NF, 404);
    const target = emailTarget(agent, id, row.thread_id);
    const { messageId, connectionId, to, subject, text } = p.data;
    if (!target || target.messageId !== messageId || target.connectionId !== connectionId || target.to !== to) {
      return c.json({ error: 'Hội thoại không còn cho phép gửi email này.' }, 403);
    }
    try {
      const result = await getConnectionsService(ctx).sendEmail(connectionId, {
        to, subject, text, requestId: `care:${id}:${messageId}`,
      }, `sdk:${agent.id}`);
      if (!result.duplicate) logActivity(ctx, id, 'email-sent', `${agent.name} · ${connectionId}`);
      return c.json(result);
    } catch (e) {
      if (!(e instanceof ConnectionsError)) throw e;
      logActivity(ctx, id, 'email-error', e.message);
      return c.json({ error: e.message }, e.status);
    }
  });

  r.post('/threads/:id/messages', async (c) => {
    const p = SendSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ ok: false, code: 'BAD_REQUEST', error: 'Cần text (1–2000 ký tự) và requestId (8–80 ký tự).' }, 400);
    if (!await own(c.get('agent'), Number(c.req.param('id')))) return c.json({ ok: false, code: 'NOT_FOUND', ...NF }, 404);
    if (!canSend(Number(c.req.param('id')))) return c.json(blocked, 403);
    const res = await sendInConversation(ctx, getZaloManager(ctx), Number(c.req.param('id')), p.data.text, 'auto', `agent:${p.data.requestId}`);
    return c.json(res.body, res.status);
  });

  // Lưu nháp chờ người duyệt (page để chế độ "Soạn nháp chờ duyệt"): thay nháp đang mở, duyệt ở hộp thư như nháp GenBot.
  r.post('/threads/:id/drafts', async (c) => {
    const p = DraftSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Cần text (1–2000 ký tự).' }, 400);
    const id = Number(c.req.param('id'));
    const row = await own(c.get('agent'), id);
    if (!row) return c.json(NF, 404);
    // Nháp theo mẫu: kèm ảnh của mẫu (duyệt thì gửi chữ rồi ảnh, bỏ được từng ảnh).
    let images: string | null = null;
    if (p.data.quickReplyId) {
      const qr = await quickReplyById(ctx, p.data.quickReplyId);
      if (!qr || !quickReplyFits(qr, row.account_id)) return c.json({ error: 'Không có mẫu này cho page của hội thoại.' }, 404);
      const imgs = quickReplyDraftImages(qr);
      images = imgs.length ? JSON.stringify(imgs) : null;
    }
    const db = ctx.db;
    const draftId = db.transaction(() => {
      db.prepare("UPDATE care_drafts SET status='superseded' WHERE conversation_id=? AND status='open'").run(id);
      const res = db.prepare("INSERT INTO care_drafts (conversation_id, text, source, images_json) VALUES (?, ?, 'agent', ?)").run(id, p.data.text, images);
      logActivity(ctx, id, 'reply-draft', `${c.get('agent').name}: ${p.data.reason ?? 'soạn nháp'}`.slice(0, 200));
      return Number(res.lastInsertRowid);
    })();
    return c.json({ ok: true, draftId });
  });

  // Gửi nguyên một mẫu (chữ, có thể đã sửa, rồi ảnh của mẫu). Thử lại cùng requestId không gửi trùng.
  r.post('/threads/:id/quick-reply', async (c) => {
    const p = QuickSendSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ ok: false, code: 'BAD_REQUEST', error: 'Cần quickReplyId, requestId (8–80 ký tự), text tuỳ chọn (≤2000).' }, 400);
    const id = Number(c.req.param('id'));
    const row = await own(c.get('agent'), id);
    if (!row) return c.json({ ok: false, code: 'NOT_FOUND', ...NF }, 404);
    const qr = await quickReplyById(ctx, p.data.quickReplyId);
    if (!qr || !quickReplyFits(qr, row.account_id)) return c.json({ ok: false, code: 'NOT_FOUND', error: 'Không có mẫu này cho page của hội thoại.' }, 404);
    if (!canSend(id)) return c.json(blocked, 403);
    const r2 = await sendQuickReply(ctx, id, qr, p.data.text, 'auto', `agent:${p.data.requestId}`);
    if (r2.imageErrors.length) await logActivity(ctx, id, 'image-error', r2.imageErrors.join('; ').slice(0, 200));
    if (!r2.outcome) return c.json({ ok: false, code: 'EMPTY', error: 'Mẫu không có chữ cũng không có ảnh.' }, 400);
    return c.json({ ...r2.outcome.body, images: r2.imageCount, imageErrors: r2.imageErrors }, r2.outcome.status);
  });

  r.patch('/threads/:id', async (c) => {
    const p = PatchSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    const id = Number(c.req.param('id'));
    if (!await own(c.get('agent'), id)) return c.json(NF, 404);
    const v = p.data;
    if (v.status) await ctx.db.prepare('UPDATE care_conversations SET status=? WHERE id=?').run(v.status, id);
    if (v.needsHuman !== undefined) await ctx.db.prepare('UPDATE care_conversations SET needs_human=? WHERE id=?').run(v.needsHuman ? 1 : 0, id);
    if (v.note !== undefined) await ctx.db.prepare('UPDATE care_conversations SET note=? WHERE id=?').run(v.note, id);
    return c.json(await agentThread(ctx, id, 1));
  });

  r.put('/threads/:id/tags', async (c) => {
    const p = TagsSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Cần tagIds (mảng số).' }, 400);
    const row = await own(c.get('agent'), Number(c.req.param('id')));
    if (!row) return c.json(NF, 404);
    const res = await getPancake(ctx).setThreadTags(Number(row.thread_id), [...new Set(p.data.tagIds)]);
    return res.ok ? c.json(await agentThread(ctx, Number(c.req.param('id')), 1)) : c.json({ error: res.error }, res.status);
  });

  r.post('/threads/:id/escalate', async (c) => {
    const p = EscalateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: 'Cần reason (lý do chuyển), to là genbot hoặc human.' }, 400);
    const id = Number(c.req.param('id'));
    if (!await own(c.get('agent'), id)) return c.json(NF, 404);
    await escalateConversation(ctx, id, p.data.to, `${c.get('agent').name}: ${p.data.reason}`);
    return c.json(await agentThread(ctx, id, 1));
  });

  // Thẻ và mẫu trả lời nhanh: agent giới hạn page phải nêu ?account= của page mình.
  const accountQ = async (c: { get(k: 'agent'): AgentTarget; req: { query(k: string): string | undefined } }) => {
    const account = c.req.query('account') || null;
    const allowed = await agentAccounts(ctx, c.get('agent'));
    if (!allowed) return { ok: true as const, account };
    return account && allowed.includes(account) ? { ok: true as const, account } : { ok: false as const };
  };
  r.get('/tags', async (c) => { const a = await accountQ(c); return c.json({ tags: a.ok ? await listTags(ctx, a.account) : [] }); });
  // Sản phẩm của cửa hàng POS gắn với page (giá, tồn hiện tại). Không cần hội thoại nên dùng được khi giả lập.
  r.get('/products', async (c) => {
    const a = await accountQ(c);
    const q = (c.req.query('q') ?? '').trim().slice(0, 100);
    if (!a.ok || !a.account) return c.json({ error: 'Cần account là page agent được giao.' }, 403);
    if (!q) return c.json({ error: 'Thiếu q.' }, 400);
    const limit = Math.min(Math.max(Number(c.req.query('limit')) || 10, 1), 30);
    try { return c.json(await posProductsForAccount(ctx, a.account, q, limit)); } catch (e) {
      const st = e instanceof PosError ? e.status : 502;
      return c.json({ error: (e as Error).message }, (st >= 400 && st < 600 ? st : 502) as 400);
    }
  });
  // Hồ sơ agent sửa trên AIOS (lời dặn, nhóm chặn, mục kiến thức). { profile: null } = chưa có, agent dùng bộ mặc định.
  // Agent ghi lịch sử một lượt chạy AI (xem ở Hồ sơ agent › Lịch sử chạy).
  r.post('/runs', async (c) => {
    const p = CareAgentRunLogSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ error: p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    const agent = c.get('agent');
    // Lượt thật phải thuộc hội thoại agent được đụng vào.
    if (p.data.conversationId && !(await own(agent, p.data.conversationId))) return c.json(NF, 404);
    if (agent.id === 'env' || !(await ctx.db.prepare('SELECT 1 FROM care_agents WHERE id=?').get(agent.id))) return c.json({ ok: false, skipped: 'agent .env không lưu lịch sử' });
    return c.json({ ok: true, id: await logRun(ctx, agent.id, p.data) });
  });
  r.get('/profile', async (c) => c.json({ profile: await profileForAgent(ctx, c.get('agent').id) }));
  r.get('/quick-replies', async (c) => { const a = await accountQ(c); return c.json({ quickReplies: a.ok ? await listQuickReplies(ctx, a.account) : [] }); });
  return r;
}
