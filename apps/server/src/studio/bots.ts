// Bot GenBot nhận việc Video Studio: một bot cho mỗi loại mẫu (motion, edit). Lưu ở bảng settings, khoá studio.bot.<kind>.
import { STUDIO_KINDS, type StudioBot, type StudioKind } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { detectGenbotUi } from '../genbot/ui.js';
import { StudioError } from './errors.js';
import { ensureGhostSkillLink, ghostBotSkill } from './ghost.js';

export interface BotDeps {
  fetch?: typeof fetch;
  /** Địa chỉ UI GenBot; undefined = tự dò, null = coi như GenBot tắt. */
  ui?: string | null;
}

interface BotRef { id: string; name: string; bot_id: string }
const keyOf = (kind: StudioKind) => `studio.bot.${kind}`;

export function getStudioBotId(ctx: ServerContext, kind: StudioKind): string | null {
  return (ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(keyOf(kind)) as { value: string } | undefined)?.value || null;
}

async function resolveUi(deps: BotDeps): Promise<string | null> {
  const ui = deps.ui !== undefined ? deps.ui : await detectGenbotUi();
  return ui ? ui.replace(/\/+$/, '') : null;
}

async function readActs(genbotId: string, deps: BotDeps): Promise<boolean | null> {
  try {
    const ui = await resolveUi(deps);
    if (!ui) return null;
    const res = await (deps.fetch ?? fetch)(`${ui}/api/bots/${encodeURIComponent(genbotId)}/bot-api`, { redirect: 'manual', signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { actsAsOwner?: unknown };
    return typeof body.actsAsOwner === 'boolean' ? body.actsAsOwner : null;
  } catch {
    return null;
  }
}

const empty = (kind: StudioKind): StudioBot => ({ kind, botId: null, genbotBotId: null, botName: null, actsAsOwner: null });

async function one(ctx: ServerContext, kind: StudioKind, deps: BotDeps): Promise<StudioBot> {
  const id = getStudioBotId(ctx, kind);
  const row = id ? (ctx.db.prepare('SELECT id, name, bot_id FROM bots WHERE id=?').get(id) as BotRef | undefined) : undefined;
  if (!row) return empty(kind);
  return { kind, botId: row.id, genbotBotId: row.bot_id, botName: row.name, actsAsOwner: await readActs(row.bot_id, deps) };
}

/** Bot đã chọn cho một loại mẫu: id hàng bảng bots + id bên GenBot. */
export function studioBotRow(ctx: ServerContext, kind: StudioKind): BotRef | null {
  const id = getStudioBotId(ctx, kind);
  return id ? ((ctx.db.prepare('SELECT id, name, bot_id FROM bots WHERE id=?').get(id) as BotRef | undefined) ?? null) : null;
}
export const studioUi = resolveUi;

export async function getStudioBots(ctx: ServerContext, deps: BotDeps = {}): Promise<StudioBot[]> {
  return Promise.all(STUDIO_KINDS.map((k) => one(ctx, k, deps)));
}

/** Lưu bot cho một loại mẫu và bật "Acts as me" bên GenBot (không có thì bot không dùng được công cụ MCP khi nhận việc qua Bot API). */
export async function setStudioBot(ctx: ServerContext, kind: StudioKind, botId: string | null, deps: BotDeps = {}): Promise<StudioBot> {
  if (botId === null) {
    ctx.db.prepare('DELETE FROM settings WHERE key=?').run(keyOf(kind));
    return empty(kind);
  }
  const row = ctx.db.prepare('SELECT id, name, bot_id FROM bots WHERE id=?').get(botId) as BotRef | undefined;
  if (!row) throw new StudioError('Không thấy bot này. Chọn lại bot GenBot.', 404);
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(keyOf(kind), row.id);
  let acts: boolean | null = null;
  try {
    const ui = await resolveUi(deps);
    if (ui) {
      const res = await (deps.fetch ?? fetch)(`${ui}/api/bots/${encodeURIComponent(row.bot_id)}/bot-api/acts-as-owner`, {
        method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: true }), signal: AbortSignal.timeout(4000),
      });
      acts = res.ok ? true : null;
    }
  } catch {
    acts = null;
  }
  if (kind === 'ghost') {
    // bot Talking Head Editor cần skill "ghost-editor": liên kết skill về vendor rồi bật nó trên bot (lỗi thì Settings báo, không chặn)
    ensureGhostSkillLink();
    await ghostBotSkill(await resolveUi(deps).catch(() => null), row.bot_id, true, deps).catch(() => null);
  }
  return { kind, botId: row.id, genbotBotId: row.bot_id, botName: row.name, actsAsOwner: acts };
}
