// Đội bot Spa bên GenBot: tình trạng, dựng đội (14 bot + department "lenxy-spa" + bối cảnh chung),
// giao việc, bật/tắt lịch chạy. Cài skill qua genbot/skills.ts.
// Dựng đội chạy lại nhiều lần được: bot tìm theo tên, có rồi thì chỉ làm mới SOUL, skill, liên kết.
import {
  SPA_BOT_ROLES,
  SPA_BOT_ROLE_META,
  SPA_BOT_SECTION,
  spaBotName,
  type AgentTask,
  type SpaBotAsk,
  type SpaBotRole,
  type SpaBotSettings,
  type SpaBotTeam,
  type SpaBotTeamMember,
} from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { dispatchAgentTask, type AgentTaskDeps } from '../../../agent-tasks/service.js';
import type { BotRow } from '../../../bots/service.js';
import { call, fetchBots, GenbotLinkError, linkGenbotBot, resolveUi, type GenbotDeps } from '../../../genbot/bots.js';
import { enableActsAsOwner } from '../../../storyboard/bot.js';
import { installSkillForBot } from '../../../genbot/skills.js';
import { ROLE_TOOLS, defaultTask, skillDir, skillsOf } from './roles.js';
import { spaStoresFor, type SpaStores } from '../stores.js';
import { spaBotSoul, spaSectionContext } from './soul.js';
import { botByName } from '../../../bots/store.js';
import { seqMap } from "../../../lib/seq.js";

export type SpaBotDeps = GenbotDeps &
  AgentTaskDeps & {
    /** Store spa (cài đặt bot, khách). Bỏ trống = spaStoresFor(ctx). Route truyền đúng store của nó. */
    stores?: SpaStores;
  };

/** Phần dữ liệu spa của đội bot: SQLite cũ hoặc Postgres. Bảng AIOS bots/agent_tasks vẫn đọc ctx.db. */
const botStore = (ctx: ServerContext, deps: { stores?: SpaStores }) => (deps.stores ?? spaStoresFor(ctx)).bots;

export class SpaBotError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const ok = (s: number) => s >= 200 && s < 300;
const errText = (data: unknown): string | null => (isObj(data) ? str(data.error) ?? str(data.message) : null);

/** Hàng bảng bots của AIOS cho một vai (tìm theo tên bot GenBot), ưu tiên hàng đã có khoá. */
const botRow = (ctx: ServerContext, role: SpaBotRole): BotRow | undefined =>
  botByName(ctx.db, spaBotName(role)) as BotRow | undefined;

async function lastTask(ctx: ServerContext, role: SpaBotRole): Promise<SpaBotTeamMember['lastTask']> {
  const t = (await ctx.db
      .prepare("SELECT id, status, note, thread, created_at FROM agent_tasks WHERE kind = 'spa-bot' AND (subject_id = ? OR subject_id LIKE ?) ORDER BY created_at DESC, rowid DESC LIMIT 1")
      .get(`spa:${role}`, `spa:${role}:%`)) as { id: string; status: string; note: string; thread: string | null; created_at: string } | undefined;
  return t ? { id: t.id, status: t.status, note: t.note, thread: t.thread, createdAt: t.created_at } : null;
}

// ---------------------------------------------------------------- tình trạng

