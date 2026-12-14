// Giao việc cho bot GenBot qua Bot API và theo dõi đến khi bot ghi nội dung vào Kho nội dung.
// Khác callBot: giữ luồng GenBot cả khi bot còn đang làm, để màn hình mở thẳng ô chat với bot.
import crypto from 'node:crypto';
import type { AgentTask, AgentTaskKind, AgentTaskStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { sendToBot } from '../genbot/client.js';
import { getDefaultBaseUrl, localDay, type BotRow } from '../bots/service.js';
import { recordBotRun, botById } from '../bots/store.js';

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
  // Không chờ, không ném lỗi: sổ hỏng không làm hỏng việc giao.
  void recordBotRun(ctx.db, { botId: id, at: localStamp(now), day: localDay(now), ok, error, chars });
}

export const QUEUE_RETRY_MS = 20_000;
export const QUEUE_MAX_ATTEMPTS = 10;
const PUMP_BATCH = 3;
/** Việc đang gửi dở trong tiến trình này: vòng pump không được nhặt lại. */
const inFlight = new Set<string>();

/** GenBot giới hạn tốc độ (429) hoặc bot đang bận (409): giữ trong hàng đợi và thử lại sau. */
const retryable = (res: { ok: false; status?: number; error: string }) => res.status === 429 || res.status === 409;

/** Gửi một việc đã ghi sổ và cập nhật hàng. Không ném lỗi: mọi kết quả nằm trong hàng agent_tasks. */
async function attemptSend(ctx: ServerContext, taskId: string, deps: AgentTaskDeps): Promise<void> {
  if (inFlight.has(taskId)) return;
  inFlight.add(taskId);
  try {
    const now = (deps.now ?? (() => new Date()))();
    const t = (await ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(taskId)) as TaskRow & { attempts: number } | undefined;
    if (!t || t.status !== 'queued') return;
    const row = botById(ctx.db, t.bot_id) as BotRow | undefined;
    const fail = async (msg: string): Promise<void> => { await ctx.db.prepare("UPDATE agent_tasks SET status = 'error', error = ?, next_at = NULL, updated_at = ? WHERE id = ?").run(msg, now.toISOString(), taskId); };
    if (!row) return await fail('Bot đã chọn không còn tồn tại. Chọn lại bot.');
    if (row.paused) return await fail(`Bot "${row.name}" đang tạm dừng. Bật lại bot hoặc chọn bot khác.`);
    if (!row.key_cipher) return await fail(`Bot "${row.name}" chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.`);
    let key: string;
    try {
      key = (deps.cipher ?? createCipher()).decrypt(row.key_cipher);
    } catch {
      return await fail('Không đọc được khoá đã lưu (sai AIOS_ENCRYPTION_KEY?). Chọn lại bot ở Chăm sóc Zalo để liên kết lại.');
    }
    let res: Awaited<ReturnType<typeof sendToBot>>;
    try {
      res = await sendToBot({ baseUrl: row.base_url || getDefaultBaseUrl(ctx), botId: row.bot_id, key, message: t.message, wait: 0, fetch: deps.fetch, now: () => now.getTime() });
    } catch {
      res = { ok: false, error: 'Lỗi không rõ khi gọi GenBot.' };
    }
    if (res.ok) {
      const status: AgentTaskStatus = 'pending' in res && res.status === 'needs_approval' ? 'needs_approval' : 'sent';
      const thread = 'thread' in res ? res.thread ?? null : null;
      await ctx.db.prepare('UPDATE agent_tasks SET status = ?, thread = ?, error = NULL, next_at = NULL, updated_at = ? WHERE id = ?').run(status, thread, now.toISOString(), taskId);
      record(ctx, row.id, now, true, null, t.message.length);
    } else if (retryable(res) && t.attempts + 1 < QUEUE_MAX_ATTEMPTS) {
      await ctx.db.prepare("UPDATE agent_tasks SET attempts = attempts + 1, next_at = ?, updated_at = ? WHERE id = ?").run(new Date(now.getTime() + QUEUE_RETRY_MS).toISOString(), now.toISOString(), taskId);
    } else {
      const msg = retryable(res) ? `Gửi lại ${QUEUE_MAX_ATTEMPTS} lần vẫn bị GenBot từ chối: ${res.error}` : res.error;
      await ctx.db.prepare("UPDATE agent_tasks SET status = 'error', attempts = attempts + 1, error = ?, next_at = NULL, updated_at = ? WHERE id = ?").run(msg, now.toISOString(), taskId);
      record(ctx, row.id, now, false, msg.slice(0, 300), t.message.length);
    }
  } finally {
    inFlight.delete(taskId);
  }
}

