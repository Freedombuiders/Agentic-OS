// [BW] AI Chat bên phải: người dùng (chủ máy, người đăng nhập GenBot hoặc bằng mã) chat với một bot trong đội.
// Server gửi lời qua Bot API (khoá đã lưu ở bảng bots) và đọc lại luồng qua giao diện GenBot trên máy này (loopback),
// nên trình duyệt ở máy khác không cần đăng nhập GenBot. Mỗi người chỉ thấy luồng của mình.
import crypto from 'node:crypto';
import type { AssistantBot, AssistantMessage, AssistantPage, AssistantSend, AssistantThread, AssistantThreadView } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { sendToBot } from '../genbot/client.js';
import { parseLooseJson } from '../genbot/bots.js';
import { detectGenbotUi } from '../genbot/ui.js';
import { getDefaultBaseUrl, localDay, type BotRow } from '../bots/service.js';

export class AssistantError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 409 | 429 | 502 | 503 = 400) {
    super(message);
  }
}

export interface AssistantDeps {
  fetch?: typeof fetch;
  cipher?: Cipher;
  now?: () => Date;
  /** Địa chỉ giao diện GenBot trên máy này; undefined = tự dò. */
  ui?: string | null;
}

/** Người đang chat: khoá dữ liệu riêng + thông tin đưa cho bot. */
export interface AssistantUser {
  ref: string;
  name: string | null;
  role: 'admin' | 'member';
  owner: boolean;
}

export const ASSISTANT_BOT_SETTING = 'assistant.bot_id';
/** Đánh dấu phần bối cảnh AIOS nối sau lời người dùng; màn chat cắt từ đây khi hiện lại. */
export const CONTEXT_MARK = '\n\n[Bối cảnh từ Bluewind, người dùng không thấy phần này]';

