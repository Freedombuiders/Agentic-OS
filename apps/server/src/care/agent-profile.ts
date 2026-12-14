// Hồ sơ agent ngoài sửa trên AIOS: lời dặn, nhóm hàng không tự chăm, mục kiến thức. Agent đọc qua cổng
// (GET /api/hooks/agent/profile); quản trị sửa qua /api/care-agents/agents/:id/profile và /docs.
import type { CareAgentDoc, CareAgentProfile, CareAgentProfileUpdate, CareRestrictedGroup } from '@aios/shared';
import { CareRestrictedGroupSchema } from '@aios/shared';
import crypto from 'node:crypto';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { AgentTarget } from './agents.js';
import { signBody } from './agent-notify.js';

const nowIso = () => new Date().toISOString();

function parseRestricted(j: string | null | undefined): CareRestrictedGroup[] {
  try {
    const v = JSON.parse(j || '[]');
    return Array.isArray(v) ? v.flatMap((x) => { const p = CareRestrictedGroupSchema.safeParse(x); return p.success ? [p.data] : []; }) : [];
  } catch { return []; }
}

export async function agentExists(ctx: ServerContext, agentId: string): Promise<boolean> {
  return !!(await ctx.db.prepare('SELECT 1 FROM care_agents WHERE id=?').get(agentId));
}

export async function getProfile(ctx: ServerContext, agentId: string): Promise<CareAgentProfile> {
  const r = (await ctx.db.prepare('SELECT instructions, restricted_json, updated_at FROM care_agent_profiles WHERE agent_id=?').get(agentId)) as
    { instructions: string; restricted_json: string; updated_at: string } | undefined;
  if (!r) return { configured: false, instructions: '', restricted: [], updatedAt: null };
  return { configured: true, instructions: r.instructions, restricted: parseRestricted(r.restricted_json), updatedAt: r.updated_at };
}

export async function saveProfile(ctx: ServerContext, agentId: string, v: CareAgentProfileUpdate): Promise<CareAgentProfile> {
  const cur = await getProfile(ctx, agentId);
  const instructions = v.instructions ?? cur.instructions;
  const restricted = v.restricted ?? cur.restricted;
  await ctx.db.prepare(
    `INSERT INTO care_agent_profiles (agent_id, instructions, restricted_json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (agent_id) DO UPDATE SET instructions=excluded.instructions, restricted_json=excluded.restricted_json, updated_at=excluded.updated_at`,
  ).run(agentId, instructions, JSON.stringify(restricted), nowIso());
  return getProfile(ctx, agentId);
}

/** Bỏ hồ sơ: agent quay về bộ mặc định đóng gói kèm agent. */
export async function resetProfile(ctx: ServerContext, agentId: string): Promise<void> {
  await ctx.db.prepare('DELETE FROM care_agent_profiles WHERE agent_id=?').run(agentId);
  await ctx.db.prepare('DELETE FROM care_agent_docs WHERE agent_id=?').run(agentId);
}

const toDoc = (r: any): CareAgentDoc => ({ id: Number(r.id), title: r.title, body: r.body, position: Number(r.position), updatedAt: r.updated_at });

export async function listDocs(ctx: ServerContext, agentId: string): Promise<CareAgentDoc[]> {
  return ((await ctx.db.prepare('SELECT * FROM care_agent_docs WHERE agent_id=? ORDER BY position, id').all(agentId)) as any[]).map(toDoc);
}