/** Ghi sổ việc trước (status 'queued', lưu nguyên lời giao), rồi mới gửi. Bị GenBot giới hạn tốc độ/bận thì giữ 'queued' để pumpAgentTasks gửi lại. Chỉ ném lỗi khi bot không dùng được. */
export async function dispatchAgentTask(ctx: ServerContext, input: DispatchInput, deps: AgentTaskDeps = {}): Promise<AgentTask> {
  const now = (deps.now ?? (() => new Date()))();
  const row = botById(ctx.db, input.botId) as BotRow | undefined;
  if (!row) throw new AgentTaskError('Bot đã chọn không còn tồn tại. Chọn lại bot.', 404);
  if (row.paused) throw new AgentTaskError(`Bot "${row.name}" đang tạm dừng. Bật lại bot hoặc chọn bot khác.`, 409);
  if (!row.key_cipher) throw new AgentTaskError(`Bot "${row.name}" chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.`, 409);

  const at = now.toISOString();
  const id = `at_${crypto.randomBytes(6).toString('hex')}`;
  await ctx.db
        .prepare("INSERT INTO agent_tasks (id, kind, subject_id, bot_id, genbot_bot_id, bot_name, thread, status, note, error, content_id, message, created_at, updated_at) VALUES (?,?,?,?,?,?,NULL,'queued',?,NULL,NULL,?,?,?)")
        .run(id, input.kind, input.subjectId, row.id, row.bot_id, row.name, input.note, input.message, at, at);
  await attemptSend(ctx, id, deps);
  return toTask((await ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(id)) as TaskRow);
}

/** Gửi các việc 'queued' đã tới hạn (cũ nhất trước, tối đa vài việc mỗi lượt). Trả số việc đã thử. */
export async function pumpAgentTasks(ctx: ServerContext, deps: AgentTaskDeps = {}): Promise<number> {
  const now = (deps.now ?? (() => new Date()))();
  const due = (await ctx.db
      .prepare("SELECT id FROM agent_tasks WHERE status = 'queued' AND (next_at IS NULL OR next_at <= ?) ORDER BY created_at, rowid LIMIT ?")
      .all(now.toISOString(), PUMP_BATCH + inFlight.size)) as { id: string }[];
  let n = 0;
  for (const t of due) {
    if (inFlight.has(t.id) || n >= PUMP_BATCH) continue;
    await attemptSend(ctx, t.id, deps);
    n++;
  }
  return n;
}

