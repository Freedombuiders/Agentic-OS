// Lịch sử chạy AI của agent ngoài (bảng care_agent_runs). Agent ghi sau mỗi lượt qua cổng (POST /api/hooks/agent/runs);
// quản trị xem ở Hồ sơ agent › Lịch sử chạy. Kết quả công cụ rút gọn để một lượt không quá ~200 KB.
import type { CareAgentRun, CareAgentRunLog } from '@aios/shared';
import type { ServerContext } from '../context.js';

const KEEP_PER_AGENT = 20_000;
const MAX_JSON = 200_000;

/** Cắt chuỗi dài trong một giá trị JSON (kết quả tra sản phẩm, sổ tay…) để lưu gọn. */
function clip(v: unknown, max = 4000): unknown {
  if (typeof v === 'string') return v.length > max ? `${v.slice(0, max)}…(+${v.length - max} ký tự)` : v;
  if (Array.isArray(v)) return v.slice(0, 30).map((x) => clip(x, max));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, clip(x, max)]));
  return v;
}
const json = (v: unknown) => { const s = JSON.stringify(v ?? null); return s.length > MAX_JSON ? JSON.stringify({ catBot: true, kichThuoc: s.length }) : s; };
const parse = <T>(s: string | null | undefined, d: T): T => { try { return s ? (JSON.parse(s) as T) : d; } catch { return d; } };

export async function logRun(ctx: ServerContext, agentId: string, v: CareAgentRunLog): Promise<number> {
  const r = await ctx.db.prepare(
    `INSERT INTO care_agent_runs (agent_id, kind, conversation_id, account_id, action, outcome, model, reason, reply_text, blocked_json, template_json, input_json, steps_json, usage_json, duration_ms, error, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    agentId, v.kind, v.conversationId ?? null, v.accountId ?? null, v.action, v.outcome, v.model, v.reason, v.replyText ?? null,
    v.blocked ? JSON.stringify(v.blocked) : null, v.template ? JSON.stringify(v.template) : null,
    json(v.input), json(v.steps.map((s) => ({ tool: s.tool, input: clip(s.input, 1000), output: clip(s.output) }))),
    v.usage ? JSON.stringify(v.usage) : null, v.durationMs, v.error ?? null, new Date().toISOString(),
  );
  const id = Number(r.lastInsertRowid);
  // Dọn bớt: mỗi agent giữ KEEP_PER_AGENT lượt gần nhất (chạy thỉnh thoảng, không mỗi lần).
  if (id % 200 === 0) await ctx.db.prepare('DELETE FROM care_agent_runs WHERE agent_id=? AND id <= ?').run(agentId, id - KEEP_PER_AGENT * 2);
  return id;
}

function toRun(r: any, full: boolean): CareAgentRun {
  return {
    id: Number(r.id), kind: r.kind === 'simulate' ? 'simulate' : 'live',
    conversationId: r.conversation_id == null ? null : Number(r.conversation_id), accountId: r.account_id ?? null,
    customerName: r.customer_name ?? null,
    action: r.action, outcome: r.outcome, model: r.model, reason: r.reason, replyText: r.reply_text ?? null,
    blocked: parse(r.blocked_json, null), template: parse(r.template_json, null), usage: parse(r.usage_json, null),
    durationMs: Number(r.duration_ms), error: r.error ?? null, createdAt: r.created_at,
    ...(full ? { input: parse(r.input_json, []), steps: parse(r.steps_json, []) } : {}),
  };
}

export interface RunQuery { before?: number; limit?: number; conversationId?: number; action?: string; kind?: string }

export async function listRuns(ctx: ServerContext, agentId: string, q: RunQuery = {}): Promise<CareAgentRun[]> {
  const where = ['r.agent_id=?'];
  const args: unknown[] = [agentId];
  if (q.before) { where.push('r.id < ?'); args.push(q.before); }
  if (q.conversationId) { where.push('r.conversation_id = ?'); args.push(q.conversationId); }
  if (q.action) { where.push('r.action = ?'); args.push(q.action); }
  if (q.kind) { where.push('r.kind = ?'); args.push(q.kind); }
  const limit = Math.min(Math.max(q.limit ?? 50, 1), 200);
  const rows = await ctx.db.prepare(
    `SELECT r.id, r.kind, r.conversation_id, r.account_id, r.action, r.outcome, r.model, r.reason, r.reply_text, r.blocked_json, r.template_json, r.usage_json, r.duration_ms, r.error, r.created_at, t.name AS customer_name
     FROM care_agent_runs r LEFT JOIN care_conversations c ON c.id=r.conversation_id LEFT JOIN zalo_threads t ON t.id=c.thread_id
     WHERE ${where.join(' AND ')} ORDER BY r.id DESC LIMIT ?`,
  ).all(...args, limit);
  return (rows as any[]).map((r) => toRun(r, false));
}

export async function getRun(ctx: ServerContext, agentId: string, id: number): Promise<CareAgentRun | null> {
  const r = await ctx.db.prepare(
    `SELECT r.*, t.name AS customer_name FROM care_agent_runs r LEFT JOIN care_conversations c ON c.id=r.conversation_id LEFT JOIN zalo_threads t ON t.id=c.thread_id
     WHERE r.id=? AND r.agent_id=?`,
  ).get(id, agentId);
  return r ? toRun(r, true) : null;
}
