// Gọi bot GenBot theo vai trò. Agent "bots" sở hữu file này; các tính năng khác (care, dream) chỉ gọi runBotForRole.
import crypto from 'node:crypto';
import type { Bot, BotRole } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { MAX_MESSAGE_CHARS, sendToBot } from '../genbot/client.js';
import { brainBlockForBot } from '../brain/context.js';

export type BotRunResult =
  | { ok: true; text: string; botName: string; /** bots.id đã chạy */ botDbId?: string; /** luồng GenBot của lượt này */ thread?: string; /** số ký tự đã gửi */ chars?: number; /** luồng cũ không dùng được, đã mở luồng mới */ threadReset?: boolean }
  | { ok: false; error: string; code: 'NO_BOT' | 'NO_KEY' | 'NOT_FOUND' | 'PAUSED' | 'RATE_LIMIT' | 'DAILY_CAP' | 'GENBOT_ERROR' };

export const DEFAULT_BASE_URL = 'http://127.0.0.1:8800';

export interface BotRow {
  id: string;
  name: string;
  role: BotRole;
  bot_id: string;
  base_url: string;
  key_cipher: string | null;
  key_last4: string | null;
  max_runs_day: number;
  paused: number;
}

export interface Deps {
  fetch?: typeof fetch;
  cipher?: Cipher;
  now?: () => Date;
}