/** Đóng các việc còn mở theo trạng thái của đối tượng gốc, để số "đang chạy" ở màn Runs không phình lên mãi. Chỉ vài câu SQL rẻ. */
export async function refreshAgentTasksDone(ctx: ServerContext, kind?: AgentTaskKind): Promise<void> {
  const now = new Date().toISOString();
  const close = async (sql: string, ...args: (string | number)[]): Promise<void> => {
    try {
      await ctx.db.prepare(sql).run(...args);
    } catch (e) {
      ctx.log(`agent-tasks: ${(e as Error).message}`);
    }
  };
  const want = (k: AgentTaskKind) => !kind || kind === k;
  const OPEN = "t.status IN ('sent','needs_approval')";
  if (want('dream-clone')) {
    try {
      const open = (await ctx.db.prepare("SELECT id, subject_id, created_at FROM agent_tasks WHERE kind = 'dream-clone' AND status NOT IN ('done','queued')").all()) as { id: string; subject_id: string; created_at: string }[];
      const find = ctx.db.prepare(
        "SELECT id FROM mkt_content WHERE json_extract(source_json,'$.kind') = 'dream-video' AND json_extract(source_json,'$.ref') = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 1",
      );
      const upd = ctx.db.prepare("UPDATE agent_tasks SET status = 'done', content_id = ?, error = NULL, updated_at = ? WHERE id = ?");
      for (const t of open) {
        const c = (await find.get(t.subject_id, t.created_at)) as { id: string } | undefined;
        if (c) await upd.run(c.id, now, t.id);
      }
    } catch (e) {
      ctx.log(`agent-tasks: ${(e as Error).message}`);
    }
  }
  // Việc sản xuất xong khi việc Kane rời cột "đang làm" (hoặc đã bị xoá).
  if (want('kane-produce')) {
    await close(`UPDATE agent_tasks AS t SET status = 'done', updated_at = ? WHERE t.kind = 'kane-produce' AND ${OPEN}
             AND NOT EXISTS (SELECT 1 FROM kane_jobs j WHERE j.id = t.subject_id AND j.stage = 'working')`, now);
  }
  // Kiểm duyệt xong khi việc có điểm mới hơn lúc giao, hoặc đã rời "đang làm".
  if (want('kane-review')) {
    await close(`UPDATE agent_tasks AS t SET status = 'done', updated_at = ? WHERE t.kind = 'kane-review' AND ${OPEN}
             AND (NOT EXISTS (SELECT 1 FROM kane_jobs j WHERE j.id = t.subject_id AND j.stage = 'working')
                  OR EXISTS (SELECT 1 FROM kane_jobs j WHERE j.id = t.subject_id AND j.score_json IS NOT NULL AND j.updated_at > t.created_at))`, now);
  }
  // Đăng xong khi không còn lần đăng nào chờ.
  if (want('kane-publish')) {
    await close(`UPDATE agent_tasks AS t SET status = 'done', updated_at = ? WHERE t.kind = 'kane-publish' AND ${OPEN}
             AND NOT EXISTS (SELECT 1 FROM kane_publications p WHERE p.job_id = t.subject_id AND p.status = 'pending')`, now);
  }
  // Video Studio: theo trạng thái việc Studio gắn với việc này (studio_jobs.task_id).
  if (want('studio-video')) {
    await close(`UPDATE agent_tasks AS t SET status = 'done', updated_at = ? WHERE t.kind = 'studio-video' AND ${OPEN}
             AND EXISTS (SELECT 1 FROM studio_jobs s WHERE s.task_id = t.id) AND NOT EXISTS (SELECT 1 FROM studio_jobs s WHERE s.task_id = t.id AND s.status NOT IN ('done','review','error','cancelled'))
             AND EXISTS (SELECT 1 FROM studio_jobs s WHERE s.task_id = t.id AND s.status IN ('done','review'))`, now);
    await close(`UPDATE agent_tasks AS t SET status = 'error', error = COALESCE((SELECT s.error FROM studio_jobs s WHERE s.task_id = t.id AND s.status IN ('error','cancelled') LIMIT 1), 'Việc Studio lỗi hoặc đã huỷ.'), updated_at = ?
             WHERE t.kind = 'studio-video' AND ${OPEN}
             AND EXISTS (SELECT 1 FROM studio_jobs s WHERE s.task_id = t.id) AND NOT EXISTS (SELECT 1 FROM studio_jobs s WHERE s.task_id = t.id AND s.status NOT IN ('error','cancelled'))`, now);
  }
}

/** Việc mới nhất của từng đối tượng (sau khi cập nhật trạng thái xong). */
export async function listLatestAgentTasks(ctx: ServerContext, kind: AgentTaskKind): Promise<AgentTask[]> {
  await refreshAgentTasksDone(ctx, kind);
  const rows = (await ctx.db
      .prepare(
        `SELECT t.* FROM agent_tasks t WHERE t.kind = ? AND t.rowid = (
         SELECT t2.rowid FROM agent_tasks t2 WHERE t2.kind = t.kind AND t2.subject_id = t.subject_id ORDER BY t2.created_at DESC, t2.rowid DESC LIMIT 1
       ) ORDER BY t.created_at DESC`,
      )
      .all(kind)) as TaskRow[];
  return rows.map(toTask);
}

