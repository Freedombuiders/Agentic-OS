// Giao việc cho bot GenBot qua Bot API và theo dõi đến khi bot ghi nội dung vào Kho nội dung.
// Khác callBot: giữ luồng GenBot cả khi bot còn đang làm, để màn hình mở thẳng ô chat với bot.
import crypto from 'node:crypto';
import type { AgentTask, AgentTaskKind, AgentTaskStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { sendToBot } from '../genbot/client.js';
import { getDefaultBaseUrl, localDay, runsToday, type BotRow } from '../bots/service.js';

export class AgentTaskError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message);
  }
}

export interface AgentTaskDeps {
  fetch?: typeof fetch;
  cipher?: Cipher;
  now?: () => Date;
}

export interface DispatchInput {
  kind: AgentTaskKind;
  subjectId: string;
  botId: string;
  note: string;
  message: string;
}

interface TaskRow {
  id: string; kind: string; subject_id: string; bot_id: string; genbot_bot_id: string; bot_name: string; thread: string | null;
  status: string; note: string; error: string | null; content_id: string | null; message: string; created_at: string; updated_at: string;
}

const p2 = (n: number) => String(n).padStart(2, '0');
const localStamp = (d: Date) => `${localDay(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;

function toTask(r: TaskRow): AgentTask {
  return {
    id: r.id, kind: r.kind as AgentTaskKind, subjectId: r.subject_id, botId: r.bot_id, genbotBotId: r.genbot_bot_id, botName: r.bot_name,
    thread: r.thread, status: r.status as AgentTaskStatus, note: r.note, error: r.error, contentId: r.content_id,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

function record(ctx: ServerContext, id: string, now: Date, ok: boolean, error: string | null, chars: number) {
  try {
    ctx.db.prepare('INSERT INTO bot_runs (bot_id, at, day, ok, error, chars) VALUES (?,?,?,?,?,?)').run(id, localStamp(now), localDay(now), ok ? 1 : 0, error, chars);
  } catch {
    /* không để lỗi ghi sổ làm hỏng việc giao */
  }
}

/** Gửi lời giao việc tới bot (luồng GenBot mới) và lưu lại. Lỗi gửi vẫn được lưu với status 'error'. Chỉ ném lỗi khi bot không dùng được. */
export async function dispatchAgentTask(ctx: ServerContext, input: DispatchInput, deps: AgentTaskDeps = {}): Promise<AgentTask> {
  const now = (deps.now ?? (() => new Date()))();
  const row = ctx.db.prepare('SELECT * FROM bots WHERE id = ?').get(input.botId) as BotRow | undefined;
  if (!row) throw new AgentTaskError('Bot đã chọn không còn tồn tại. Chọn lại bot.', 404);
  if (row.paused) throw new AgentTaskError(`Bot "${row.name}" đang tạm dừng. Bật lại bot hoặc chọn bot khác.`, 409);
  if (!row.key_cipher) throw new AgentTaskError(`Bot "${row.name}" chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.`, 409);
  if (runsToday(ctx, row.id, now) >= row.max_runs_day) {
    throw new AgentTaskError(`Bot "${row.name}" đã chạy đủ ${row.max_runs_day} lượt hôm nay. Chờ ngày mai.`, 409);
  }

  let status: AgentTaskStatus = 'error';
  let thread: string | null = null;
  let error: string | null = null;
  let key: string | null = null;
  try {
    key = (deps.cipher ?? createCipher()).decrypt(row.key_cipher);
  } catch {
    error = 'Không đọc được khoá đã lưu (sai AIOS_ENCRYPTION_KEY?). Chọn lại bot ở Chăm sóc Zalo để liên kết lại.';
  }
  if (key) {
    let res: Awaited<ReturnType<typeof sendToBot>>;
    try {
      res = await sendToBot({ baseUrl: row.base_url || getDefaultBaseUrl(ctx), botId: row.bot_id, key, message: input.message, fetch: deps.fetch, now: () => now.getTime() });
    } catch {
      res = { ok: false, error: 'Lỗi không rõ khi gọi GenBot.' };
    }
    if (!res.ok) {
      error = res.error;
    } else if ('pending' in res) {
      status = res.status === 'needs_approval' ? 'needs_approval' : 'sent';
      thread = res.thread;
    } else {
      status = 'sent';
      thread = res.thread ?? null;
    }
  }
  record(ctx, row.id, now, status !== 'error', error ? error.slice(0, 300) : null, input.message.length);

  const at = now.toISOString();
  const id = `at_${crypto.randomBytes(6).toString('hex')}`;
  ctx.db
    .prepare('INSERT INTO agent_tasks (id, kind, subject_id, bot_id, genbot_bot_id, bot_name, thread, status, note, error, content_id, message, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,NULL,?,?,?)')
    .run(id, input.kind, input.subjectId, row.id, row.bot_id, row.name, thread, status, input.note, error, input.message, at, at);
  return toTask(ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(id) as TaskRow);
}

/** Đánh dấu xong các việc dream-clone đã có nội dung trong Kho nội dung (source.kind 'dream-video', source.ref = id video, tạo sau lúc giao). */
export function refreshAgentTasksDone(ctx: ServerContext, kind: AgentTaskKind): void {
  if (kind !== 'dream-clone') return;
  try {
    const open = ctx.db.prepare("SELECT id, subject_id, created_at FROM agent_tasks WHERE kind = ? AND status != 'done'").all(kind) as { id: string; subject_id: string; created_at: string }[];
    const find = ctx.db.prepare(
      "SELECT id FROM mkt_content WHERE json_extract(source_json,'$.kind') = 'dream-video' AND json_extract(source_json,'$.ref') = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 1",
    );
    const upd = ctx.db.prepare("UPDATE agent_tasks SET status = 'done', content_id = ?, error = NULL, updated_at = ? WHERE id = ?");
    for (const t of open) {
      const c = find.get(t.subject_id, t.created_at) as { id: string } | undefined;
      if (c) upd.run(c.id, new Date().toISOString(), t.id);
    }
  } catch (e) {
    ctx.log(`agent-tasks: ${(e as Error).message}`);
  }
}

/** Việc mới nhất của từng đối tượng (sau khi cập nhật trạng thái xong). */
export function listLatestAgentTasks(ctx: ServerContext, kind: AgentTaskKind): AgentTask[] {
  refreshAgentTasksDone(ctx, kind);
  const rows = ctx.db
    .prepare(
      `SELECT t.* FROM agent_tasks t WHERE t.kind = ? AND t.rowid = (
         SELECT t2.rowid FROM agent_tasks t2 WHERE t2.kind = t.kind AND t2.subject_id = t.subject_id ORDER BY t2.created_at DESC, t2.rowid DESC LIMIT 1
       ) ORDER BY t.created_at DESC`,
    )
    .all(kind) as TaskRow[];
  return rows.map(toTask);
}

/** Nhắn tiếp trong luồng GenBot của một việc đã giao (sửa lại, trả lời câu hỏi của bot…). Cùng kiểm khoá/giới hạn như dispatchAgentTask. */
export async function followUpAgentTask(ctx: ServerContext, taskId: string, message: string, deps: AgentTaskDeps = {}): Promise<AgentTask> {
  const now = (deps.now ?? (() => new Date()))();
  const task = ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(taskId) as TaskRow | undefined;
  if (!task) throw new AgentTaskError('Không thấy việc đã giao cho bot.', 404);
  if (!task.thread) throw new AgentTaskError('Việc này chưa có luồng chat với bot để nhắn tiếp. Giao lại cho bot.', 409);
  const row = ctx.db.prepare('SELECT * FROM bots WHERE id = ?').get(task.bot_id) as BotRow | undefined;
  if (!row) throw new AgentTaskError('Bot đã chọn không còn tồn tại. Chọn lại bot.', 404);
  if (row.paused) throw new AgentTaskError(`Bot "${row.name}" đang tạm dừng. Bật lại bot hoặc chọn bot khác.`, 409);
  if (!row.key_cipher) throw new AgentTaskError(`Bot "${row.name}" chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.`, 409);
  if (runsToday(ctx, row.id, now) >= row.max_runs_day) {
    throw new AgentTaskError(`Bot "${row.name}" đã chạy đủ ${row.max_runs_day} lượt hôm nay. Chờ ngày mai.`, 409);
  }
  let key: string;
  try {
    key = (deps.cipher ?? createCipher()).decrypt(row.key_cipher);
  } catch {
    throw new AgentTaskError('Không đọc được khoá đã lưu (sai AIOS_ENCRYPTION_KEY?). Chọn lại bot ở Chăm sóc Zalo để liên kết lại.', 409);
  }
  let res: Awaited<ReturnType<typeof sendToBot>>;
  try {
    res = await sendToBot({ baseUrl: row.base_url || getDefaultBaseUrl(ctx), botId: row.bot_id, key, message, thread: task.thread, fetch: deps.fetch, now: () => now.getTime() });
  } catch {
    res = { ok: false, error: 'Lỗi không rõ khi gọi GenBot.' };
  }
  record(ctx, row.id, now, res.ok, res.ok ? null : res.error.slice(0, 300), message.length);
  if (!res.ok) throw new AgentTaskError(res.error, 409);
  const status: AgentTaskStatus = 'pending' in res && res.status === 'needs_approval' ? 'needs_approval' : 'sent';
  ctx.db.prepare('UPDATE agent_tasks SET status = ?, error = NULL, updated_at = ? WHERE id = ?').run(status, now.toISOString(), taskId);
  return toTask(ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(taskId) as TaskRow);
}

export interface AgentTaskDetail extends AgentTask {
  /** Lời giao việc đầy đủ đã gửi cho bot. */
  message: string;
}

/** Mọi việc, mới nhất trước, lọc theo trạng thái / loại / bot. */
export function listAgentTasks(
  ctx: ServerContext,
  f: { status?: AgentTaskStatus; kind?: AgentTaskKind; botId?: string; limit?: number } = {},
): AgentTask[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (f.status) { where.push('status = ?'); args.push(f.status); }
  if (f.kind) { where.push('kind = ?'); args.push(f.kind); }
  if (f.botId) { where.push('(bot_id = ? OR genbot_bot_id = ?)'); args.push(f.botId, f.botId); }
  const sql = `SELECT * FROM agent_tasks ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC, rowid DESC LIMIT ?`;
  args.push(f.limit ?? 100);
  return (ctx.db.prepare(sql).all(...args) as TaskRow[]).map(toTask);
}

export function getAgentTask(ctx: ServerContext, id: string): AgentTaskDetail | null {
  const r = ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(id) as TaskRow | undefined;
  return r ? { ...toTask(r), message: r.message } : null;
}
