// Agent ngoài (Vercel AI SDK, Transbot…) và định tuyến chăm sóc theo page. Tài liệu: docs/CARE-AGENT-API.md.
//
// - Mỗi agent một khoá (mã hoá trong care_agents.key_enc): dùng làm Bearer khi agent gọi AIOS và để ký webhook gửi agent.
//   Agent chỉ thấy hội thoại của page có dm_engine='sdk' và sdk_agent_id = agent đó.
// - Khoá cũ trong .env (AIOS_AGENT_API_KEY + AIOS_AGENT_WEBHOOK_URL) là "agent mặc định": thấy mọi hội thoại, nhận việc
//   của page chọn engine SDK mà chưa chọn agent.
// - Leo thang: agent gọi /escalate hoặc tin khách chứa từ khoá của page -> hội thoại chuyển sang GenBot trong 24 giờ.
import crypto from 'node:crypto';
import type { CareAgent, CareRoute, CareAssignment } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { botExists, setAssignment } from './assignment.js';
import { matchesHandoff } from './filters.js';
import { logActivity } from './settings.js';

export const ESCALATE_TTL_MS = 24 * 3600_000;
export const ENV_AGENT_ID = 'env';

let cipherCache: Cipher | null = null;
const cipher = () => (cipherCache ??= createCipher());
/** Chỉ cho test: thay bộ mã hoá. */
export function setAgentCipherForTest(c: Cipher | null): void { cipherCache = c; }

interface AgentRow { id: string; name: string; email_connection_id: string | null; webhook_url: string | null; key_enc: string; key_last4: string; enabled: number; last_called_at: string | null; last_error: string | null; created_at: string }

/** Đích gửi webhook của một agent (đã giải mã khoá). */
export interface AgentTarget { id: string; name: string; webhookUrl: string | null; key: string }

