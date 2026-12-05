// Kho nội dung Kane: format, bảng Gold/Silver/Bronze, giả thuyết, ý tưởng (mở rộng dream_ideas) và cài đặt.
import crypto from 'node:crypto';
import {
  kaneGsbInputSchema, kaneSettingsSchema,
  type KaneFormat, type KaneFormatInput, type KaneGsbInput, type KaneGsbRow, type KaneHypothesis, type KaneIdea, type KaneIdeaCreate,
  type KaneSettings, type KaneTier, KANE_FORMAT_STATUSES,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { checkIdeaUse, ideaUses, NicheError } from '../niches/service.js';

export class KaneError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}

/** Schema PATCH của shared dùng .partial() nên vẫn điền giá trị mặc định cho khoá vắng: chỉ lấy các khoá có trong thân gốc. */
export function onlyPresent<T extends Record<string, unknown>>(parsed: T, raw: unknown): Partial<T> {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => k in src)) as Partial<T>;
}

export const hex = (n: number): string => crypto.randomBytes(n).toString('hex');
export const nowIso = (): string => new Date().toISOString();
export const parseJson = <T>(s: string | null | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};

// ── Cài đặt ────────────────────────────────────────────────────────────────
export const SETTINGS_KEY = 'kane.settings';

export function getKaneSettings(ctx: ServerContext): KaneSettings {
  const row = ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(SETTINGS_KEY) as { value: string } | undefined;
  const parsed = kaneSettingsSchema.safeParse(parseJson<unknown>(row?.value, {}));
  return parsed.success ? parsed.data : kaneSettingsSchema.parse({});
}

export function setKaneSettings(ctx: ServerContext, raw: unknown): KaneSettings {
  const p = kaneSettingsSchema.safeParse(raw);
  if (!p.success) throw new KaneError(p.error.issues[0]?.message ? `Cài đặt Kane không hợp lệ: ${p.error.issues[0].message}` : 'Cài đặt Kane không hợp lệ.');
  for (const id of Object.values(p.data.bots)) {
    if (id && !ctx.db.prepare('SELECT 1 FROM bots WHERE id = ?').get(id)) throw new KaneError('Bot đã chọn không còn tồn tại. Chọn lại bot.', 404);
  }
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(SETTINGS_KEY, JSON.stringify(p.data));
  return p.data;
}

// ── Format ─────────────────────────────────────────────────────────────────
interface FormatRow {
  id: string; name: string; status: KaneFormat['status']; media: KaneFormat['media']; repeat_count: number; sources_json: string; beats_json: string;
  core_drivers_json: string; skill: string; baseline_views: number | null; gold_threshold: number | null; bronze_threshold: number | null; notes: string;
  created_at: string; updated_at: string;
}

function results(ctx: ServerContext, formatId: string): KaneFormat['results'] {
  const out = { gold: 0, silver: 0, bronze: 0, pending: 0 };
  for (const r of ctx.db.prepare("SELECT stage, tier FROM kane_jobs WHERE format_id = ? AND stage != 'discarded'").all(formatId) as { stage: string; tier: KaneTier | null }[]) {
    if (r.stage === 'ranked' && r.tier) out[r.tier] += 1;
    else out.pending += 1;
  }
  return out;
}

function gsbCount(ctx: ServerContext, formatId: string): KaneFormat['gsbCount'] {
  const out = { gold: 0, silver: 0, bronze: 0 };
  for (const r of ctx.db.prepare('SELECT tier, COUNT(*) n FROM kane_gsb WHERE format_id = ? GROUP BY tier').all(formatId) as { tier: KaneTier; n: number }[]) out[r.tier] = r.n;
  return out;
}

