// Webhook báo agent ngoài có tin khách mới. Thân JSON, header `x-aios-signature: sha256=<HMAC-SHA256(thân, khoá agent)>`.
// Gom 1,5 giây mỗi hội thoại, thử lại 1 lần, ghi lần gọi/lỗi cuối vào care_agents.
import crypto from 'node:crypto';
import type { CareSimulateBody, CareSimulateResult } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { envAgent, noteAgentCall, type AgentTarget } from './agents.js';
import { agentThread } from './agent-thread.js';

const DEBOUNCE_MS = 1500;
const TIMEOUT_MS = 10_000;

export const signBody = (body: string, key: string) => `sha256=${crypto.createHmac('sha256', key).update(body).digest('hex')}`;

export interface NotifyDeps { fetch?: typeof fetch; debounceMs?: number }
const pending = new Map<string, NodeJS.Timeout>();

/** Báo một agent (đã có webhook) về tin mới của hội thoại. */
export function notifyTarget(ctx: ServerContext, conversationId: number, target: AgentTarget, deps: NotifyDeps = {}): void {
  if (!target.webhookUrl) return;
  const k = `${target.id}#${conversationId}`;
  const old = pending.get(k);
  if (old) clearTimeout(old);
  const t = setTimeout(() => {
    pending.delete(k);
    void deliverEvent(ctx, conversationId, target, deps.fetch ?? fetch).catch((e) => ctx.log(`[agent] webhook lỗi: ${e instanceof Error ? e.message : String(e)}`));
  }, deps.debounceMs ?? DEBOUNCE_MS);
  t.unref?.();
  pending.set(k, t);
}

/** Báo agent mặc định trong .env (AIOS_AGENT_API_KEY + AIOS_AGENT_WEBHOOK_URL). Không cấu hình thì không làm gì. */
export function notifyAgent(ctx: ServerContext, conversationId: number, deps: NotifyDeps & { env?: NodeJS.ProcessEnv } = {}): void {
  const a = envAgent(deps.env);
  if (a?.webhookUrl) notifyTarget(ctx, conversationId, a, deps);
}

async function deliverEvent(ctx: ServerContext, conversationId: number, target: AgentTarget, fetchFn: typeof fetch): Promise<void> {
  const thread = await agentThread(ctx, conversationId, 10);
  if (!thread) return;
  const body = JSON.stringify({ event: 'message.created', id: crypto.randomUUID(), at: new Date().toISOString(), agentId: target.id, conversation: thread });
  const headers = { 'content-type': 'application/json', 'x-aios-event': 'message.created', 'x-aios-signature': signBody(body, target.key) };
  let err = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchFn(target.webhookUrl!, { method: 'POST', headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) { await noteAgentCall(ctx, target.id, null); return; }
      err = `Webhook trả HTTP ${res.status}`;
    } catch (e) {
      err = `Không gọi được webhook: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  ctx.log(`[agent] ${target.name}: ${err}`);
  await noteAgentCall(ctx, target.id, err.slice(0, 300));
}

const SIM_TIMEOUT_MS = 180_000;

/**
 * Giả lập bằng agent ngoài: POST <gốc webhook>/simulate (ký như webhook) với hội thoại giả, agent trả câu nó sẽ gửi
 * mà không đụng hội thoại thật. Thân: { event: 'simulate', accountId, accountLabel, kind, messages[{from,text,name?}] }.
 * Agent trả { action: 'reply'|'handoff'|'skip', text?, reason? }.
 */
export async function simulateAgent(ctx: ServerContext, target: AgentTarget, v: CareSimulateBody, fetchFn: typeof fetch = fetch): Promise<CareSimulateResult> {
  const fail = (reason: string): CareSimulateResult => ({ stage: 'error', action: 'error', text: null, reason, botName: target.name, images: [] });
  if (!target.webhookUrl) return fail('Agent chưa có webhook nên không giả lập được.');
  const label = v.accountId ? ((await ctx.db.prepare('SELECT label FROM zalo_accounts WHERE id=?').get(v.accountId)) as { label: string } | undefined)?.label ?? null : null;
  const body = JSON.stringify({
    event: 'simulate', id: crypto.randomUUID(), at: new Date().toISOString(), agentId: target.id,
    accountId: v.accountId ?? null, accountLabel: label, kind: v.kind,
    messages: v.messages.map((m) => ({ from: m.sender === 'customer' ? 'customer' : 'staff', text: m.text, name: m.name ?? null })),
  });
  try {
    const res = await fetchFn(new URL('simulate', target.webhookUrl), {
      method: 'POST', body, signal: AbortSignal.timeout(SIM_TIMEOUT_MS),
      headers: { 'content-type': 'application/json', 'x-aios-event': 'simulate', 'x-aios-signature': signBody(body, target.key) },
    });
    const j = (await res.json().catch(() => null)) as { action?: string; text?: string | null; reason?: string; error?: string; model?: unknown; images?: unknown } | null;
    if (!res.ok || !j) return fail(j?.error ?? `Agent trả HTTP ${res.status}`);
    const action = j.action === 'reply' || j.action === 'handoff' || j.action === 'skip' ? j.action : null;
    if (!action) return fail(`Agent trả sai định dạng: ${JSON.stringify(j).slice(0, 200)}`);
    const text = (j.text ?? '').trim() || null;
    if (action === 'reply' && !text) return fail('Agent trả lời rỗng.');
    // Ảnh agent định gửi kèm (ảnh mẫu): chỉ nhận đường xem ảnh mẫu của chính AIOS.
    const images = (Array.isArray(j.images) ? j.images : [])
      .filter((im): im is { slug: string; name: string; url: string } => !!im && typeof im.slug === 'string' && typeof im.name === 'string' && typeof im.url === 'string' && /^\/api\/care\/quick-replies\/\d+\/images\/\d+$/.test(im.url))
      .slice(0, 10);
    const model = typeof j.model === 'string' ? j.model.trim().slice(0, 160) : undefined;
    return { stage: 'bot', action, text, model, reason: j.reason ?? '', botName: target.name, images: action === 'reply' ? images : [] };
  } catch (e) {
    return fail(`Không gọi được agent: ${e instanceof Error ? e.message : String(e)}`);
  }
}