export async function createDoc(ctx: ServerContext, agentId: string, v: { title: string; body: string }): Promise<CareAgentDoc> {
  const pos = (await ctx.db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM care_agent_docs WHERE agent_id=?').get(agentId)) as { n: number };
  const r = await ctx.db.prepare('INSERT INTO care_agent_docs (agent_id, title, body, position, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(agentId, v.title, v.body, Number(pos.n), nowIso());
  // Có mục kiến thức thì coi như đã có hồ sơ (tránh agent bỏ qua mục vừa thêm vì chưa "cấu hình").
  await ctx.db.prepare('INSERT INTO care_agent_profiles (agent_id) VALUES (?) ON CONFLICT (agent_id) DO NOTHING').run(agentId);
  return toDoc(await ctx.db.prepare('SELECT * FROM care_agent_docs WHERE id=?').get(r.lastInsertRowid));
}

export async function updateDoc(ctx: ServerContext, agentId: string, id: number, v: { title?: string; body?: string; position?: number }): Promise<CareAgentDoc | null> {
  const cur = (await ctx.db.prepare('SELECT * FROM care_agent_docs WHERE id=? AND agent_id=?').get(id, agentId)) as any;
  if (!cur) return null;
  await ctx.db.prepare('UPDATE care_agent_docs SET title=?, body=?, position=?, updated_at=? WHERE id=?')
    .run(v.title ?? cur.title, v.body ?? cur.body, v.position ?? Number(cur.position), nowIso(), id);
  return toDoc(await ctx.db.prepare('SELECT * FROM care_agent_docs WHERE id=?').get(id));
}

export async function deleteDoc(ctx: ServerContext, agentId: string, id: number): Promise<boolean> {
  return (await ctx.db.prepare('DELETE FROM care_agent_docs WHERE id=? AND agent_id=?').run(id, agentId)).changes > 0;
}

/** Dữ liệu agent tải về: null khi chưa có hồ sơ (agent dùng bộ mặc định của nó). */
export async function profileForAgent(ctx: ServerContext, agentId: string): Promise<(CareAgentProfile & { docs: CareAgentDoc[] }) | null> {
  const p = await getProfile(ctx, agentId);
  if (!p.configured) return null;
  return { ...p, docs: await listDocs(ctx, agentId) };
}

const DefaultsSchema = z.object({
  instructions: z.string().max(30_000),
  restricted: z.array(CareRestrictedGroupSchema).max(20),
  docs: z.array(z.object({ title: z.string().trim().min(1).max(120), body: z.string().max(300_000) })).max(100),
});

/**
 * Nạp bộ mặc định agent đóng gói sẵn (lời dặn, nhóm chặn, sổ tay) vào AIOS để sửa trên giao diện.
 * Gọi POST <gốc webhook>/defaults (ký như webhook). Thay toàn bộ hồ sơ và mục kiến thức hiện có.
 */
export async function importAgentDefaults(ctx: ServerContext, target: AgentTarget, fetchFn: typeof fetch = fetch): Promise<{ docs: number }> {
  if (!target.webhookUrl) throw new Error('Agent chưa có webhook nên không lấy được bộ mặc định.');
  const body = JSON.stringify({ event: 'defaults', id: crypto.randomUUID(), at: new Date().toISOString(), agentId: target.id });
  const res = await fetchFn(new URL('defaults', target.webhookUrl), {
    method: 'POST', body, signal: AbortSignal.timeout(30_000),
    headers: { 'content-type': 'application/json', 'x-aios-event': 'defaults', 'x-aios-signature': signBody(body, target.key) },
  });
  if (!res.ok) throw new Error(`Agent trả HTTP ${res.status} khi lấy bộ mặc định.`);
  const p = DefaultsSchema.safeParse(await res.json().catch(() => null));
  if (!p.success) throw new Error(`Bộ mặc định của agent sai định dạng: ${p.error.issues[0]?.message ?? ''}`);
  const db = ctx.db;
  await db.transaction(async () => {
    await db.prepare('DELETE FROM care_agent_docs WHERE agent_id=?').run(target.id);
    await saveProfile(ctx, target.id, { instructions: p.data.instructions, restricted: p.data.restricted });
    let i = 0;
    for (const d of p.data.docs) {
      await db.prepare('INSERT INTO care_agent_docs (agent_id, title, body, position, updated_at) VALUES (?, ?, ?, ?, ?)').run(target.id, d.title, d.body, i++, nowIso());
    }
  })();
  return { docs: p.data.docs.length };
}
