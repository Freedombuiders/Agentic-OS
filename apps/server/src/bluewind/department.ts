// Dựng đội bot Bluewind bên GenBot: 8 bot + department "bluewind" + bối cảnh chung. Chạy lại nhiều lần được (idempotent).
// Mỗi bot: tìm theo tên (không phân biệt hoa thường) hoặc tạo → ghi SOUL → liên kết Bot API → bật "Acts as me" → cài skill.
// Một bot lỗi không làm hỏng bot khác (ghi vào problem). Không bao giờ log hay trả khoá.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { BW_BOT_NAME, BW_ROLES, BW_SECTION, type BwRole, type BwTeamStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { call, fetchBots, GenbotLinkError, linkGenbotBot, resolveUi, type GenbotDeps } from '../genbot/bots.js';
import { enableActsAsOwner } from '../storyboard/bot.js';
import { BW_ROSTER, bluewindSectionContext, bluewindSkillDir, BW_SKILL } from './roster.js';
import { getTeamStatus, type BwTeamDeps } from './team.js';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const ok = (s: number) => s >= 200 && s < 300;
const errText = (data: unknown): string | null => (isObj(data) ? str(data.error) ?? str(data.message) : null);

/** GenBot không cho nạp lại skill trùng tên: chép SKILL.md mới đè bản đã cài trong workspace của bot (máy này). */
function syncInstalledSkill(genbotId: string, skillName: string, text: string): void {
  if (!/^[\w-]+$/.test(genbotId)) return;
  const f = path.join(homedir(), '.genbot', 'workspaces', genbotId, 'skills', skillName, 'SKILL.md');
  try {
    if (existsSync(f) && readFileSync(f, 'utf8') !== text) writeFileSync(f, text);
  } catch {
    /* GenBot ở máy khác hoặc không ghi được: giữ bản cũ */
  }
}

/** Cài (hoặc bật lại, hoặc làm mới) skill cho bot GenBot. true = đã có và bật, false = GenBot từ chối, null = không làm được. */
export async function installSkillForBot(genbotId: string, skillName: string, dir: string, ui: string, deps: BwTeamDeps = {}): Promise<boolean | null> {
  const file = path.join(dir, 'SKILL.md');
  if (!existsSync(file)) return null;
  const f = deps.fetch ?? fetch;
  const base = `${ui}/api/bots/${encodeURIComponent(genbotId)}/skills`;
  try {
    const res = await f(base, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
    const body = res.ok ? ((await res.json()) as { skills?: Array<{ name?: string; enabled?: boolean }> }) : {};
    const cur = body.skills?.find((s) => s.name === skillName);
    const text = readFileSync(file, 'utf8');
    if (cur) {
      syncInstalledSkill(genbotId, skillName, text);
      if (cur.enabled) return true;
      const on = await f(`${base}/${encodeURIComponent(skillName)}`, {
        method: 'PATCH', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: true }), signal: AbortSignal.timeout(4000),
      });
      return on.ok;
    }
    const desc = /^description:\s*"?(.*?)"?\s*$/m.exec(text)?.[1] ?? 'Video quảng cáo Bluewind theo công thức 8 bước';
    const add = await f(`${ui}/api/bots/${encodeURIComponent(genbotId)}/skill-template`, {
      method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ name: skillName, description: desc.slice(0, 1024), source: dir, text: text.slice(0, 250_000), enabled: true }),
    });
    return add.ok;
  } catch {
    return null;
  }
}