const p2 = (n: number) => String(n).padStart(2, '0');
export const localDay = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const localStamp = (d: Date) => `${localDay(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;

export function getDefaultBaseUrl(ctx: ServerContext): string {
  const row = ctx.db.prepare("SELECT value FROM settings WHERE key = 'genbot.baseUrl'").get() as { value: string } | undefined;
  return row?.value || process.env.GENBOT_BASE_URL || DEFAULT_BASE_URL;
}

export function runsToday(ctx: ServerContext, id: string, now: Date): number {
  const r = ctx.db.prepare('SELECT COUNT(*) AS n FROM bot_runs WHERE bot_id = ? AND day = ?').get(id, localDay(now)) as { n: number };
  return r.n;
}

export function toBot(ctx: ServerContext, r: BotRow, now = new Date()): Bot {
  return {
    id: r.id,
    name: r.name,
    role: r.role,
    botId: r.bot_id,
    baseUrl: r.base_url,
    hasKey: !!r.key_cipher,
    keyLast4: r.key_cipher ? r.key_last4 : null,
    maxRunsDay: r.max_runs_day,
    paused: !!r.paused,
    runsToday: runsToday(ctx, r.id, now),
  };
}

function record(ctx: ServerContext, id: string, now: Date, ok: boolean, error: string | null, chars: number) {
  try {
    ctx.db.prepare('INSERT INTO bot_runs (bot_id, at, day, ok, error, chars) VALUES (?,?,?,?,?,?)').run(id, localStamp(now), localDay(now), ok ? 1 : 0, error, chars);
  } catch {
    /* không để lỗi ghi sổ làm hỏng lượt chạy */
  }
}

/** Gửi một tin tới bot đã chọn. Dùng cho cả runBotForRole và nút Kiểm tra. */
export async function callBot(
  ctx: ServerContext,
  row: BotRow,
  message: string,
  deps: Deps = {},
  opts: { count?: boolean; thread?: string } = {},
): Promise<{ ok: true; text: string; thread?: string } | { ok: false; error: string; status?: number }> {
  const now = (deps.now ?? (() => new Date()))();
  let key: string;
  try {
    if (!row.key_cipher) return { ok: false, error: 'Bot chưa có khoá Bot API.' };
    key = (deps.cipher ?? createCipher()).decrypt(row.key_cipher);
  } catch {
    return { ok: false, error: 'Không đọc được khoá đã lưu (sai AIOS_ENCRYPTION_KEY?). Chọn lại bot ở Chăm sóc Zalo để liên kết lại.' };
  }
  let res: Awaited<ReturnType<typeof sendToBot>>;
  try {
    res = await sendToBot({ baseUrl: row.base_url || getDefaultBaseUrl(ctx), botId: row.bot_id, key, message, thread: opts.thread, fetch: deps.fetch, now: () => now.getTime() });
  } catch {
    res = { ok: false, error: 'Lỗi không rõ khi gọi GenBot.' };
  }
  if (!res.ok) {
    if (opts.count !== false) record(ctx, row.id, now, false, res.error.slice(0, 300), 0);
    return { ok: false, error: res.error, status: res.status };
  }
  if ('pending' in res) {
    const text = res.status === 'needs_approval' ? 'Bot đang chờ chủ duyệt trong GenBot.' : 'Bot vẫn đang làm, chưa có câu trả lời.';
    if (opts.count !== false) record(ctx, row.id, now, false, text, 0);
    return { ok: false, error: text };
  }
  if (opts.count !== false) record(ctx, row.id, now, true, null, res.reply.length);
  return { ok: true, text: res.reply, thread: res.thread };
}


/** Phần dành cho khối Kho kiến thức: trần tin nhắn GenBot trừ tin hiện tại và một lề an toàn. */
const BRAIN_MARGIN = 500;

/** Đầu vào một lượt bot. thread: tiếp tục luồng GenBot cũ; brainMax: trần ký tự khối Kho kiến thức (luồng tiếp tục nên nhỏ). */
export interface BotInput { system: string; prompt: string; thread?: string; brainMax?: number }

/** Ghép system + prompt thành một tin; gắn khối Kho kiến thức (theo quyền đọc của bot) vào phần system nếu còn chỗ. Không ném lỗi. */
function buildMessage(ctx: ServerContext, row: BotRow, input: BotInput): string {
  const join = (system: string) => (system.trim() ? `${system.trim()}\n\n---\n\n${input.prompt}` : input.prompt);
  const plain = join(input.system);
  const room = MAX_MESSAGE_CHARS - plain.length - BRAIN_MARGIN;
  const block = brainBlockForBot(ctx, row.id, input.prompt, input.brainMax !== undefined ? Math.min(room, input.brainMax) : room);
  return block ? join(`${input.system.trim()}\n\n${block}`) : plain;
}

/** Chạy một lượt trên bot đã chọn. Luồng cũ mất (404) hoặc đang bận (409) thì mở luồng mới (tin đã có đủ lời dặn khi gọi lại). */
async function runOn(ctx: ServerContext, row: BotRow, input: BotInput, deps: Deps, fresh?: () => BotInput): Promise<BotRunResult> {
  let message = buildMessage(ctx, row, input);
  let r = await callBot(ctx, row, message, deps, { thread: input.thread });
  let threadReset = false;
  if (!r.ok && input.thread && (r.status === 404 || r.status === 409)) {
    threadReset = true;
    message = buildMessage(ctx, row, { ...(fresh ? fresh() : input), thread: undefined });
    r = await callBot(ctx, row, message, deps);
  }
  if (r.ok) return { ok: true, text: r.text, botName: row.name, botDbId: row.id, thread: r.thread, chars: message.length, ...(threadReset ? { threadReset } : {}) };
  return { ok: false, code: r.status === 429 ? 'RATE_LIMIT' : 'GENBOT_ERROR', error: r.error };
}

/** Gửi một lượt tới bot đầu tiên (chưa tạm dừng, có khoá) của vai trò `role`. Không bao giờ ném lỗi. */
export async function runBotForRole(
  ctx: ServerContext,
  role: BotRole,
  input: BotInput,
  deps: Deps = {},
  fresh?: () => BotInput,
): Promise<BotRunResult> {
  try {
    const now = (deps.now ?? (() => new Date()))();
    const rows = ctx.db.prepare('SELECT * FROM bots WHERE role = ? AND paused = 0 ORDER BY created_at, rowid').all(role) as BotRow[];
    if (!rows.length) return { ok: false, code: 'NO_BOT', error: 'Chưa có bot GenBot nào cho vai trò này (hoặc đang tạm dừng). Chọn bot ở Chăm sóc Zalo.' };
    const usable = rows.filter((r) => r.key_cipher);
    if (!usable.length) return { ok: false, code: 'NO_KEY', error: 'Bot chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.' };
    const row = usable[0]!;
    if (runsToday(ctx, row.id, now) >= row.max_runs_day) {
      return { ok: false, code: 'DAILY_CAP', error: `Bot "${row.name}" đã chạy đủ ${row.max_runs_day} lượt hôm nay. Chờ ngày mai.` };
    }
    return await runOn(ctx, row, input, deps, fresh);
  } catch {
    return { ok: false, code: 'GENBOT_ERROR', error: 'Lỗi không rõ khi chạy bot.' };
  }
}

/** Gửi một lượt tới đúng bot `botDbId` (bots.id). Không tự đổi sang bot khác khi bot tạm dừng, thiếu khoá hoặc không còn. */
export async function runBotById(
  ctx: ServerContext,
  botDbId: string,
  input: BotInput,
  deps: Deps = {},
  fresh?: () => BotInput,
): Promise<BotRunResult> {
  try {
    const now = (deps.now ?? (() => new Date()))();
    const row = ctx.db.prepare('SELECT * FROM bots WHERE id = ?').get(botDbId) as BotRow | undefined;
    if (!row) return { ok: false, code: 'NOT_FOUND', error: 'Bot đã ghép không còn tồn tại.' };
    if (row.paused) return { ok: false, code: 'PAUSED', error: `Bot "${row.name}" đang tạm dừng. Bật lại bot hoặc ghép bot khác.` };
    if (!row.key_cipher) return { ok: false, code: 'NO_KEY', error: `Bot "${row.name}" chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.` };
    if (runsToday(ctx, row.id, now) >= row.max_runs_day) {
      return { ok: false, code: 'DAILY_CAP', error: `Bot "${row.name}" đã chạy đủ ${row.max_runs_day} lượt hôm nay. Chờ ngày mai.` };
    }
    return await runOn(ctx, row, input, deps, fresh);
  } catch {
    return { ok: false, code: 'GENBOT_ERROR', error: 'Lỗi không rõ khi chạy bot.' };
  }
}

export function newBotId(): string {
  return crypto.randomUUID();
}