export function envAgent(env: NodeJS.ProcessEnv = process.env): AgentTarget | null {
  const key = (env.AIOS_AGENT_API_KEY ?? '').trim();
  if (key.length < 16) return null;
  const url = (env.AIOS_AGENT_WEBHOOK_URL ?? '').trim();
  return { id: ENV_AGENT_ID, name: 'Agent mặc định (.env)', webhookUrl: /^https?:\/\//.test(url) ? url : null, key };
}

/** Tiến trình agent có sẵn (apps/care-agent) chạy mọi agent "có sẵn": webhook của chúng là <runner>/a/<id>/aios. */
export const runnerUrl = (env: NodeJS.ProcessEnv = process.env) => (env.CARE_AGENT_RUNNER_URL ?? `http://127.0.0.1:${env.CARE_AGENT_PORT || 8889}`).trim().replace(/\/+$/, '');
export const runnerWebhook = (id: string, env: NodeJS.ProcessEnv = process.env) => `${runnerUrl(env)}/a/${id}/aios`;

const newKey = () => `aios_ag_${crypto.randomBytes(24).toString('base64url')}`;

async function accountsOf(ctx: ServerContext): Promise<Map<string, string[]>> {
  const rows = (await ctx.db.prepare("SELECT account_id, sdk_agent_id FROM care_account_assignments WHERE dm_engine='sdk' AND sdk_agent_id IS NOT NULL").all()) as { account_id: string; sdk_agent_id: string }[];
  const m = new Map<string, string[]>();
  for (const r of rows) m.set(r.sdk_agent_id, [...(m.get(r.sdk_agent_id) ?? []), r.account_id]);
  return m;
}

const toAgent = (r: AgentRow, accountIds: string[]): CareAgent => ({
  id: r.id, name: r.name, webhookUrl: r.webhook_url, keyLast4: r.key_last4, enabled: !!r.enabled,
  lastCalledAt: r.last_called_at, lastError: r.last_error, createdAt: r.created_at, accountIds,
  builtin: r.webhook_url === runnerWebhook(r.id),
  emailConnectionId: r.email_connection_id,
});

export async function listAgents(ctx: ServerContext): Promise<CareAgent[]> {
  const rows = (await ctx.db.prepare('SELECT * FROM care_agents ORDER BY created_at').all()) as AgentRow[];
  const acc = await accountsOf(ctx);
  return rows.map((r) => toAgent(r, acc.get(r.id) ?? []));
}

async function agentRow(ctx: ServerContext, id: string): Promise<AgentRow | undefined> {
  return (await ctx.db.prepare('SELECT * FROM care_agents WHERE id=?').get(id)) as AgentRow | undefined;
}
export async function getAgent(ctx: ServerContext, id: string): Promise<CareAgent | null> {
  const r = await agentRow(ctx, id);
  return r ? toAgent(r, (await accountsOf(ctx)).get(r.id) ?? []) : null;
}

export async function createAgent(ctx: ServerContext, v: { name: string; webhookUrl?: string | null; builtin?: boolean; instructions?: string }): Promise<{ agent: CareAgent; key: string }> {
  const id = `ag_${crypto.randomBytes(6).toString('hex')}`;
  const key = newKey();
  const url = v.builtin ? runnerWebhook(id) : v.webhookUrl ?? null;
  ctx.db.transaction(() => {
    ctx.db.prepare('INSERT INTO care_agents (id, name, webhook_url, key_enc, key_last4) VALUES (?,?,?,?,?)').run(id, v.name, url, cipher().encrypt(key), key.slice(-4));
    if (v.instructions) ctx.db.prepare('INSERT INTO care_agent_profiles (agent_id, instructions) VALUES (?, ?)').run(id, v.instructions);
  })();
  return { agent: (await getAgent(ctx, id))!, key };
}

export async function updateAgent(ctx: ServerContext, id: string, v: { name?: string; webhookUrl?: string | null; enabled?: boolean; emailConnectionId?: string | null }): Promise<CareAgent | null> {
  if (!await agentRow(ctx, id)) return null;
  if (v.emailConnectionId !== undefined) ctx.db.prepare('UPDATE care_agents SET email_connection_id=? WHERE id=?').run(v.emailConnectionId, id);
  if (v.name !== undefined) await ctx.db.prepare('UPDATE care_agents SET name=? WHERE id=?').run(v.name, id);
  if (v.webhookUrl !== undefined) await ctx.db.prepare('UPDATE care_agents SET webhook_url=?, last_error=NULL WHERE id=?').run(v.webhookUrl, id);
  if (v.enabled !== undefined) await ctx.db.prepare('UPDATE care_agents SET enabled=? WHERE id=?').run(v.enabled ? 1 : 0, id);
  return getAgent(ctx, id);
}

export async function rotateAgentKey(ctx: ServerContext, id: string): Promise<{ agent: CareAgent; key: string } | null> {
  if (!await agentRow(ctx, id)) return null;
  const key = newKey();
  await ctx.db.prepare('UPDATE care_agents SET key_enc=?, key_last4=? WHERE id=?').run(cipher().encrypt(key), key.slice(-4), id);
  return { agent: (await getAgent(ctx, id))!, key };
}

/** Xoá agent: page đang giao cho nó quay về GenBot. */
export async function deleteAgent(ctx: ServerContext, id: string): Promise<boolean> {
  await ctx.db.prepare("UPDATE care_account_assignments SET dm_engine='genbot', sdk_agent_id=NULL WHERE sdk_agent_id=?").run(id);
  const r = await ctx.db.prepare('DELETE FROM care_agents WHERE id=?').run(id);
  return r.changes > 0;
}

const sameKey = (a: string, b: string) => {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Ai đang gọi: agent trong bảng (chỉ khi bật), agent .env, hoặc null. */
export async function agentByKey(ctx: ServerContext, key: string, env: NodeJS.ProcessEnv = process.env): Promise<AgentTarget | null> {
  if (!key) return null;
  const e = envAgent(env);
  if (e && sameKey(key, e.key)) return e;
  const rows = (await ctx.db.prepare('SELECT * FROM care_agents WHERE enabled=1').all()) as AgentRow[];
  for (const r of rows) {
    let k: string;
    try { k = cipher().decrypt(r.key_enc); } catch { continue; }
    if (sameKey(key, k)) return { id: r.id, name: r.name, webhookUrl: r.webhook_url, key: k };
  }
  return null;
}

/** Agent có sẵn đang bật, kèm khoá (chỉ trả cho tiến trình agent có sẵn, xác thực bằng mã bí mật runner). */
export async function runnerAgents(ctx: ServerContext): Promise<{ id: string; name: string; key: string }[]> {
  const rows = (await ctx.db.prepare('SELECT * FROM care_agents WHERE enabled=1 ORDER BY created_at').all()) as AgentRow[];
  const out: { id: string; name: string; key: string }[] = [];
  for (const r of rows) {
    if (r.webhook_url !== runnerWebhook(r.id)) continue;
    try { out.push({ id: r.id, name: r.name, key: cipher().decrypt(r.key_enc) }); } catch { /* khoá hỏng: bỏ qua */ }
  }
  return out;
}

export async function hasAnyAgent(ctx: ServerContext, env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  return !!envAgent(env) || !!(await ctx.db.prepare('SELECT 1 FROM care_agents LIMIT 1').get());
}

/** Đích gửi của agent giao cho page (null id = agent .env). null nếu agent tắt, không còn, hoặc chưa có webhook. */
export async function agentTarget(ctx: ServerContext, agentId: string | null, env: NodeJS.ProcessEnv = process.env): Promise<AgentTarget | null> {
  if (!agentId || agentId === ENV_AGENT_ID) { const e = envAgent(env); return e?.webhookUrl ? e : null; }
  const r = await agentRow(ctx, agentId);
  if (!r || !r.enabled || !r.webhook_url) return null;
  try { return { id: r.id, name: r.name, webhookUrl: r.webhook_url, key: cipher().decrypt(r.key_enc) }; } catch { return null; }
}

export async function noteAgentCall(ctx: ServerContext, agentId: string, error: string | null): Promise<void> {
  if (agentId === ENV_AGENT_ID) return;
  await ctx.db.prepare('UPDATE care_agents SET last_called_at=?, last_error=? WHERE id=?').run(new Date().toISOString(), error, agentId);
}

/** Agent có được đụng vào nick này không. Agent .env: mọi nick. */
export async function agentCanAccess(ctx: ServerContext, agent: AgentTarget, accountId: string): Promise<boolean> {
  if (agent.id === ENV_AGENT_ID) return true;
  return !!(await ctx.db.prepare("SELECT 1 FROM care_account_assignments WHERE account_id=? AND dm_engine='sdk' AND sdk_agent_id=?").get(accountId, agent.id));
}
/** Các nick agent được thấy (null = tất cả). */
export async function agentAccounts(ctx: ServerContext, agent: AgentTarget): Promise<string[] | null> {
  if (agent.id === ENV_AGENT_ID) return null;
  return (await accountsOf(ctx)).get(agent.id) ?? [];
}

// ---------- định tuyến theo page ----------
interface RouteRow { dm_engine: string | null; sdk_agent_id: string | null; escalate_bot_id: string | null; escalate_keywords: string | null; pos_shop_id: string | null; pos_access: 'products' | 'extended' }

export async function getRoute(ctx: ServerContext, accountId: string): Promise<CareRoute> {
  const r = (await ctx.db.prepare('SELECT dm_engine, sdk_agent_id, escalate_bot_id, escalate_keywords, pos_shop_id, pos_access FROM care_account_assignments WHERE account_id=?').get(accountId)) as RouteRow | undefined;
  return {
    engine: r?.dm_engine === 'sdk' ? 'sdk' : 'genbot',
    agentId: r?.sdk_agent_id ?? null,
    escalateBotId: r?.escalate_bot_id ?? null,
    escalateKeywords: (r?.escalate_keywords ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
    posShopId: r?.pos_shop_id ?? null,
    ...(r?.pos_shop_id && { posAccess: r.pos_access }),
  };
}

export class RouteError extends Error { constructor(message: string) { super(message); } }

export async function setRoute(ctx: ServerContext, accountId: string, v: CareRoute, assignment?: CareAssignment): Promise<CareRoute> {
  if (!ctx.db.prepare('SELECT 1 FROM zalo_accounts WHERE id=?').get(accountId)) throw new RouteError('Không có nick/page này.');
  if (v.agentId && v.agentId !== ENV_AGENT_ID && !ctx.db.prepare('SELECT 1 FROM care_agents WHERE id=?').get(v.agentId)) throw new RouteError('Không có agent này.');
  if (v.escalateBotId && !botExists(ctx, v.escalateBotId)) throw new RouteError('Không có bot GenBot này.');
  if (v.posShopId && !ctx.db.prepare('SELECT 1 FROM pos_shops WHERE shop_id=?').get(v.posShopId)) throw new RouteError('Chưa thêm cửa hàng POS này.');
  const agentId = v.agentId === ENV_AGENT_ID ? null : v.agentId;
  if (assignment) {
    if (v.engine === 'sdk' && !agentId) throw new RouteError('Chọn agent Vercel AI SDK.');
    for (const id of [assignment.dm.botId, assignment.group.botId]) {
      if (id && !botExists(ctx, id)) throw new RouteError('Bot GenBot không còn tồn tại.');
    }
  }
  ctx.db.transaction(() => {
    if (assignment) setAssignment(ctx, accountId, assignment);
    ctx.db.prepare(
      `INSERT INTO care_account_assignments (account_id, dm_engine, sdk_agent_id, escalate_bot_id, escalate_keywords, pos_shop_id, pos_access) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(account_id) DO UPDATE SET dm_engine=excluded.dm_engine, sdk_agent_id=excluded.sdk_agent_id, escalate_bot_id=excluded.escalate_bot_id, escalate_keywords=excluded.escalate_keywords, pos_shop_id=excluded.pos_shop_id, pos_access=excluded.pos_access`,
    ).run(accountId, v.engine, agentId, v.escalateBotId, v.escalateKeywords.join('\n'), v.posShopId, v.posShopId && v.posAccess === 'extended' ? 'extended' : 'products');
  })();
  return getRoute(ctx, accountId);
}

export async function listRoutes(ctx: ServerContext): Promise<Record<string, CareRoute>> {
  const ids = (await ctx.db.prepare('SELECT account_id FROM care_account_assignments').all()) as { account_id: string }[];
  const out: Record<string, CareRoute> = {};
  for (const r of ids) out[r.account_id] = await getRoute(ctx, r.account_id);
  return out;
}

export const isEscalated = (escalatedAt: string | null | undefined, nowMs = Date.now()) =>
  !!escalatedAt && nowMs - Date.parse(escalatedAt) < ESCALATE_TTL_MS;

export const matchesEscalate = (texts: string[], keywords: string[]) => keywords.length > 0 && texts.some((t) => matchesHandoff(t, keywords));

export async function markEscalated(ctx: ServerContext, conversationId: number, reason: string): Promise<void> {
  await ctx.db.prepare('UPDATE care_conversations SET escalated_at=?, escalated_reason=? WHERE id=?').run(new Date().toISOString(), reason.slice(0, 300), conversationId);
  await logActivity(ctx, conversationId, 'escalate', `Chuyển GenBot: ${reason}`.slice(0, 200));
}

/** Đưa hội thoại về lại agent SDK (bỏ trạng thái đã chuyển GenBot). */
export async function clearEscalation(ctx: ServerContext, conversationId: number): Promise<void> {
  await ctx.db.prepare('UPDATE care_conversations SET escalated_at=NULL, escalated_reason=NULL WHERE id=?').run(conversationId);
}