/** Tìm bot theo tên hoặc tạo mới. Trả id bot GenBot. */
async function ensureGenbotBot(role: BwRole, bots: { id: string; name: string }[], deps: GenbotDeps, ui: string): Promise<string> {
  const name = BW_BOT_NAME[role];
  const found = bots.find((b) => b.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  const r0 = BW_ROSTER[role];
  const base = { name, title: r0.title, description: r0.description.slice(0, 200) };
  let r = await call(deps, `${ui}/api/bots`, {
    method: 'POST',
    body: JSON.stringify({ ...base, modelSelection: { instanceId: 'claude', model: 'claude-sonnet-5-5' }, requireAvailableModel: true, useDefaults: false }),
  });
  if (!ok(r.status)) r = await call(deps, `${ui}/api/bots`, { method: 'POST', body: JSON.stringify({ ...base, useDefaults: false }) });
  const bot = isObj(r.data) && isObj(r.data.bot) ? r.data.bot : null;
  const id = bot ? str(bot.id) : null;
  if (!ok(r.status) || !id) throw new GenbotLinkError('GENBOT_ERROR', errText(r.data) ?? `GenBot không tạo được bot "${name}" (lỗi ${r.status}).`, 502);
  return id;
}

/** Làm một vai: trả câu báo vấn đề (null = ổn). */
async function setupRole(ctx: ServerContext, role: BwRole, bots: { id: string; name: string }[], deps: GenbotDeps, ui: string): Promise<{ genbotId: string | null; problem: string | null }> {
  const entry = BW_ROSTER[role];
  let genbotId: string | null = null;
  const soft: string[] = [];
  try {
    genbotId = await ensureGenbotBot(role, bots, deps, ui);
    const soul = await call(deps, `${ui}/api/bots/${encodeURIComponent(genbotId)}`, { method: 'PATCH', body: JSON.stringify({ soul: entry.soul() }) });
    if (!ok(soul.status)) {
      ctx.log(`[bluewind] không ghi được SOUL cho ${BW_BOT_NAME[role]} (${soul.status})`);
      soft.push('Không ghi được SOUL cho bot.');
    }
    try {
      await linkGenbotBot(ctx, genbotId, {}, { ...deps, ui });
    } catch (e) {
      if (e instanceof GenbotLinkError && e.code === 'KEY_EXISTS') await linkGenbotBot(ctx, genbotId, { replaceKey: true }, { ...deps, ui });
      else throw e;
    }
    const acts = await enableActsAsOwner(genbotId, { fetch: deps.fetch, ui });
    if (acts !== true) soft.push('Chưa bật được "Acts as me" cho bot.');
    for (const skill of entry.skillNames) {
      const dir = skill === BW_SKILL ? bluewindSkillDir() : null;
      const done = dir ? await installSkillForBot(genbotId, skill, dir, ui, deps) : null;
      if (done !== true) soft.push(`Chưa cài được skill ${skill}.`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Lỗi không rõ.';
    ctx.log(`[bluewind] lỗi dựng bot ${BW_BOT_NAME[role]}: ${msg}`);
    return { genbotId, problem: msg.slice(0, 300) };
  }
  return { genbotId, problem: soft.length ? soft.join(' ') : null };
}

/** Tạo đủ đội bot + department + bối cảnh chung bên GenBot rồi trả tình trạng đội. Ném GenbotLinkError khi GenBot không chạy. */
export async function ensureBluewindTeam(ctx: ServerContext, deps: BwTeamDeps = {}): Promise<BwTeamStatus> {
  const ui = await resolveUi(deps);
  const bots = await fetchBots(deps, ui);

  const problems: Partial<Record<BwRole, string>> = {};
  const ids: string[] = [];
  for (const role of BW_ROLES) {
    const r = await setupRole(ctx, role, bots, deps, ui);
    if (r.genbotId) ids.push(r.genbotId);
    if (r.problem) problems[role] = r.problem;
  }

  let error: string | null = null;
  if (ids.length) {
    const sec = await call(deps, `${ui}/api/sidebar-sections`, { method: 'POST', body: JSON.stringify({ name: BW_SECTION, botIds: ids }) });
    if (!ok(sec.status)) error = `GenBot không gom được bot vào department "${BW_SECTION}" (lỗi ${sec.status}${errText(sec.data) ? `: ${errText(sec.data)}` : ''}).`;
  }
  const ctxRes = await call(deps, `${ui}/api/section-context?section=${encodeURIComponent(BW_SECTION)}`, { method: 'PUT', body: JSON.stringify({ text: bluewindSectionContext() }) });
  if (!ok(ctxRes.status)) {
    const msg = `GenBot không ghi được bối cảnh chung của department (lỗi ${ctxRes.status}${errText(ctxRes.data) ? `: ${errText(ctxRes.data)}` : ''}).`;
    error = error ? `${error} ${msg}` : msg;
  }
  return getTeamStatus(ctx, { ...deps, ui }, { problems, error });
}
