// Bot GenBot nhận việc Video Studio: một bot cho mỗi loại mẫu (motion, edit). Lưu ở bảng settings, khoá studio.bot.<kind>.
import { genbotAuthHeaders } from '../genbot/device.js';
import { STUDIO_KINDS, type StudioBot, type StudioKind } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { detectGenbotUi } from '../genbot/ui.js';
import { StudioError } from './errors.js';
import { ensureGhostSkillLink, ghostBotSkill } from './ghost.js';
import { settingsOf } from '../pg/settings.js';
import { botById } from '../bots/store.js';

export interface BotDeps {
  fetch?: typeof fetch;
  /** Địa chỉ UI GenBot; undefined = tự dò, null = coi như GenBot tắt. */
  ui?: string | null;
}

interface BotRef { id: string; name: string; bot_id: string }
const keyOf = (kind: StudioKind) => `studio.bot.${kind}`;

export function getStudioBotId(ctx: ServerContext, kind: StudioKind): string | null {
  return settingsOf(ctx.db).get(keyOf(kind)) || null;
}

async function resolveUi(deps: BotDeps): Promise<string | null> {
  const ui = deps.ui !== undefined ? deps.ui : await detectGenbotUi();
  return ui ? ui.replace(/\/+$/, '') : null;
}

async function readActs(genbotId: string, deps: BotDeps): Promise<boolean | null> {
  try {
    const ui = await resolveUi(deps);
    if (!ui) return null;
    const res = await (deps.fetch ?? fetch)(`${ui}/api/bots/${encodeURIComponent(genbotId)}/bot-api`, { redirect: 'manual', headers: genbotAuthHeaders(), signal: AbortSignal.timeout(3000) });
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
  const row = id ? (botById(ctx.db, id) as BotRef | undefined) : undefined;
  if (!row) return empty(kind);
  return { kind, botId: row.id, genbotBotId: row.bot_id, botName: row.name, actsAsOwner: await readActs(row.bot_id, deps) };
}

/** Bot đã chọn cho một loại mẫu: id hàng bảng bots + id bên GenBot. */
export function studioBotRow(ctx: ServerContext, kind: StudioKind): BotRef | null {
  const id = getStudioBotId(ctx, kind);
  return id ? ((botById(ctx.db, id) as BotRef | undefined) ?? null) : null;
}
export const studioUi = resolveUi;

export async function getStudioBots(ctx: ServerContext, deps: BotDeps = {}): Promise<StudioBot[]> {
  return Promise.all(STUDIO_KINDS.map((k) => one(ctx, k, deps)));
}

/** Bật "Acts as me" cho bot bên GenBot (không có thì bot không dùng được công cụ MCP khi nhận việc qua Bot API). true = bật được, null = không rõ. */
export async function enableActsAsOwner(genbotId: string, deps: BotDeps = {}): Promise<boolean | null> {
  try {
    const ui = await resolveUi(deps);
    if (!ui) return null;
    const res = await (deps.fetch ?? fetch)(`${ui}/api/bots/${encodeURIComponent(genbotId)}/bot-api/acts-as-owner`, {
      method: 'POST', redirect: 'manual', headers: genbotAuthHeaders({ 'content-type': 'application/json' }), body: JSON.stringify({ enabled: true }), signal: AbortSignal.timeout(4000),
    });
    return res.ok ? true : null;
  } catch {
    return null;
  }
}

/** Lưu bot cho một loại mẫu và bật "Acts as me" bên GenBot (không có thì bot không dùng được công cụ MCP khi nhận việc qua Bot API). */
export async function setStudioBot(ctx: ServerContext, kind: StudioKind, botId: string | null, deps: BotDeps = {}): Promise<StudioBot> {
  if (botId === null) {
    void settingsOf(ctx.db).set(keyOf(kind), null);
    return empty(kind);
  }
  const row = botById(ctx.db, botId) as BotRef | undefined;
  if (!row) throw new StudioError('Không thấy bot này. Chọn lại bot GenBot.', 404);
  void settingsOf(ctx.db).set(keyOf(kind), row.id);
  const acts = await enableActsAsOwner(row.bot_id, deps);
  if (kind === 'ghost') {
    // bot Talking Head Editor cần skill "ghost-editor": liên kết skill về vendor rồi bật nó trên bot (lỗi thì Settings báo, không chặn)
    ensureGhostSkillLink();
    await ghostBotSkill(await resolveUi(deps).catch(() => null), row.bot_id, true, deps).catch(() => null);
  }
  return { kind, botId: row.id, genbotBotId: row.bot_id, botName: row.name, actsAsOwner: acts };
}
