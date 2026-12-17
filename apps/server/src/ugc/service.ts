// Xưởng UGC: việc làm video bán hàng giao cho bot GenBot, cổng duyệt keyframe trên AIOS, hàng chờ sản phẩm săn được.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseMentions, ugcStyleOf,
  type UgcApprove, type UgcHuntItem, type UgcHuntItemInput, type UgcHuntRun, type UgcHuntStatus, type UgcJob, type UgcJobCreate,
  type UgcJobStatus, type UgcJobUpdate, type UgcKeyframe, type UgcKeyframesSubmit, type UgcRef, type UgcSettings, type UgcStyleId,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { settingsOf } from '../pg/settings.js';
import { botById } from '../bots/store.js';
import { dispatchAgentTask, followUpAgentTask, AgentTaskError, type AgentTaskDeps } from '../agent-tasks/service.js';
import { enableActsAsOwner, getStudioBotId, type BotDeps } from '../studio/bots.js';
import { resolveRefs } from '../refs/registry.js';
import { registerUgcVideo } from '../video-library/service.js';
import { buildApproveMessage, buildHuntMessage, buildUgcMessage } from './message.js';

export class UgcError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 502 = 400) { super(message); }
}

export const UGC_STYLE_NAMES: Record<UgcStyleId, string> = {
  clone: 'Clone TikTok', mirror: 'Soi gương mặc thử', 'front-cam': 'Camera trước', 'two-people': 'Hai nhân vật',
  expert: 'Chuyên gia chia đôi màn hình', 'motion-copy': 'Chép chuyển động',
};

const BOT_KEY = 'ugc.bot_id';
const hex = (n: number) => crypto.randomBytes(n).toString('hex');
const now = () => new Date().toISOString();
const parse = <T>(s: string | null | undefined, d: T): T => { try { return s ? (JSON.parse(s) as T) : d; } catch { return d; } };
const isFile = (p: string | null | undefined): p is string => { try { return !!p && fs.statSync(p).isFile(); } catch { return false; } };

// ─── Bot ─────────────────────────────────────────────────────────────────────

/** Bot làm Xưởng UGC: chọn riêng, chưa chọn thì dùng bot của mẫu Google Flow ở Video Studio › Settings. */
export function ugcBotId(ctx: ServerContext): { id: string | null; fromStudio: boolean } {
  const own = settingsOf(ctx.db).get(BOT_KEY) || null;
  if (own && botById(ctx.db, own)) return { id: own, fromStudio: false };
  const flow = getStudioBotId(ctx, 'flow');
  return { id: flow && botById(ctx.db, flow) ? flow : null, fromStudio: true };
}

export function ugcSettings(ctx: ServerContext): UgcSettings {
  const { id, fromStudio } = ugcBotId(ctx);
  const row = id ? (botById(ctx.db, id) as { name: string } | undefined) : undefined;
  return { botId: id, botName: row?.name ?? null, fromStudio };
}

export async function setUgcBot(ctx: ServerContext, botId: string | null, deps: BotDeps = {}): Promise<UgcSettings> {
  if (botId === null) {
    void settingsOf(ctx.db).set(BOT_KEY, null);
    return ugcSettings(ctx);
  }
  const row = botById(ctx.db, botId) as { id: string; bot_id: string } | undefined;
  if (!row) throw new UgcError('Không thấy bot này. Chọn lại bot GenBot.', 404);
  void settingsOf(ctx.db).set(BOT_KEY, row.id);
  await enableActsAsOwner(row.bot_id, deps);
  return ugcSettings(ctx);
}

// ─── Việc ────────────────────────────────────────────────────────────────────

interface JobRow {
  id: string; style: string; title: string; status: string; brief: string; source_url: string | null; product_url: string | null;
  lang: string; render: string; refs_json: string; keyframes_json: string; bot_note: string | null; output_path: string | null;
  error: string | null; task_id: string | null; hunt_id: string | null; project_dir: string; created_at: string; updated_at: string;
  t_bot_name: string | null; t_genbot_bot_id: string | null; t_thread: string | null;
}
const SELECT = `SELECT j.*, t.bot_name AS t_bot_name, t.genbot_bot_id AS t_genbot_bot_id, t.thread AS t_thread
  FROM ugc_jobs j LEFT JOIN agent_tasks t ON t.id = j.task_id`;