/** Tình trạng đội. GenBot tắt thì genbotUp:false, không ném lỗi. */
export async function getSpaTeam(
  ctx: ServerContext,
  deps: SpaBotDeps = {},
  extra: { problems?: Partial<Record<SpaBotRole, string>>; error?: string | null } = {},
): Promise<SpaBotTeam> {
  const settings = await botStore(ctx, deps).getBotSettings();
  let ui: string | null = null;
  let bots: Awaited<ReturnType<typeof fetchBots>> = [];
  let sections: string[] = [];
  let contextSet = false;
  let error: string | null = extra.error ?? null;
  let genbotUp = false;
  try {
    ui = await resolveUi(deps);
    bots = await fetchBots(deps, ui);
    genbotUp = true;
  } catch (e) {
    if (!(e instanceof GenbotLinkError)) throw e;
    error = error ?? e.message;
  }
  const acts = new Map<string, boolean | null>();
  if (genbotUp && ui) {
    const base = ui;
    try {
      const s = await call(deps, `${base}/api/sidebar-sections`);
      if (ok(s.status) && isObj(s.data) && Array.isArray(s.data.sections)) sections = s.data.sections.filter((x): x is string => typeof x === 'string');
      const c = await call(deps, `${base}/api/section-context?section=${encodeURIComponent(SPA_BOT_SECTION)}`);
      contextSet = ok(c.status) && isObj(c.data) && typeof c.data.text === 'string' && c.data.text.trim().length > 0;
    } catch {
      /* coi như chưa có department/bối cảnh */
    }
    // Kiểm "Acts as me" song song cho các bot đã có.
    await Promise.all(
      SPA_BOT_ROLES.map(async (role) => {
        const gb = bots.find((b) => b.name.toLowerCase() === spaBotName(role));
        if (!gb) return;
        try {
          const r = await call(deps, `${base}/api/bots/${encodeURIComponent(gb.id)}/bot-api`);
          acts.set(gb.id, ok(r.status) && isObj(r.data) && typeof r.data.actsAsOwner === 'boolean' ? r.data.actsAsOwner : null);
        } catch {
          acts.set(gb.id, null);
        }
      }),
    );
  }

  const members: SpaBotTeamMember[] = await seqMap(SPA_BOT_ROLES, async (role) => {
        const meta = SPA_BOT_ROLE_META[role];
        const name = spaBotName(role);
        const row = botRow(ctx, role);
        const gb = bots.find((b) => b.name.toLowerCase() === name);
        const linked = !!row?.key_cipher;
        const actsAsOwner = gb ? acts.get(gb.id) ?? null : null;
        const inSection = !!gb && gb.section === SPA_BOT_SECTION;
        let problem: string | null = extra.problems?.[role] ?? null;
        if (!problem) {
          if (!genbotUp) problem = 'GenBot chưa chạy nên chưa kiểm được bot này.';
          else if (!gb) problem = 'Chưa có bot này bên GenBot. Bấm "Tạo đội bot".';
          else if (!linked) problem = 'Bot chưa liên kết với AIOS. Bấm "Tạo đội bot".';
          else if (row?.paused) problem = `Bot "${row.name}" đang tạm dừng.`;
          else if (!inSection) problem = `Bot chưa nằm trong department "${SPA_BOT_SECTION}". Bấm "Tạo đội bot".`;
          else if (actsAsOwner === false) problem = 'Chưa bật "Acts as me" nên bot không gọi được tool spa_*.';
        }
        return {
          role, group: meta.group, label: meta.label, summary: meta.summary, schedule: meta.schedule,
          botName: name, genbotBotId: gb?.id ?? null, botId: linked ? row!.id : null, inSection, actsAsOwner, problem,
          routineId: settings.routines[role] ?? null, lastTask: await lastTask(ctx, role),
        };
      });
  const sectionExists = sections.includes(SPA_BOT_SECTION) || members.some((m) => m.inSection);
  const ready = genbotUp && sectionExists && contextSet && members.every((m) => !m.problem);
  return { section: SPA_BOT_SECTION, genbotUp, sectionExists, contextSet, members, ready, error, settings };
}

// ---------------------------------------------------------------- dựng đội

async function ensureGenbotBot(role: SpaBotRole, bots: { id: string; name: string }[], deps: GenbotDeps, ui: string): Promise<string> {
  const name = spaBotName(role);
  const found = bots.find((b) => b.name.toLowerCase() === name);
  if (found) return found.id;
  const meta = SPA_BOT_ROLE_META[role];
  const base = { name, title: meta.label, description: meta.summary.slice(0, 200) };
  let r = await call(deps, `${ui}/api/bots`, {
    method: 'POST',
    body: JSON.stringify({ ...base, modelSelection: { instanceId: 'claude', model: 'claude-sonnet-5-5' }, requireAvailableModel: true, useDefaults: false }),
  });
  if (!ok(r.status)) r = await call(deps, `${ui}/api/bots`, { method: 'POST', body: JSON.stringify({ ...base, useDefaults: false }) });
  const id = isObj(r.data) && isObj(r.data.bot) ? str(r.data.bot.id) : null;
  if (!ok(r.status) || !id) throw new GenbotLinkError('GENBOT_ERROR', errText(r.data) ?? `GenBot không tạo được bot "${name}" (lỗi ${r.status}).`, 502);
  return id;
}

