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
import { agentAccounts, agentByKey, agentCanAccess, hasAnyAgent, markEscalated, type AgentTarget } from './agents.js';
import { agentThread } from './agent-thread.js';
import { scheduleBotTurn } from './bot.js';
import { careDeliver } from './wire.js';
import { logActivity } from './settings.js';
import { settingRow } from '../pg/settings.js';
import { handleBody } from '../mcp/protocol.js';
import { careToolSet } from './care-tools.js';
import { profileForAgent } from './agent-profile.js';
import { logRun } from './agent-runs.js';
import { posProductsForAccount } from '../pos/service.js';
import { PosError } from '../pos/client.js';
import { CareAgentRunLogSchema } from '@aios/shared';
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
const PatchSchema = z.object({ status: z.enum(['reply', 'waiting', 'done']).optional(), needsHuman: z.boolean().optional(), note: z.string().max(2000).optional() });
const DraftSchema = z.object({ text: z.string().trim().min(1).max(2000), reason: z.string().trim().max(300).optional(), quickReplyId: z.number().int().positive().optional() });
const QuickSendSchema = z.object({ quickReplyId: z.number().int().positive(), requestId: z.string().min(8).max(80), text: z.string().trim().min(1).max(2000).optional() });
const TagsSchema = z.object({ tagIds: z.array(z.number().int()).max(50) });
const EscalateSchema = z.object({ to: z.enum(['genbot', 'human']).default('genbot'), reason: z.string().trim().min(1).max(300) });

/** Thẻ Pancake gắn cho hội thoại khi bot chuyển người (đổi bằng settings `care.handoff_tag`; rỗng = không gắn). */
export const DEFAULT_HANDOFF_TAG = 'Kiểm hàng';

/** Gắn thẻ "cần sale" lên Pancake để lọc được cả trên Pancake. Thẻ không có hoặc Pancake từ chối thì chỉ ghi nhật ký, không chặn chuyển người. */
export async function tagForHandoff(ctx: ServerContext, conversationId: number): Promise<void> {
  try {
    const row = settingRow(ctx.db, 'care.handoff_tag');
    const name = (row ? String(row.value) : DEFAULT_HANDOFF_TAG).trim();
    if (!name) return;
    const conv = (await ctx.db.prepare('SELECT c.thread_id, t.account_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE c.id=?').get(conversationId)) as { thread_id: number; account_id: string } | undefined;
    if (!conv) return;
    const tag = (await ctx.db.prepare('SELECT id FROM care_tags WHERE account_id=? AND lower(name)=lower(?)').get(conv.account_id, name)) as { id: number } | undefined;
    if (!tag) return; // page không có thẻ này: bỏ qua
    const cur = ((await ctx.db.prepare('SELECT tag_id FROM care_thread_tags WHERE thread_id=?').all(conv.thread_id)) as { tag_id: number }[]).map((r) => Number(r.tag_id));
    if (cur.includes(Number(tag.id))) return;
    const res = await getPancake(ctx).setThreadTags(Number(conv.thread_id), [...cur, Number(tag.id)]);
    if (!res.ok) await logActivity(ctx, conversationId, 'tag-error', `Không gắn thẻ "${name}": ${res.error}`.slice(0, 200));
  } catch (e) {
    await logActivity(ctx, conversationId, 'tag-error', `Không gắn thẻ: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
  }
}

/** Chuyển ca: 'genbot' -> bot GenBot của page trực hội thoại 24 giờ và trả lời ngay tin khách đang chờ; 'human' -> Cần bạn. */
export async function escalateConversation(ctx: ServerContext, conversationId: number, to: 'genbot' | 'human', reason: string): Promise<void> {
  if (to === 'human') {
    await ctx.db.prepare('UPDATE care_conversations SET needs_human=1 WHERE id=?').run(conversationId);
    await logActivity(ctx, conversationId, 'handoff', `Agent nhờ người thật: ${reason}`.slice(0, 200));
    await tagForHandoff(ctx, conversationId);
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
  const NF = { error: 'Không tìm thấy hội thoại.' };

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
    if (!await own(c.get('agent'), Number(c.req.param('id')))) return c.json(NF, 404);
    const th = await agentThread(ctx, Number(c.req.param('id')), Math.min(Number(c.req.query('limit') ?? 30) || 30, 100));
    return th ? c.json(th) : c.json({ error: 'Không tìm thấy hội thoại.' }, 404);
  });

  r.post('/threads/:id/messages', async (c) => {
    const p = SendSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return c.json({ ok: false, code: 'BAD_REQUEST', error: 'Cần text (1–2000 ký tự) và requestId (8–80 ký tự).' }, 400);
    if (!await own(c.get('agent'), Number(c.req.param('id')))) return c.json({ ok: false, code: 'NOT_FOUND', ...NF }, 404);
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
    const draftId = await db.transaction(async () => {
      await db.prepare("UPDATE care_drafts SET status='superseded' WHERE conversation_id=? AND status='open'").run(id);
      const res = await db.prepare("INSERT INTO care_drafts (conversation_id, text, source, images_json) VALUES (?, ?, 'agent', ?)").run(id, p.data.text, images);
      await logActivity(ctx, id, 'reply-draft', `${c.get('agent').name}: ${p.data.reason ?? 'soạn nháp'}`.slice(0, 200));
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
    const r2 = await sendQuickReply(ctx, id, qr, p.data.text, 'auto', `agent:${p.data.requestId}`);
    if (r2.imageErrors.length) {
      await logActivity(ctx, id, 'image-error', r2.imageErrors.join('; ').slice(0, 200));
      // Ảnh (QR…) không gửi được: gọi nhân viên gửi tay thay vì để khách thiếu ảnh mà không ai biết.
      await ctx.db.prepare('UPDATE care_conversations SET needs_human=1 WHERE id=?').run(id);
    }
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