function toFormat(ctx: ServerContext, r: FormatRow): KaneFormat {
  return {
    id: r.id, name: r.name, status: r.status, media: r.media, repeatCount: r.repeat_count,
    sources: parseJson(r.sources_json, []), beats: parseJson(r.beats_json, []), coreDrivers: parseJson(r.core_drivers_json, []),
    skill: r.skill, baselineViews: r.baseline_views, goldThreshold: r.gold_threshold, bronzeThreshold: r.bronze_threshold, notes: r.notes,
    results: results(ctx, r.id), gsbCount: gsbCount(ctx, r.id), createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export function listFormats(ctx: ServerContext, status?: string): KaneFormat[] {
  const rows = (status && (KANE_FORMAT_STATUSES as readonly string[]).includes(status)
    ? ctx.db.prepare('SELECT * FROM kane_formats WHERE status = ? ORDER BY updated_at DESC, rowid DESC').all(status)
    : ctx.db.prepare('SELECT * FROM kane_formats ORDER BY updated_at DESC, rowid DESC').all()) as FormatRow[];
  return rows.map((r) => toFormat(ctx, r));
}

export function findFormat(ctx: ServerContext, id: string): KaneFormat | null {
  const r = ctx.db.prepare('SELECT * FROM kane_formats WHERE id = ?').get(id) as FormatRow | undefined;
  return r ? toFormat(ctx, r) : null;
}

export function getFormat(ctx: ServerContext, id: string): KaneFormat {
  const f = findFormat(ctx, id);
  if (!f) throw new KaneError('Không thấy format này.', 404);
  return f;
}

export function createFormat(ctx: ServerContext, input: KaneFormatInput): KaneFormat {
  const id = `kf_${hex(6)}`;
  const at = nowIso();
  ctx.db.prepare(
    `INSERT INTO kane_formats (id, name, status, media, repeat_count, sources_json, beats_json, core_drivers_json, skill, baseline_views, gold_threshold, bronze_threshold, notes, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, input.name, input.status, input.media, input.repeatCount, JSON.stringify(input.sources), JSON.stringify(input.beats), JSON.stringify(input.coreDrivers),
    input.skill, input.baselineViews, input.goldThreshold, input.bronzeThreshold, input.notes, at, at);
  return getFormat(ctx, id);
}

const FORMAT_COLS: Record<string, [string, (v: never) => unknown]> = {
  name: ['name', (v) => v], status: ['status', (v) => v], media: ['media', (v) => v], repeatCount: ['repeat_count', (v) => v],
  sources: ['sources_json', (v) => JSON.stringify(v)], beats: ['beats_json', (v) => JSON.stringify(v)], coreDrivers: ['core_drivers_json', (v) => JSON.stringify(v)],
  skill: ['skill', (v) => v], baselineViews: ['baseline_views', (v) => v], goldThreshold: ['gold_threshold', (v) => v], bronzeThreshold: ['bronze_threshold', (v) => v],
  notes: ['notes', (v) => v],
};

export function patchFormat(ctx: ServerContext, id: string, patch: Partial<KaneFormatInput>): KaneFormat {
  getFormat(ctx, id);
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = FORMAT_COLS[k];
    if (!col || v === undefined) continue;
    sets.push(`${col[0]} = ?`);
    args.push(col[1](v as never));
  }
  if (sets.length) ctx.db.prepare(`UPDATE kane_formats SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...args, nowIso(), id);
  return getFormat(ctx, id);
}

export function deleteFormat(ctx: ServerContext, id: string): void {
  getFormat(ctx, id);
  ctx.db.transaction(() => {
    ctx.db.prepare('UPDATE dream_ideas SET format_id = NULL WHERE format_id = ?').run(id);
    ctx.db.prepare('UPDATE kane_jobs SET format_id = NULL WHERE format_id = ?').run(id);
    ctx.db.prepare('DELETE FROM kane_formats WHERE id = ?').run(id);
  })();
}

// ── Gold / Silver / Bronze ─────────────────────────────────────────────────
interface GsbRow {
  id: string; format_id: string; video_id: string | null; title: string; url: string; views: number | null; tier: KaneTier; eov: string; tactics: string;
  up_json: string; down_json: string; created_at: string;
}
const toGsb = (r: GsbRow): KaneGsbRow => ({
  id: r.id, formatId: r.format_id, videoId: r.video_id, title: r.title, url: r.url, views: r.views, tier: r.tier, eov: r.eov, tactics: r.tactics,
  up: parseJson(r.up_json, [0, 0, 0, 0, 0]), down: parseJson(r.down_json, [0, 0, 0, 0]), createdAt: r.created_at,
});

export function listGsb(ctx: ServerContext, formatId: string): KaneGsbRow[] {
  const order = "CASE tier WHEN 'gold' THEN 0 WHEN 'silver' THEN 1 ELSE 2 END, COALESCE(views, 0) DESC, rowid";
  return (ctx.db.prepare(`SELECT * FROM kane_gsb WHERE format_id = ? ORDER BY ${order}`).all(formatId) as GsbRow[]).map(toGsb);
}

const getGsbRow = (ctx: ServerContext, id: string): KaneGsbRow => {
  const r = ctx.db.prepare('SELECT * FROM kane_gsb WHERE id = ?').get(id) as GsbRow | undefined;
  if (!r) throw new KaneError('Không thấy dòng Gold/Silver/Bronze này.', 404);
  return toGsb(r);
};

export function addGsb(ctx: ServerContext, formatId: string, input: KaneGsbInput): KaneGsbRow {
  getFormat(ctx, formatId);
  const id = `kg_${hex(6)}`;
  ctx.db.prepare('INSERT INTO kane_gsb (id, format_id, video_id, title, url, views, tier, eov, tactics, up_json, down_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, formatId, input.videoId, input.title, input.url, input.views, input.tier, input.eov, input.tactics, JSON.stringify(input.up), JSON.stringify(input.down), nowIso());
  return getGsbRow(ctx, id);
}

/** Hạng suy từ ratio (lượt xem / mức nền kênh): ≥5× Gold, dưới mức nền Bronze, còn lại Silver. */
export const tierFromRatio = (ratio: number | null): KaneTier => (ratio !== null && ratio >= 5 ? 'gold' : ratio !== null && ratio < 1 ? 'bronze' : 'silver');

export function addGsbFromVideo(ctx: ServerContext, videoId: string, formatId: string, tier?: KaneTier): KaneGsbRow {
  getFormat(ctx, formatId);
  const v = ctx.db.prepare('SELECT id, title, url, views, ratio FROM dream_videos WHERE id = ?').get(videoId) as { id: string; title: string; url: string; views: number | null; ratio: number | null } | undefined;
  if (!v) throw new KaneError('Không thấy video này trong Dream 100.', 404);
  return addGsb(ctx, formatId, kaneGsbInputSchema.parse({ videoId: v.id, title: v.title.slice(0, 300), url: v.url, views: v.views, tier: tier ?? tierFromRatio(v.ratio) }));
}

const GSB_PATCH_COLS: Record<string, [string, (v: never) => unknown]> = {
  videoId: ['video_id', (v) => v], title: ['title', (v) => v], url: ['url', (v) => v], views: ['views', (v) => v], tier: ['tier', (v) => v],
  eov: ['eov', (v) => v], tactics: ['tactics', (v) => v], up: ['up_json', (v) => JSON.stringify(v)], down: ['down_json', (v) => JSON.stringify(v)],
};
export function patchGsb(ctx: ServerContext, id: string, patch: Partial<KaneGsbInput>): KaneGsbRow {
  getGsbRow(ctx, id);
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = GSB_PATCH_COLS[k];
    if (!col || v === undefined) continue;
    sets.push(`${col[0]} = ?`);
    args.push(col[1](v as never));
  }
  if (sets.length) ctx.db.prepare(`UPDATE kane_gsb SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
  return getGsbRow(ctx, id);
}
export function deleteGsb(ctx: ServerContext, id: string): void {
  if (!ctx.db.prepare('DELETE FROM kane_gsb WHERE id = ?').run(id).changes) throw new KaneError('Không thấy dòng Gold/Silver/Bronze này.', 404);
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};

/**
 * Tính lại ngưỡng từ bảng GSB. Mức nền = mode lượt xem; lượt xem hiếm khi trùng nhau nên khi không giá trị nào lặp thì dùng trung vị làm "giá trị điển hình".
 * Gold = 5× mức nền; Bronze = trung vị (dưới ngưỡng này là Bronze).
 */
export function recomputeFormat(ctx: ServerContext, id: string): KaneFormat {
  getFormat(ctx, id);
  const views = (ctx.db.prepare('SELECT views FROM kane_gsb WHERE format_id = ? AND views IS NOT NULL').all(id) as { views: number }[]).map((r) => r.views);
  if (!views.length) throw new KaneError('Bảng Gold/Silver/Bronze chưa có dòng nào có lượt xem để tính mức nền.');
  const freq = new Map<number, number>();
  for (const v of views) freq.set(v, (freq.get(v) ?? 0) + 1);
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]!;
  const med = median(views);
  const baseline = top[1] > 1 ? top[0] : med;
  ctx.db.prepare('UPDATE kane_formats SET baseline_views = ?, gold_threshold = ?, bronze_threshold = ?, updated_at = ? WHERE id = ?').run(baseline, baseline * 5, med, nowIso(), id);
  return getFormat(ctx, id);
}

// ── Giả thuyết ─────────────────────────────────────────────────────────────
interface HypRow { id: string; format_id: string; code: string; text: string; evidence: string; status: KaneHypothesis['status']; lesson_path: string | null; created_at: string; updated_at: string }
const toHyp = (r: HypRow): KaneHypothesis => ({
  id: r.id, formatId: r.format_id, code: r.code, text: r.text, evidence: r.evidence, status: r.status, lessonPath: r.lesson_path, createdAt: r.created_at, updatedAt: r.updated_at,
});
export function listHypotheses(ctx: ServerContext, formatId: string): KaneHypothesis[] {
  return (ctx.db.prepare('SELECT * FROM kane_hypotheses WHERE format_id = ? ORDER BY created_at, rowid').all(formatId) as HypRow[]).map(toHyp);
}
export function getHypothesis(ctx: ServerContext, id: string): KaneHypothesis {
  const r = ctx.db.prepare('SELECT * FROM kane_hypotheses WHERE id = ?').get(id) as HypRow | undefined;
  if (!r) throw new KaneError('Không thấy giả thuyết này.', 404);
  return toHyp(r);
}
export function addHypothesis(ctx: ServerContext, formatId: string, input: { text: string; evidence: string; status: KaneHypothesis['status'] }): KaneHypothesis {
  getFormat(ctx, formatId);
  const n = (ctx.db.prepare('SELECT COUNT(*) n FROM kane_hypotheses WHERE format_id = ?').get(formatId) as { n: number }).n;
  const id = `kh_${hex(6)}`;
  const at = nowIso();
  ctx.db.prepare('INSERT INTO kane_hypotheses (id, format_id, code, text, evidence, status, lesson_path, created_at, updated_at) VALUES (?,?,?,?,?,?,NULL,?,?)')
    .run(id, formatId, `H${n + 1}`, input.text, input.evidence, input.status, at, at);
  return getHypothesis(ctx, id);
}
export function patchHypothesis(ctx: ServerContext, id: string, patch: Partial<{ text: string; evidence: string; status: KaneHypothesis['status'] }>): KaneHypothesis {
  getHypothesis(ctx, id);
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const k of ['text', 'evidence', 'status'] as const) {
    if (patch[k] !== undefined) { sets.push(`${k} = ?`); args.push(patch[k]); }
  }
  if (sets.length) ctx.db.prepare(`UPDATE kane_hypotheses SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...args, nowIso(), id);
  return getHypothesis(ctx, id);
}
export function deleteHypothesis(ctx: ServerContext, id: string): void {
  if (!ctx.db.prepare('DELETE FROM kane_hypotheses WHERE id = ?').run(id).changes) throw new KaneError('Không thấy giả thuyết này.', 404);
}
export function setHypothesisLesson(ctx: ServerContext, id: string, path: string): KaneHypothesis {
  ctx.db.prepare('UPDATE kane_hypotheses SET lesson_path = ?, updated_at = ? WHERE id = ?').run(path, nowIso(), id);
  return getHypothesis(ctx, id);
}

// ── Ý tưởng (dream_ideas mở rộng) ──────────────────────────────────────────
interface IdeaRow {
  id: number; title: string; summary: string; status: KaneIdea['status']; source: KaneIdea['source']; format_id: string | null; eov: KaneIdea['eov']; angle: KaneIdea['angle'];
  last_dab: string; rank: number | null; hypothesis: string; media: KaneIdea['media']; video_id: string | null; created_at: number; updated_at: number; brand_id: string | null; channel_ids_json: string;
  f_name: string | null; f_status: KaneIdea['formatStatus']; v_title: string | null; v_url: string | null; v_channel: string | null; v_ratio: number | null; v_views: number | null;
}
const IDEA_SELECT = `SELECT i.*, f.name f_name, f.status f_status, v.title v_title, v.url v_url, c.name v_channel, v.ratio v_ratio, v.views v_views
  FROM dream_ideas i LEFT JOIN kane_formats f ON f.id = i.format_id LEFT JOIN dream_videos v ON v.id = i.video_id LEFT JOIN dream_channels c ON c.id = v.channel_id`;

const iso = (ms: number) => new Date(ms).toISOString();
function toIdea(r: IdeaRow): KaneIdea {
  return {
    id: r.id, title: r.title, summary: r.summary, status: r.status, source: r.source, formatId: r.format_id && r.f_name ? r.format_id : null,
    formatName: r.f_name, formatStatus: r.f_status, eov: r.eov, angle: r.angle, lastDab: r.last_dab, rank: r.rank, hypothesis: r.hypothesis, media: r.media, brandId: r.brand_id, channelIds: parseJson(r.channel_ids_json, []),
    video: r.v_title === null || !r.video_id ? null : { id: r.video_id, title: r.v_title, url: r.v_url ?? '', channelName: r.v_channel ?? '', ratio: r.v_ratio, views: r.v_views },
    alsoUsedBy: [],
    createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  };
}

/** Gắn danh sách brand khác đã lấy cùng video gốc (docs/NICHES.md). */
function withUses(ctx: ServerContext, ideas: KaneIdea[]): KaneIdea[] {
  const uses = ideaUses(ctx, ideas.map((i) => i.video?.id ?? '').filter(Boolean));
  for (const i of ideas) if (i.video) i.alsoUsedBy = (uses.get(i.video.id) ?? []).filter((u) => u.brandId !== i.brandId);
  return ideas;
}

export function findIdea(ctx: ServerContext, id: number): KaneIdea | null {
  const r = ctx.db.prepare(`${IDEA_SELECT} WHERE i.id = ?`).get(id) as IdeaRow | undefined;
  return r ? withUses(ctx, [toIdea(r)])[0]! : null;
}
export function getIdea(ctx: ServerContext, id: number): KaneIdea {
  const i = findIdea(ctx, id);
  if (!i) throw new KaneError('Không thấy ý tưởng này.', 404);
  return i;
}

/** Hạng tăng dần (1 mạnh nhất), chưa chấm xuống cuối, mới trước. */
export function listIdeas(ctx: ServerContext, q: { status?: string; formatId?: string; brandId?: string; channelId?: string } = {}): KaneIdea[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.status) { where.push('i.status = ?'); args.push(q.status); }
  if (q.formatId) { where.push('i.format_id = ?'); args.push(q.formatId); }
  if (q.brandId) { where.push('i.brand_id = ?'); args.push(q.brandId); }
  if (q.channelId) { where.push('EXISTS (SELECT 1 FROM json_each(i.channel_ids_json) WHERE value = ?)'); args.push(q.channelId); }
  const rows = ctx.db.prepare(`${IDEA_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY (i.rank IS NULL), i.rank, i.created_at DESC, i.id DESC`).all(...args) as IdeaRow[];
  return withUses(ctx, rows.map(toIdea));
}

function checkFormatId(ctx: ServerContext, formatId: string | null | undefined): void {
  if (formatId && !ctx.db.prepare('SELECT 1 FROM kane_formats WHERE id = ?').get(formatId)) throw new KaneError('Không thấy format đã chọn cho ý tưởng.', 404);
}

/** Tạo ý tưởng. Video đã có ý tưởng (Dream 100 chỉ cho một ý tưởng mỗi video) thì mở rộng chính ý tưởng đó thay vì tạo trùng. */
export function createIdea(ctx: ServerContext, input: KaneIdeaCreate, source: 'manual' | 'bot' = 'manual'): KaneIdea {
  return createIdeaChecked(ctx, input, source).idea;
}

/**
 * Như createIdea, kèm cảnh báo khi brand khác cùng lấy video gốc này (docs/NICHES.md).
 * Cùng video, cùng góc, còn trong khoảng giãn cách của ngách thì từ chối (409).
 */
export function createIdeaChecked(ctx: ServerContext, input: KaneIdeaCreate, source: 'manual' | 'bot' = 'manual'): { idea: KaneIdea; warning: string | null } {
  let warning: string | null = null;
  const own = input.videoId && ctx.db.prepare("SELECT 1 FROM dream_ideas WHERE video_id = ? AND COALESCE(brand_id, '') = ?").get(input.videoId, input.brandId ?? '');
  if (!own) try {
    warning = checkIdeaUse(ctx, { videoId: input.videoId, brandId: input.brandId, angle: input.angle }).warning;
  } catch (e) {
    if (e instanceof NicheError) throw new KaneError(e.message, 409);
    throw e;
  }
  return { idea: insertIdea(ctx, input, source), warning };
}

function insertIdea(ctx: ServerContext, input: KaneIdeaCreate, source: 'manual' | 'bot'): KaneIdea {
  checkFormatId(ctx, input.formatId);
  const now = Date.now();
  if (input.videoId) {
    const exist = ctx.db.prepare("SELECT id FROM dream_ideas WHERE video_id = ? AND COALESCE(brand_id, '') = ?").get(input.videoId, input.brandId ?? '') as { id: number } | undefined;
    if (exist) {
      const extra: Record<string, unknown> = { formatId: input.formatId, eov: input.eov, angle: input.angle, lastDab: input.lastDab, rank: input.rank, hypothesis: input.hypothesis, media: input.media, channelIds: input.channelIds };
      for (const k of Object.keys(extra)) if (extra[k] === null || extra[k] === '' || (Array.isArray(extra[k]) && !(extra[k] as unknown[]).length)) delete extra[k]; // chỉ bù phần có giá trị, không xoá thứ đã có
      patchIdea(ctx, exist.id, extra);
      return getIdea(ctx, exist.id);
    }
    if (!ctx.db.prepare('SELECT 1 FROM dream_videos WHERE id = ?').get(input.videoId)) throw new KaneError('Không thấy video này trong Dream 100.', 404);
  }
  const id = Number(ctx.db.prepare(
    `INSERT INTO dream_ideas (video_id, title, summary, angles_json, status, source, created_at, updated_at, format_id, eov, angle, last_dab, rank, hypothesis, media, brand_id, channel_ids_json)
     VALUES (?,?,?,'[]','inbox',?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(input.videoId, input.title.slice(0, 200), input.summary, source, now, now, input.formatId, input.eov, input.angle, input.lastDab, input.rank, input.hypothesis, input.media, input.brandId, JSON.stringify(input.channelIds)).lastInsertRowid);
  return getIdea(ctx, id);
}

const IDEA_COLS: Record<string, string> = {
  title: 'title', summary: 'summary', status: 'status', formatId: 'format_id', eov: 'eov', angle: 'angle', lastDab: 'last_dab', rank: 'rank', hypothesis: 'hypothesis', media: 'media', brandId: 'brand_id', channelIds: 'channel_ids_json',
};
export function patchIdea(ctx: ServerContext, id: number, patch: Record<string, unknown>): KaneIdea {
  getIdea(ctx, id);
  if (patch.formatId !== undefined) checkFormatId(ctx, patch.formatId as string | null);
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = IDEA_COLS[k];
    if (!col || v === undefined) continue;
    sets.push(`${col} = ?`);
    args.push(k === 'channelIds' ? JSON.stringify(v) : v);
  }
  if (sets.length) ctx.db.prepare(`UPDATE dream_ideas SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...args, Date.now(), id);
  return getIdea(ctx, id);
}