async function setupRole(ctx: ServerContext, role: SpaBotRole, bots: { id: string; name: string }[], deps: GenbotDeps, ui: string, settings: SpaBotSettings) {
  let genbotId: string | null = null;
  const soft: string[] = [];
  try {
    genbotId = await ensureGenbotBot(role, bots, deps, ui);
    const gid = encodeURIComponent(genbotId);
    const soul = await call(deps, `${ui}/api/bots/${gid}`, { method: 'PATCH', body: JSON.stringify({ soul: spaBotSoul(role, settings) }) });
    if (!ok(soul.status)) soft.push('Không ghi được SOUL cho bot.');
    try {
      await linkGenbotBot(ctx, genbotId, {}, { ...deps, ui });
    } catch (e) {
      if (e instanceof GenbotLinkError && e.code === 'KEY_EXISTS') await linkGenbotBot(ctx, genbotId, { replaceKey: true }, { ...deps, ui });
      else throw e;
    }
    if ((await enableActsAsOwner(genbotId, { fetch: deps.fetch, ui })) !== true) soft.push('Chưa bật được "Acts as me".');
    for (const skill of skillsOf(role)) {
      if ((await installSkillForBot(genbotId, skill, skillDir(skill), ui, deps)) !== true) soft.push(`Chưa cài được skill ${skill}.`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Lỗi không rõ.';
    ctx.log(`[spa-bot] lỗi dựng bot ${spaBotName(role)}: ${msg}`);
    return { genbotId, problem: msg.slice(0, 300) };
  }
  return { genbotId, problem: soft.length ? soft.join(' ') : null };
}

/** Tạo đủ 14 bot + department "lenxy-spa" + bối cảnh chung bên GenBot. Ném GenbotLinkError khi GenBot không chạy. */
export async function setupSpaTeam(ctx: ServerContext, deps: SpaBotDeps = {}): Promise<SpaBotTeam> {
  const ui = await resolveUi(deps);
  const bots = await fetchBots(deps, ui);
  const problems: Partial<Record<SpaBotRole, string>> = {};
  const ids: string[] = [];
  const settings = await botStore(ctx, deps).getBotSettings();
  for (const role of SPA_BOT_ROLES) {
    const r = await setupRole(ctx, role, bots, deps, ui, settings);
    if (r.genbotId) ids.push(r.genbotId);
    if (r.problem) problems[role] = r.problem;
  }
  let error: string | null = null;
  if (ids.length) {
    const sec = await call(deps, `${ui}/api/sidebar-sections`, { method: 'POST', body: JSON.stringify({ name: SPA_BOT_SECTION, botIds: ids }) });
    if (!ok(sec.status)) error = `GenBot không gom được bot vào department "${SPA_BOT_SECTION}" (lỗi ${sec.status}${errText(sec.data) ? `: ${errText(sec.data)}` : ''}).`;
  }
  const c = await call(deps, `${ui}/api/section-context?section=${encodeURIComponent(SPA_BOT_SECTION)}`, {
    method: 'PUT', body: JSON.stringify({ text: spaSectionContext(settings) }),
  });
  if (!ok(c.status)) {
    const msg = `GenBot không ghi được bối cảnh chung của department (lỗi ${c.status}).`;
    error = error ? `${error} ${msg}` : msg;
  }
  return getSpaTeam(ctx, { ...deps, ui }, { problems, error });
}

// ---------------------------------------------------------------- giao việc

export async function buildSpaAskMessage(
  ctx: ServerContext,
  ask: Pick<SpaBotAsk, 'role' | 'note' | 'customerId'>,
  deps: { stores?: SpaStores } = {},
): Promise<string> {
  const store = botStore(ctx, deps);
  const s = await store.getBotSettings();
  const meta = SPA_BOT_ROLE_META[ask.role];
  const lines = [`Bạn là bot "${meta.label}" (${spaBotName(ask.role)}) trong department ${SPA_BOT_SECTION} của ${s.clinicName}.`, '', `VIỆC CẦN LÀM: ${ask.note || defaultTask(ask.role)}`];
  if (ask.customerId) {
    const c = await store.botCustomer(ask.customerId);
    if (c && !c.deleted) lines.push(`Khách liên quan: ${c.full_name} (mã ${c.code}). Đọc lại số liệu của khách bằng tool, không tin lời kể.`);
  }
  lines.push(
    '',
    'CÁCH LÀM:',
    `1. Gọi tool MCP spa_bot_huong_dan với role "${ask.role}" TRƯỚC TIÊN.`,
    `2. Làm theo skill đã cài: ${skillsOf(ask.role).join(', ')}.`,
    `3. Số liệu chỉ lấy từ: ${ROLE_TOOLS[ask.role].join(', ')}. Không bịa số.`,
    '4. Chỉ đọc. Tin cho khách là NHÁP trong câu trả lời, không tự gửi. Không tạo đơn, không đặt lịch, không trừ buổi.',
    '5. Trả lời cuối bằng tiếng Việt: kết luận trước, rồi bản nháp, rồi nguồn số liệu và phần còn thiếu.',
  );
  return lines.join('\n');
}

export async function askSpaBot(ctx: ServerContext, ask: SpaBotAsk, deps: SpaBotDeps = {}): Promise<AgentTask> {
  const row = botRow(ctx, ask.role);
  const label = SPA_BOT_ROLE_META[ask.role].label;
  if (!row?.key_cipher) throw new SpaBotError(`Bot "${spaBotName(ask.role)}" (${label}) chưa liên kết với AIOS. Bấm "Tạo đội bot" trước.`, 409);
  if (row.paused) throw new SpaBotError(`Bot "${row.name}" đang tạm dừng.`, 409);
  if (ask.customerId && !(await botStore(ctx, deps).botCustomer(ask.customerId))) throw new SpaBotError('Không thấy khách này.', 404);
  const note = ask.note || defaultTask(ask.role);
  return dispatchAgentTask(
    ctx,
    { kind: 'spa-bot', subjectId: ask.customerId ? `spa:${ask.role}:${ask.customerId}` : `spa:${ask.role}`, botId: row.id, note: note.slice(0, 500), message: await buildSpaAskMessage(ctx, ask, deps) },
    deps,
  );
}

// ---------------------------------------------------------------- lịch chạy (GenBot routines)

/** Bật lịch chạy gợi ý của vai: tạo routine bên GenBot với bot của vai. Đã có thì trả lại id cũ. */
export async function enableRoutine(ctx: ServerContext, role: SpaBotRole, deps: SpaBotDeps = {}): Promise<string> {
  const meta = SPA_BOT_ROLE_META[role];
  if (!meta.schedule) throw new SpaBotError(`Vai "${meta.label}" không có lịch chạy, chỉ chạy khi được giao việc.`);
  const cur = (await botStore(ctx, deps).getBotSettings()).routines[role];
  if (cur) return cur;
  const ui = await resolveUi(deps);
  const gb = (await fetchBots(deps, ui)).find((b) => b.name.toLowerCase() === spaBotName(role));
  if (!gb) throw new SpaBotError(`Chưa có bot "${spaBotName(role)}" bên GenBot. Bấm "Tạo đội bot" trước.`, 409);
  const r = await call(deps, `${ui}/api/routines`, {
    method: 'POST',
    body: JSON.stringify({
      name: `Lenxy Spa · ${meta.label}`,
      botId: gb.id,
      prompt: await buildSpaAskMessage(ctx, { role, note: '' }, deps),
      schedule: { type: 'daily', time: meta.schedule.time, weekdays: meta.schedule.weekdays },
      durationMinutes: 30,
      enabled: true,
    }),
  });
  const id = isObj(r.data) ? str(r.data.id) ?? (isObj(r.data.routine) ? str(r.data.routine.id) : null) : null;
  if (!ok(r.status) || !id) throw new SpaBotError(errText(r.data) ?? `GenBot không tạo được lịch chạy (lỗi ${r.status}).`, 502);
  await botStore(ctx, deps).saveBotSettings({ routines: { [role]: id } });
  return id;
}

/** Tắt lịch chạy: xoá routine bên GenBot (đã mất bên đó thì vẫn xoá khỏi cài đặt). */
export async function disableRoutine(ctx: ServerContext, role: SpaBotRole, deps: SpaBotDeps = {}): Promise<void> {
  const id = (await botStore(ctx, deps).getBotSettings()).routines[role];
  if (!id) return;
  const ui = await resolveUi(deps);
  const r = await call(deps, `${ui}/api/routines/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!ok(r.status) && r.status !== 404) throw new SpaBotError(errText(r.data) ?? `GenBot không xoá được lịch chạy (lỗi ${r.status}).`, 502);
  await botStore(ctx, deps).saveBotSettings({ routines: { [role]: '' } });
}