function toJob(r: JobRow): UgcJob {
  return {
    id: r.id, style: r.style as UgcStyleId, title: r.title, status: r.status as UgcJobStatus, brief: r.brief,
    sourceUrl: r.source_url, productUrl: r.product_url, lang: r.lang === 'vi' ? 'vi' : 'en', render: r.render === 'motion-copy' ? 'motion-copy' : 'first-frame',
    refs: parse<UgcRef[]>(r.refs_json, []), keyframes: parse<UgcKeyframe[]>(r.keyframes_json, []),
    botNote: r.bot_note, outputPath: r.output_path, error: r.error, taskId: r.task_id,
    botName: r.t_bot_name, thread: r.t_thread, genbotBotId: r.t_genbot_bot_id, huntId: r.hunt_id, projectDir: r.project_dir,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export async function listUgcJobs(ctx: ServerContext, limit = 100): Promise<UgcJob[]> {
  return ((await ctx.db.prepare(`${SELECT} ORDER BY j.created_at DESC LIMIT ?`).all(limit)) as JobRow[]).map(toJob);
}

export async function getUgcJob(ctx: ServerContext, id: string): Promise<UgcJob> {
  const r = (await ctx.db.prepare(`${SELECT} WHERE j.id = ?`).get(id)) as JobRow | undefined;
  if (!r) throw new UgcError('Không thấy việc Xưởng UGC này.', 404);
  return toJob(r);
}

async function setJob(ctx: ServerContext, id: string, fields: Record<string, unknown>): Promise<void> {
  const keys = Object.keys(fields);
  await ctx.db.prepare(`UPDATE ugc_jobs SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => fields[k]), now(), id);
}

export const ugcProjectDir = (dataDir: string, id: string) => path.join(dataDir, 'ugc', id);

export async function createUgcJob(ctx: ServerContext, input: UgcJobCreate, deps: AgentTaskDeps = {}): Promise<UgcJob> {
  const style = ugcStyleOf(input.style)!;
  if (style.needsVideo && !input.sourceUrl) throw new UgcError('Kiểu này cần link video mẫu.');
  if (!(style.renders as readonly string[]).includes(input.render)) throw new UgcError('Kiểu này không dựng được theo cách đã chọn.');
  if (!parseMentions(input.brief).length) throw new UgcError('Gọi ít nhất một @nhân vật (gõ @ để tìm).');
  const res = await resolveRefs(ctx, input.brief);
  if (res.unresolved.length) {
    const u = res.unresolved[0]!;
    const hint = u.candidates.length ? ` Có phải: ${u.candidates.map((c) => c.mention).join(', ')}?` : '';
    throw new UgcError(`Không rõ ${u.said}: ${u.reason}${hint}`);
  }
  const cast = res.resolved.filter((r) => r.kind === 'nhan-vat');
  if (cast.length < style.castMin) throw new UgcError(style.castMin > 1 ? `Kiểu này cần ${style.castMin} nhân vật.` : 'Gọi ít nhất một @nhân vật.');
  if (cast.length > style.castMax) throw new UgcError(`Kiểu này nhận tối đa ${style.castMax} nhân vật.`);
  const refs: UgcRef[] = res.resolved.map((r) => ({ kind: r.kind, kindLabel: r.kindLabel, id: r.id, name: r.name, mention: r.mention, thumbUrl: r.thumbUrl }));
  const product = res.resolved.find((r) => r.kind === 'san-pham');
  const id = `ug_${hex(6)}`;
  const at = now();
  const title = input.title || [UGC_STYLE_NAMES[input.style], cast.map((c) => c.name).join(' + '), product?.name].filter(Boolean).join(' · ');
  const dir = ugcProjectDir(ctx.dataDir, id);
  fs.mkdirSync(dir, { recursive: true });
  await ctx.db.prepare(
    `INSERT INTO ugc_jobs (id, style, title, status, brief, source_url, product_url, lang, render, refs_json, keyframes_json, hunt_id, project_dir, created_at, updated_at)
     VALUES (?,?,?,'queued',?,?,?,?,?,?,'[]',?,?,?,?)`,
  ).run(id, input.style, title.slice(0, 200), input.brief, input.sourceUrl ?? null, input.productUrl ?? null, input.lang, input.render,
    JSON.stringify(refs), input.huntId ?? null, dir, at, at);
  if (input.huntId) await setHuntStatus(ctx, input.huntId, 'used').catch(() => null);
  return dispatchUgcJob(ctx, id, deps);
}

/** Giao (hoặc giao lại) cho bot. Không ném: lỗi ghi ở cột error. */
export async function dispatchUgcJob(ctx: ServerContext, id: string, deps: AgentTaskDeps = {}): Promise<UgcJob> {
  const j = await getUgcJob(ctx, id);
  const { id: botId } = ugcBotId(ctx);
  if (!botId) {
    await setJob(ctx, id, { status: 'queued', error: 'Chưa chọn bot cho Xưởng UGC. Chọn bot ở ô "Bot làm video".' });
    return getUgcJob(ctx, id);
  }
  try {
    const task = await dispatchAgentTask(ctx, { kind: 'ugc-video', subjectId: id, botId, note: '', message: buildUgcMessage(j, UGC_STYLE_NAMES[j.style]) }, deps);
    if (task.status === 'error') await setJob(ctx, id, { status: 'queued', task_id: task.id, error: task.error ?? 'Gửi cho bot không được.' });
    else await setJob(ctx, id, { status: 'sent', task_id: task.id, error: null });
  } catch (e) {
    await setJob(ctx, id, { status: 'queued', error: e instanceof AgentTaskError ? e.message : 'Không giao được cho bot.' });
  }
  return getUgcJob(ctx, id);
}

/** Bot gửi khung hình đã kiểm. Flow dựng tiếp khi đủ cảnh và tất cả điểm đều đạt. */
export async function submitKeyframes(ctx: ServerContext, id: string, s: UgcKeyframesSubmit, requireReview = false): Promise<UgcJob> {
  const j = await getUgcJob(ctx, id);
  if (j.status === 'cancelled' || j.status === 'done') throw new UgcError('Việc này đã đóng.', 409);
  const missing = s.keyframes.find((k) => !isFile(k.file));
  if (missing) throw new UgcError(`Không thấy file keyframe cảnh ${missing.scene}: ${missing.file}`);
  const prev = new Map(j.keyframes.map((k) => [k.scene, k]));
  const scenes = ugcStyleOf(j.style)!.scenes;
  const characters = j.refs.filter((ref) => ref.kind === 'nhan-vat');
  const autoRender = j.render === 'first-frame' && !requireReview
    && characters.length > 0
    && s.keyframes.length === scenes
    && new Set(s.keyframes.map((k) => k.scene)).size === scenes
    && s.keyframes.every((k) => k.scene >= 1 && k.scene <= scenes
      && k.scores.length > 0 && k.scores.every((score) => score.pass));
  const keyframes: UgcKeyframe[] = [...s.keyframes].sort((a, b) => a.scene - b.scene).map((k) => {
    const old = prev.get(k.scene);
    // cảnh chủ đã duyệt mà bot gửi lại đúng file cũ thì giữ "đã duyệt"
    const keep = old?.status === 'approved' && old.path === k.file;
    return { scene: k.scene, label: k.label, path: k.file, scores: k.scores, status: autoRender || keep ? 'approved' : 'pending', note: null };
  });
  await setJob(ctx, id, { keyframes_json: JSON.stringify(keyframes), status: autoRender ? 'rendering' : 'review', error: null, ...(s.note ? { bot_note: s.note } : {}) });
  return getUgcJob(ctx, id);
}

export async function applyUgcUpdate(ctx: ServerContext, id: string, u: UgcJobUpdate): Promise<UgcJob & { libraryVideoId?: string }> {
  const j = await getUgcJob(ctx, id);
  if (j.status === 'cancelled') throw new UgcError('Chủ đã huỷ việc này. Dừng làm.', 409);
  if (u.outputPath && !isFile(u.outputPath)) throw new UgcError(`Không thấy file video: ${u.outputPath}`);
  if (u.status === 'done' && !(u.outputPath ?? j.outputPath)) throw new UgcError('Báo xong thì gửi kèm outputPath (file -final.mp4).');
  const fields: Record<string, unknown> = {};
  if (u.status) fields.status = u.status;
  if (u.note !== undefined) fields.bot_note = u.note;
  if (u.outputPath) fields.output_path = u.outputPath;
  if (u.error !== undefined) fields.error = u.error;
  if (u.status && u.status !== 'error' && u.error === undefined) fields.error = null;
  if (Object.keys(fields).length) await setJob(ctx, id, fields);
  const out = await getUgcJob(ctx, id);
  // Video xong: ghi vào Kho video với thương hiệu + KOL lấy từ các @ của lời giao.
  if (u.status === 'done') {
    const v = await registerUgcVideo(ctx, out);
    if (v) return { ...out, libraryVideoId: v.id };
  }
  return out;
}

/** Chủ duyệt keyframe (hoặc yêu cầu vẽ lại vài cảnh): báo bot trong đúng luồng GenBot. */
export async function approveUgcJob(ctx: ServerContext, id: string, a: UgcApprove, deps: AgentTaskDeps = {}): Promise<UgcJob> {
  const j = await getUgcJob(ctx, id);
  if (!j.taskId) throw new UgcError('Việc này chưa giao cho bot.', 409);
  if (!j.keyframes.length) throw new UgcError('Bot chưa gửi keyframe nào.', 409);
  const known = new Set(j.keyframes.map((k) => k.scene));
  const bad = a.redo.find((r) => !known.has(r.scene));
  if (bad) throw new UgcError(`Không có cảnh ${bad.scene}.`);
  const redo = new Map(a.redo.map((r) => [r.scene, r.note]));
  const keyframes = j.keyframes.map((k) => (redo.has(k.scene) ? { ...k, status: 'redo' as const, note: redo.get(k.scene) || null } : { ...k, status: 'approved' as const }));
  try {
    await followUpAgentTask(ctx, j.taskId, buildApproveMessage(j, a), deps);
  } catch (e) {
    throw new UgcError(e instanceof AgentTaskError ? e.message : 'Không gửi được cho bot.', 502);
  }
  await setJob(ctx, id, { keyframes_json: JSON.stringify(keyframes), status: a.redo.length ? 'working' : 'rendering' });
  return getUgcJob(ctx, id);
}

export async function cancelUgcJob(ctx: ServerContext, id: string): Promise<UgcJob> {
  await getUgcJob(ctx, id);
  await setJob(ctx, id, { status: 'cancelled' });
  return getUgcJob(ctx, id);
}

export async function deleteUgcJob(ctx: ServerContext, id: string): Promise<void> {
  await getUgcJob(ctx, id);
  await ctx.db.prepare('DELETE FROM ugc_jobs WHERE id = ?').run(id);
}

export async function keyframeFile(ctx: ServerContext, id: string, scene: number): Promise<string> {
  const k = (await getUgcJob(ctx, id)).keyframes.find((x) => x.scene === scene);
  if (!k || !isFile(k.path)) throw new UgcError('Không thấy ảnh keyframe.', 404);
  return k.path;
}

// ─── Săn sản phẩm ────────────────────────────────────────────────────────────

interface HuntRow {
  id: string; source: string; title: string; url: string | null; image_url: string | null; price: string | null; commission: string | null;
  revenue_7d: string | null; creators: number | null; has_ads: number; note: string | null; status: string; created_at: string; updated_at: string;
}
const toHunt = (r: HuntRow): UgcHuntItem => ({
  id: r.id, source: (r.source === 'kalodata' || r.source === 'bot' ? r.source : 'manual'), title: r.title, url: r.url, imageUrl: r.image_url,
  price: r.price, commission: r.commission, revenue7d: r.revenue_7d, creators: r.creators, hasAds: !!r.has_ads, note: r.note,
  status: r.status as UgcHuntStatus, createdAt: r.created_at, updatedAt: r.updated_at,
});

export async function listHunt(ctx: ServerContext, status?: UgcHuntStatus): Promise<UgcHuntItem[]> {
  const rows = status
    ? await ctx.db.prepare('SELECT * FROM ugc_hunt WHERE status = ? ORDER BY created_at DESC LIMIT 300').all(status)
    : await ctx.db.prepare('SELECT * FROM ugc_hunt ORDER BY created_at DESC LIMIT 300').all();
  return (rows as HuntRow[]).map(toHunt);
}

/** Thêm sản phẩm vào hàng chờ (bỏ qua link đã có). */
export async function addHunt(ctx: ServerContext, items: UgcHuntItemInput[], source: UgcHuntItem['source']): Promise<{ added: UgcHuntItem[]; skipped: number }> {
  const existing = new Set(((await ctx.db.prepare('SELECT url FROM ugc_hunt WHERE url IS NOT NULL').all()) as { url: string }[]).map((r) => r.url));
  const added: UgcHuntItem[] = [];
  let skipped = 0;
  for (const it of items) {
    if (it.url && existing.has(it.url)) { skipped++; continue; }
    const id = `uh_${hex(6)}`;
    const at = now();
    await ctx.db.prepare(
      `INSERT INTO ugc_hunt (id, source, title, url, image_url, price, commission, revenue_7d, creators, has_ads, note, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'waiting',?,?)`,
    ).run(id, source, it.title, it.url ?? null, it.imageUrl ?? null, it.price ?? null, it.commission ?? null, it.revenue7d ?? null,
      it.creators ?? null, it.hasAds ? 1 : 0, it.note ?? null, at, at);
    if (it.url) existing.add(it.url);
    added.push(toHunt((await ctx.db.prepare('SELECT * FROM ugc_hunt WHERE id = ?').get(id)) as HuntRow));
  }
  return { added, skipped };
}

export async function setHuntStatus(ctx: ServerContext, id: string, status: UgcHuntStatus): Promise<UgcHuntItem> {
  const r = await ctx.db.prepare('UPDATE ugc_hunt SET status = ?, updated_at = ? WHERE id = ?').run(status, now(), id);
  if (!r.changes) throw new UgcError('Không thấy sản phẩm này.', 404);
  return toHunt((await ctx.db.prepare('SELECT * FROM ugc_hunt WHERE id = ?').get(id)) as HuntRow);
}

export async function deleteHunt(ctx: ServerContext, id: string): Promise<void> {
  await ctx.db.prepare('DELETE FROM ugc_hunt WHERE id = ?').run(id);
}

/** Giao bot đi săn sản phẩm bằng Kalodata; bot đổ kết quả về bằng ugc_hunt_add. */
export async function runHunt(ctx: ServerContext, f: UgcHuntRun, deps: AgentTaskDeps = {}): Promise<{ taskId: string; botName: string }> {
  const { id: botId } = ugcBotId(ctx);
  if (!botId) throw new UgcError('Chưa chọn bot cho Xưởng UGC.', 409);
  try {
    const task = await dispatchAgentTask(ctx, { kind: 'ugc-hunt', subjectId: `hunt:${now().slice(0, 10)}`, botId, note: '', message: buildHuntMessage(f) }, deps);
    if (task.status === 'error') throw new UgcError(task.error ?? 'Gửi cho bot không được.', 502);
    return { taskId: task.id, botName: task.botName };
  } catch (e) {
    if (e instanceof UgcError) throw e;
    throw new UgcError(e instanceof AgentTaskError ? e.message : 'Không giao được cho bot.', 502);
  }
}