interface ThreadRow {
  id: string; owner_ref: string; bot_id: string; genbot_thread: string; title: string; created_at: string; updated_at: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

async function resolveUi(deps: AssistantDeps): Promise<string | null> {
  const ui = deps.ui !== undefined ? deps.ui : await detectGenbotUi();
  return ui ? ui.replace(/\/+$/, '') : null;
}

async function getJson(deps: AssistantDeps, url: string): Promise<{ status: number; data: unknown }> {
  try {
    const res = await (deps.fetch ?? fetch)(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    let data: unknown = null;
    try {
      data = parseLooseJson(await res.text());
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch {
    throw new AssistantError('Chưa thấy GenBot đang chạy trên máy trung tâm. Mở app GenBot rồi thử lại.', 503);
  }
}

// Chức danh bot đổi rất ít: nhớ 60 giây.
let titleCache: { at: number; map: Map<string, string> } | null = null;
async function genbotTitles(deps: AssistantDeps): Promise<Map<string, string>> {
  if (titleCache && Date.now() - titleCache.at < 60_000 && !deps.fetch) return titleCache.map;
  const map = new Map<string, string>();
  try {
    const ui = await resolveUi(deps);
    if (ui) {
      const { status, data } = await getJson(deps, `${ui}/api/bots`);
      const arr = status === 200 && isObj(data) && Array.isArray(data.bots) ? data.bots : [];
      for (const b of arr) if (isObj(b) && str(b.id) && str(b.title)) map.set(str(b.id)!, str(b.title)!);
    }
  } catch {
    /* thiếu chức danh vẫn chat được */
  }
  if (!deps.fetch) titleCache = { at: Date.now(), map };
  return map;
}

function usableBots(ctx: ServerContext): BotRow[] {
  return ctx.db.prepare('SELECT * FROM bots WHERE key_cipher IS NOT NULL AND paused = 0 ORDER BY name').all() as BotRow[];
}

/** Bot chat được, bot mặc định đứng đầu. */
export async function listAssistantBots(ctx: ServerContext, deps: AssistantDeps = {}): Promise<{ bots: AssistantBot[]; defaultBotId: string | null }> {
  const titles = await genbotTitles(deps);
  const bots = usableBots(ctx).map((r) => ({ id: r.id, name: r.name, title: titles.get(r.bot_id) ?? null }));
  const def = pickDefault(ctx, bots);
  return { bots: def ? [def, ...bots.filter((b) => b.id !== def.id)] : bots, defaultBotId: def?.id ?? null };
}

/** Chủ đã chọn thì dùng; không thì bot Tổng Giám đốc / CEO; không thì bot đầu tiên. */
function pickDefault(ctx: ServerContext, bots: AssistantBot[]): AssistantBot | null {
  const chosen = (ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(ASSISTANT_BOT_SETTING) as { value: string } | undefined)?.value;
  return (
    (chosen && bots.find((b) => b.id === chosen)) ||
    bots.find((b) => /tổng giám đốc|\bceo\b/i.test(`${b.title ?? ''} ${b.name}`)) ||
    bots[0] ||
    null
  );
}

export function setDefaultAssistantBot(ctx: ServerContext, botId: string): void {
  const row = ctx.db.prepare('SELECT id FROM bots WHERE id = ? AND key_cipher IS NOT NULL').get(botId);
  if (!row) throw new AssistantError('Bot này chưa liên kết khoá Bot API.', 404);
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(ASSISTANT_BOT_SETTING, botId);
}

function toThread(r: ThreadRow, botName: string): AssistantThread {
  return { id: r.id, botId: r.bot_id, botName, title: r.title, updatedAt: r.updated_at };
}

function botName(ctx: ServerContext, id: string): string {
  return (ctx.db.prepare('SELECT name FROM bots WHERE id = ?').get(id) as { name: string } | undefined)?.name ?? 'Bot';
}

export function listAssistantThreads(ctx: ServerContext, user: AssistantUser, limit = 20): AssistantThread[] {
  const rows = ctx.db.prepare('SELECT * FROM assistant_threads WHERE owner_ref = ? ORDER BY updated_at DESC LIMIT ?').all(user.ref, limit) as ThreadRow[];
  return rows.map((r) => toThread(r, botName(ctx, r.bot_id)));
}

function ownThread(ctx: ServerContext, user: AssistantUser, id: string): ThreadRow {
  const row = ctx.db.prepare('SELECT * FROM assistant_threads WHERE id = ? AND owner_ref = ?').get(id, user.ref) as ThreadRow | undefined;
  if (!row) throw new AssistantError('Không thấy cuộc chat này.', 404);
  return row;
}

const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Bối cảnh gửi kèm tin đầu tiên của cuộc chat: ai đang hỏi, quyền, cách đưa người dùng tới trang. */
export function firstContext(user: AssistantUser, pages: AssistantPage[], page?: { path: string; title: string }): string {
  const who = user.owner ? 'chủ hệ thống (quản trị)' : `${clean(user.name ?? 'người dùng', 60)} (${user.role === 'admin' ? 'Quản trị' : 'Thành viên'})`;
  const lines = [
    CONTEXT_MARK,
    `Người đang chat với em: ${who}, qua khung AI Chat bên phải của Bluewind (giống AI chat của Whop).`,
    'Việc của em: trả lời ngắn gọn bằng tiếng Việt; tự làm việc được bằng công cụ AIOS; việc của phòng ban khác thì giao cho bot phụ trách và nói rõ đã giao cho ai; việc cần người duyệt thì nói người dùng xem ở mục Chờ duyệt (/approvals).',
  ];
  if (!user.owner && user.role !== 'admin') {
    lines.push('Người này là Thành viên: KHÔNG làm việc chỉ quản trị (khoá API, kết nối, tiền/kế toán, cài đặt hệ thống, liên kết bot). Gặp yêu cầu như vậy thì từ chối lịch sự và bảo nhờ quản trị.');
  }
  if (pages.length) {
    lines.push(
      'BẮT BUỘC khi nhắc tới một trang/mục của Bluewind: chèn link markdown tới đường dẫn trong danh sách dưới, ví dụ [Mở Khách hàng](/crm), để người dùng bấm là tới. Khi người dùng bảo mở/đưa tới/cho xem một trang, thêm một dòng riêng đúng dạng [[mo:/duong-dan]], ví dụ [[mo:/approvals]]; Bluewind tự chuyển trang khi thấy dòng này. Không bịa đường dẫn ngoài danh sách.',
      `Các trang: ${pages.map((p) => `${clean(p.label, 80)} = ${p.path}`).join('; ')}`,
    );
  }
  if (page) lines.push(`Người dùng đang mở trang: ${clean(page.title, 120)} (${clean(page.path, 300)}).`);
  return lines.join('\n');
}

const OPEN_RULE = 'Muốn chuyển người dùng tới trang nào thì viết một dòng riêng [[mo:/duong-dan]] (đường dẫn trong danh sách trang đã gửi ở đầu cuộc chat).';

const pageLine = (page?: { path: string; title: string }) =>
  `${CONTEXT_MARK}\n${page ? `Người dùng đang mở trang: ${clean(page.title, 120)} (${clean(page.path, 300)}). ` : ''}${OPEN_RULE}`;

function record(ctx: ServerContext, id: string, now: Date, ok: boolean, error: string | null, chars: number) {
  const p2 = (n: number) => String(n).padStart(2, '0');
  const stamp = `${localDay(now)} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
  try {
    ctx.db.prepare('INSERT INTO bot_runs (bot_id, at, day, ok, error, chars) VALUES (?,?,?,?,?,?)').run(id, stamp, localDay(now), ok ? 1 : 0, error, chars);
  } catch {
    /* sổ chạy không được làm hỏng chat */
  }
}

/** Gửi một tin: mở cuộc chat mới (kèm bối cảnh) hoặc nhắn tiếp. Trả về cuộc chat. */
export async function sendAssistantMessage(ctx: ServerContext, user: AssistantUser, input: AssistantSend, deps: AssistantDeps = {}): Promise<AssistantThread> {
  const now = (deps.now ?? (() => new Date()))();
  const existing = input.threadId ? ownThread(ctx, user, input.threadId) : null;
  let botRow: BotRow | undefined;
  if (existing) {
    botRow = ctx.db.prepare('SELECT * FROM bots WHERE id = ?').get(existing.bot_id) as BotRow | undefined;
  } else {
    const all = usableBots(ctx);
    if (input.botId) botRow = all.find((b) => b.id === input.botId);
    else {
      const { defaultBotId } = await listAssistantBots(ctx, deps);
      botRow = all.find((b) => b.id === defaultBotId);
    }
  }
  if (!botRow) throw new AssistantError('Chưa có bot nào nhận chat được (cần bot đã liên kết khoá Bot API, không tạm dừng).', 404);
  if (botRow.paused) throw new AssistantError(`Bot "${botRow.name}" đang tạm dừng.`, 409);
  if (!botRow.key_cipher) throw new AssistantError(`Bot "${botRow.name}" chưa có khoá Bot API.`, 409);
  let key: string;
  try {
    key = (deps.cipher ?? createCipher()).decrypt(botRow.key_cipher);
  } catch {
    throw new AssistantError('Không đọc được khoá Bot API đã lưu (sai AIOS_ENCRYPTION_KEY?).', 409);
  }

  const message = existing ? `${input.message}${pageLine(input.page)}` : `${input.message}${firstContext(user, input.pages ?? [], input.page)}`;
  const res = await sendToBot({
    baseUrl: botRow.base_url || getDefaultBaseUrl(ctx),
    botId: botRow.bot_id,
    key,
    message,
    wait: 0,
    ...(existing ? { thread: existing.genbot_thread } : {}),
    fetch: deps.fetch,
    now: () => now.getTime(),
  });
  record(ctx, botRow.id, now, res.ok, res.ok ? null : res.error.slice(0, 300), message.length);
  if (!res.ok) throw new AssistantError(res.error, res.status === 429 ? 429 : 502);
  const thread = res.thread;
  const at = now.toISOString();
  if (existing) {
    ctx.db.prepare('UPDATE assistant_threads SET updated_at = ? WHERE id = ?').run(at, existing.id);
    return toThread({ ...existing, updated_at: at }, botRow.name);
  }
  if (!thread) throw new AssistantError('GenBot không trả về luồng chat.', 502);
  const id = `ac_${crypto.randomBytes(6).toString('hex')}`;
  const row: ThreadRow = { id, owner_ref: user.ref, bot_id: botRow.id, genbot_thread: thread, title: clean(input.message, 80), created_at: at, updated_at: at };
  ctx.db
    .prepare('INSERT INTO assistant_threads (id, owner_ref, bot_id, genbot_thread, title, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
    .run(row.id, row.owner_ref, row.bot_id, row.genbot_thread, row.title, row.created_at, row.updated_at);
  return toThread(row, botRow.name);
}

/** Lời người dùng trong GenBot có kèm bối cảnh AIOS: cắt đi khi hiện lại. */
export function stripContext(text: string): string {
  const i = text.indexOf(CONTEXT_MARK);
  return (i >= 0 ? text.slice(0, i) : text).trim();
}

/** Đọc các tin của luồng (qua giao diện GenBot trên máy này) thành tin hiện được. */
export function parseMessages(data: unknown): { messages: AssistantMessage[]; working: boolean } {
  const raw = isObj(data) && Array.isArray(data.messages) ? data.messages : [];
  const messages: AssistantMessage[] = [];
  let lastUserAt = -1;
  let lastBotDoneAt = -1;
  let lastBotAt = -1;
  for (const m of raw) {
    if (!isObj(m) || m.kind !== 'text' || (m.role !== 'user' && m.role !== 'bot')) continue;
    const at = typeof m.at === 'number' ? m.at : 0;
    const text = typeof m.text === 'string' ? (m.role === 'user' ? stripContext(m.text) : m.text.trim()) : '';
    if (m.role === 'user') lastUserAt = Math.max(lastUserAt, at);
    else {
      lastBotAt = Math.max(lastBotAt, at);
      if (m.turnTerminal !== false) lastBotDoneAt = Math.max(lastBotDoneAt, at);
    }
    if (text) messages.push({ id: str(m.id) ?? `${m.role}-${at}`, role: m.role, text: text.slice(0, 20_000), at });
  }
  messages.sort((a, b) => a.at - b.at);
  // Còn làm: tin cuối là của người dùng, hoặc bot đã nói nhưng lượt chưa xong.
  const working = lastUserAt > lastBotDoneAt || lastBotAt > lastBotDoneAt;
  return { messages, working };
}

export async function readAssistantThread(ctx: ServerContext, user: AssistantUser, id: string, deps: AssistantDeps = {}): Promise<AssistantThreadView> {
  const row = ownThread(ctx, user, id);
  const ui = await resolveUi(deps);
  if (!ui) throw new AssistantError('Chưa thấy GenBot đang chạy trên máy trung tâm. Mở app GenBot rồi thử lại.', 503);
  const { status, data } = await getJson(deps, `${ui}/api/threads/${encodeURIComponent(row.genbot_thread)}/messages?limit=60`);
  if (status === 404) throw new AssistantError('Luồng chat này không còn trong GenBot. Mở cuộc chat mới.', 404);
  if (status !== 200) throw new AssistantError(`GenBot trả lỗi ${status} khi đọc cuộc chat.`, 502);
  return { thread: toThread(row, botName(ctx, row.bot_id)), ...parseMessages(data) };
}

export function deleteAssistantThread(ctx: ServerContext, user: AssistantUser, id: string): void {
  ownThread(ctx, user, id);
  ctx.db.prepare('DELETE FROM assistant_threads WHERE id = ? AND owner_ref = ?').run(id, user.ref);
}