/** Nhắn tiếp trong luồng GenBot của một việc đã giao (sửa lại, trả lời câu hỏi của bot…). Cùng kiểm khoá/giới hạn như dispatchAgentTask. */
export async function followUpAgentTask(ctx: ServerContext, taskId: string, message: string, deps: AgentTaskDeps = {}): Promise<AgentTask> {
  const now = (deps.now ?? (() => new Date()))();
  const task = (await ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(taskId)) as TaskRow | undefined;
  if (!task) throw new AgentTaskError('Không thấy việc đã giao cho bot.', 404);
  // Việc còn xếp hàng chưa gửi: nối lời nhắn vào lời giao, bot nhận một lần khi gửi.
  if (task.status === 'queued') {
    await ctx.db.prepare('UPDATE agent_tasks SET message = message || ?, updated_at = ? WHERE id = ?').run(`\n\n---\n\n${message}`, now.toISOString(), taskId);
    return toTask((await ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(taskId)) as TaskRow);
  }
  if (!task.thread) throw new AgentTaskError('Việc này chưa có luồng chat với bot để nhắn tiếp. Giao lại cho bot.', 409);
  const row = botById(ctx.db, task.bot_id) as BotRow | undefined;
  if (!row) throw new AgentTaskError('Bot đã chọn không còn tồn tại. Chọn lại bot.', 404);
  if (row.paused) throw new AgentTaskError(`Bot "${row.name}" đang tạm dừng. Bật lại bot hoặc chọn bot khác.`, 409);
  if (!row.key_cipher) throw new AgentTaskError(`Bot "${row.name}" chưa có khoá Bot API. Chọn lại bot ở Chăm sóc Zalo để liên kết.`, 409);
  let key: string;
  try {
    key = (deps.cipher ?? createCipher()).decrypt(row.key_cipher);
  } catch {
    throw new AgentTaskError('Không đọc được khoá đã lưu (sai AIOS_ENCRYPTION_KEY?). Chọn lại bot ở Chăm sóc Zalo để liên kết lại.', 409);
  }
  let res: Awaited<ReturnType<typeof sendToBot>>;
  try {
    res = await sendToBot({ baseUrl: row.base_url || getDefaultBaseUrl(ctx), botId: row.bot_id, key, message, thread: task.thread, wait: 0, fetch: deps.fetch, now: () => now.getTime() });
  } catch {
    res = { ok: false, error: 'Lỗi không rõ khi gọi GenBot.' };
  }
  record(ctx, row.id, now, res.ok, res.ok ? null : res.error.slice(0, 300), message.length);
  if (!res.ok) throw new AgentTaskError(res.error, 409);
  const status: AgentTaskStatus = 'pending' in res && res.status === 'needs_approval' ? 'needs_approval' : 'sent';
  await ctx.db.prepare('UPDATE agent_tasks SET status = ?, error = NULL, updated_at = ? WHERE id = ?').run(status, now.toISOString(), taskId);
  return toTask((await ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(taskId)) as TaskRow);
}

export interface AgentTaskDetail extends AgentTask {
  /** Lời giao việc đầy đủ đã gửi cho bot. */
  message: string;
}

/** Mọi việc, mới nhất trước, lọc theo trạng thái / loại / bot. */
export async function listAgentTasks(
  ctx: ServerContext,
  f: { status?: AgentTaskStatus; kind?: AgentTaskKind; botId?: string; limit?: number } = {},
): Promise<AgentTask[]> {
  await refreshAgentTasksDone(ctx);
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (f.status) { where.push('status = ?'); args.push(f.status); }
  if (f.kind) { where.push('kind = ?'); args.push(f.kind); }
  if (f.botId) { where.push('(bot_id = ? OR genbot_bot_id = ?)'); args.push(f.botId, f.botId); }
  const sql = `SELECT * FROM agent_tasks ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC, rowid DESC LIMIT ?`;
  args.push(f.limit ?? 100);
  return ((await ctx.db.prepare(sql).all(...args)) as TaskRow[]).map(toTask);
}

export async function getAgentTask(ctx: ServerContext, id: string): Promise<AgentTaskDetail | null> {
  const r = (await ctx.db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(id)) as TaskRow | undefined;
  return r ? { ...toTask(r), message: r.message } : null;
}
