// Kho nội dung (bảng mkt_content): ý đồ lúc tạo của từng nội dung + ghi chú bản thảo trong Kho kiến thức
// (BRAIN_PATHS.drafts/…), ghép với bài đã đăng (mkt_posts) rồi chép ý đồ sang ghi chú bai-dang để vòng học so được.
import crypto from 'node:crypto';
import type { ContentCreateInput, ContentIntent, ContentItem, ContentListQuery, ContentResult, ContentSource, ContentStatus, ContentUpdateInput } from '@aios/shared';
import { contentIntentSchema, contentSourceSchema, CONTENT_STATUSES } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BrainError } from '../brain/errors.js';
import { readNote, writeNote, type Principal } from '../brain/notes.js';
import { buildNote, parseNote, setBlock, setKeys } from '../learn/fm.js';
import { DEFAULT_TZ, FORMAT_TO_DINH_DANG, MILESTONES, MO_DAU_LABELS, localDate, localIso, slugify } from '../learn/format.js';
import { getSetting, learnFolder } from './settings.js';
import { contentTaxonomy, unknownCodes } from './taxonomy.js';
import { BRAIN_PATHS } from '@aios/shared';
import { seqMap } from "../lib/seq.js";

export const DRAFT_DIR: string = BRAIN_PATHS.drafts;
export const BLOCK = 'noi-dung';
const MCP: Principal = { kind: 'system', id: 'mcp' };
const LEARN: Principal = { kind: 'system', id: 'learn' };

export class ContentError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message);
  }
}

interface Row {
  id: string; title: string; body: string; status: string; intent_json: string; source_json: string | null;
  channels_json: string; assets_json: string; tags_json: string; folder_id: string | null; note_path: string | null;
  created_by: string; post_id: string | null; external_post_id: string | null; permalink: string | null; channel_id: string | null;
  scheduled_at: string | null; published_at: string | null; created_at: string; updated_at: string;
}

const tz = (ctx: ServerContext) => getSetting(ctx, 'owner.timezone') || DEFAULT_TZ;
const nowIso = () => new Date().toISOString();
const arr = (s: string): string[] => {
  try {
    const v: unknown = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const FORMAT_ALIASES: Record<string, string> = {
  ...FORMAT_TO_DINH_DANG,
  reels: 'video-ngan',
  short: 'video-ngan',
  shorts: 'video-ngan',
  video_ngan: 'video-ngan',
  'short-video': 'video-ngan',
  image: 'anh',
  picture: 'anh',
  post: 'chu',
  status: 'chu',
};

/** Chuẩn hoá mã định dạng quen thuộc (vd reel → video-ngan, photo → anh) trước khi lưu. */
export function normalizeFormat(raw: string | undefined): string | undefined {
  if (!raw) return raw;
  const k = raw.trim().toLowerCase();
  return FORMAT_ALIASES[k] ?? raw.trim();
}

export function normalizeIntent(intent: ContentIntent): ContentIntent {
  if (!intent.format) return intent;
  const format = normalizeFormat(intent.format);
  return format === intent.format ? intent : { ...intent, format };
}

function intentOf(s: string): ContentIntent {
  try {
    const p = contentIntentSchema.safeParse(JSON.parse(s));
    return p.success ? p.data : {};
  } catch {
    return {};
  }
}
function sourceOf(s: string | null): ContentSource | null {
  if (!s) return null;
  try {
    const p = contentSourceSchema.safeParse(JSON.parse(s));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}
const isStatus = (s: string): s is ContentStatus => (CONTENT_STATUSES as readonly string[]).includes(s);
/** Chữ của bot không được giả dấu khối máy quản lý. */
const safeBody = (s: string) => s.replace(/<!--\s*aios:(begin|end)/g, '<!-- aios-$1');

// ── Kết quả đo (ghi chú bai-dang của Học) ──

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

async function postNotePath(ctx: ServerContext, postId: string): Promise<{ folder: string; path: string } | null> {
  const folder = learnFolder(ctx);
  if (!folder) return null;
  const r = (await ctx.db.prepare('SELECT rel_path FROM learn_post_index WHERE folder_id = ? AND post_id = ?').get(folder, postId)) as { rel_path: string } | undefined;
  return r ? { folder, path: r.rel_path } : null;
}

async function resultFor(ctx: ServerContext, postId: string | null): Promise<ContentResult | null> {
  if (!postId) return null;
  const at = await postNotePath(ctx, postId);
  if (!at) return { notePath: null, moc: null, reach: null, er: null, comments: null, shares: null, avgWatchS: null };
  let data: Record<string, unknown> = {};
  try {
    data = parseNote((await readNote(ctx, at.folder, at.path, MCP)).content).data;
  } catch {
    /* ghi chú đã mất */
  }
  const list = Array.isArray(data.so_do) ? (data.so_do as Array<Record<string, unknown>>) : [];
  let last: Record<string, unknown> | undefined;
  for (const m of MILESTONES) last = list.find((e) => e && e.moc === m) ?? last;
  return {
    notePath: at.path,
    moc: typeof last?.moc === 'string' ? last.moc : null,
    reach: num(last?.reach), er: num(last?.er), comments: num(last?.binh_luan), shares: num(last?.chia_se), avgWatchS: num(last?.tb_xem),
  };
}

async function toItem(ctx: ServerContext, r: Row): Promise<ContentItem> {
  const intent = intentOf(r.intent_json);
  return {
    id: r.id, title: r.title, body: r.body, status: isStatus(r.status) ? r.status : 'draft', intent, source: sourceOf(r.source_json),
    channels: arr(r.channels_json), assets: arr(r.assets_json), tags: arr(r.tags_json),
    folderId: r.folder_id, notePath: r.note_path, createdBy: r.created_by, postId: r.post_id, externalPostId: r.external_post_id,
    permalink: r.permalink, channelId: r.channel_id, scheduledAt: r.scheduled_at, publishedAt: r.published_at,
    result: await resultFor(ctx, r.post_id), unknownCodes: unknownCodes(intent, await contentTaxonomy(ctx)),
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

const rowOf = async (ctx: ServerContext, id: string) => (await ctx.db.prepare('SELECT * FROM mkt_content WHERE id = ?').get(id)) as Row | undefined;

// ── Ghi chú bản thảo ──

/** Khoá frontmatter tiếng Việt cho ý đồ (dùng cho cả ghi chú bản thảo và ghi chú bai-dang). */
async function intentKeys(ctx: ServerContext, intent: ContentIntent): Promise<Record<string, unknown>> {
  const t = await contentTaxonomy(ctx);
  const k: Record<string, unknown> = {
    hook: intent.hook || undefined,
    kieu_hook: intent.hookType || undefined,
    mo_dau: intent.hookType && Object.hasOwn(MO_DAU_LABELS, intent.hookType) ? intent.hookType : undefined,
    cong_thuc: intent.formula || undefined,
    loai_kich_ban: intent.scriptType || undefined,
    tru_cot: intent.pillar !== undefined ? (t.pillars[String(intent.pillar)] ?? String(intent.pillar)) : undefined,
    dinh_dang_4a: intent.format4a || undefined,
  };
  return k;
}

async function draftKeys(ctx: ServerContext, r: Row): Promise<Record<string, unknown>> {
  const intent = intentOf(r.intent_json);
  const src = sourceOf(r.source_json);
  const chans = arr(r.channels_json);
  return {
    loai: 'ban-thao',
    noi_dung_id: r.id,
    tieu_de: r.title,
    trang_thai: r.status,
    ...await intentKeys(ctx, intent),
    dinh_dang: intent.format || undefined,
    do_dai: intent.videoLengthS,
    cta: intent.cta || undefined,
    doi_tuong: intent.audience || undefined,
    gia_thuyet: intent.hypothesis || undefined,
    nguon: src ? Object.fromEntries(Object.entries(src).filter(([, v]) => v !== undefined && v !== '')) : undefined,
    kenh: chans.length ? chans : undefined,
    tai_nguyen: arr(r.assets_json).length ? arr(r.assets_json) : undefined,
    the: arr(r.tags_json).length ? arr(r.tags_json) : undefined,
    tao_boi: r.created_by,
    tao_luc: localIso(Math.floor(Date.parse(r.created_at) / 1000), tz(ctx)),
    ma_bai: r.external_post_id || undefined,
    link: r.permalink || undefined,
    len_lich: r.scheduled_at || undefined,
    dang_luc: r.published_at || undefined,
  };
}

const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

async function newDraftNote(ctx: ServerContext, folder: string, r: Row): Promise<string> {
  const date = localDate(Math.floor(Date.parse(r.created_at) / 1000), tz(ctx));
  const slug = slugify(r.title, 50) || 'noi-dung';
  const body = [`# ${r.title}`, '', `<!-- aios:begin ${BLOCK} -->`, safeBody(r.body.trim()) || '_Chưa có nội dung._', `<!-- aios:end ${BLOCK} -->`, '', '## Ghi chú', '', ''].join('\n');
  const text = buildNote(clean(await draftKeys(ctx, r)), body);
  const msg = { message: `Nội dung: bản thảo ${r.id}` };
  let target = `${DRAFT_DIR}/${date}-${slug}.md`;
  try {
    await writeNote(ctx, folder, target, text, msg, MCP);
  } catch (e) {
    if (!(e instanceof BrainError) || e.status !== 409) throw e;
    target = `${DRAFT_DIR}/${date}-${slug}-${r.id.slice(2, 8)}.md`;
    await writeNote(ctx, folder, target, text, msg, MCP);
  }
  return target;
}

/** Ghi (hoặc tạo) ghi chú bản thảo theo dòng hiện tại. Trả lời nhắn cho bot khi không ghi được; không bao giờ ném. */
async function syncDraftNote(ctx: ServerContext, r: Row, bodyChanged: boolean): Promise<string | null> {
  const folder = r.folder_id || learnFolder(ctx);
  if (!folder) return 'Chưa chọn thư mục Kho kiến thức cho Học từ bài đăng (Marketing › Học từ bài đăng › Cài đặt): nội dung chỉ lưu trong AIOS, chưa có ghi chú bản thảo.';
  try {
    if (!r.note_path) {
      const p = await newDraftNote(ctx, folder, r);
      await ctx.db.prepare('UPDATE mkt_content SET folder_id = ?, note_path = ? WHERE id = ?').run(folder, p, r.id);
      r.folder_id = folder;
      r.note_path = p;
      return null;
    }
    const f = await readNote(ctx, folder, r.note_path, MCP);
    const keys = await draftKeys(ctx, r);
    let text = setKeys(f.content, keys); // undefined = xoá khoá đã bỏ
    if (bodyChanged) text = setBlock(text, BLOCK, safeBody(r.body.trim()) || '_Chưa có nội dung._');
    if (text !== f.content) await writeNote(ctx, folder, r.note_path, text, { expectHash: f.hash, message: `Nội dung: cập nhật ${r.id}` }, MCP);
    return null;
  } catch (e) {
    if (e instanceof BrainError && e.status === 404) {
      // chủ đã xoá/chuyển ghi chú: tạo lại
      await ctx.db.prepare('UPDATE mkt_content SET note_path = NULL WHERE id = ?').run(r.id);
      r.note_path = null;
      return await syncDraftNote(ctx, r, bodyChanged);
    }
    const m = e instanceof Error ? e.message : String(e);
    ctx.log(`mcp: ghi chú bản thảo ${r.id}: ${m}`);
    return `Không ghi được ghi chú bản thảo: ${m}`;
  }
}

// ── Ghép với bài đã đăng ──

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const likeEsc = (s: string) => s.replace(/[\\%_]/g, '\\$&');

interface PostRow { id: string; external_post_id: string | null; permalink: string | null; published_at: string | null; scheduled_at: string | null; status: string; text: string; channel_id: string }

async function findPostByExt(ctx: ServerContext, ext: string): Promise<PostRow | undefined> {
  const cands = [...new Set([ext, ext.split('_').pop() ?? ext])];
  for (const x of cands) {
    const p = (await ctx.db.prepare(
          "SELECT id, external_post_id, permalink, published_at, scheduled_at, status, text, channel_id FROM mkt_posts WHERE external_post_id = ? OR external_post_id LIKE ? ESCAPE '\\' OR id LIKE ? ESCAPE '\\' ORDER BY (external_post_id = ?) DESC LIMIT 1",
        ).get(x, `%\\_${likeEsc(x)}`, `%#${likeEsc(x)}`, x)) as PostRow | undefined;
    if (p) return p;
  }
  return undefined;
}

async function findPostByText(ctx: ServerContext, r: Row): Promise<PostRow | undefined> {
  const head = norm(r.body).slice(0, 80);
  if (head.length < 30) return undefined;
  const since = new Date(Date.parse(r.created_at) - 86_400_000).toISOString();
  const rows = (await ctx.db.prepare(
      'SELECT id, external_post_id, permalink, published_at, scheduled_at, status, text, channel_id FROM mkt_posts WHERE sort_at >= ? AND id NOT IN (SELECT post_id FROM mkt_content WHERE post_id IS NOT NULL)',
    ).all(since)) as PostRow[];
  const hits = rows.filter((p) => norm(p.text).startsWith(head));
  return hits.length === 1 ? hits[0] : undefined;
}

/** Điền khoá ý đồ còn trống vào ghi chú bai-dang của bài (nếu Học đã tạo). Khoá chủ đã gõ giữ nguyên. */
export async function patchPostNote(ctx: ServerContext, postId: string): Promise<boolean> {
  const at = await postNotePath(ctx, postId);
  const keys = await intentKeysForPost(ctx, postId);
  if (!at || !keys) return false;
  try {
    const f = await readNote(ctx, at.folder, at.path, LEARN);
    const data = parseNote(f.content).data;
    const empty = (k: string) => data[k] === undefined || data[k] === null || data[k] === '';
    const patch = Object.fromEntries(Object.entries(keys).filter(([k]) => empty(k)));
    if (!Object.keys(patch).length) return false;
    const text = setKeys(f.content, patch);
    if (text === f.content) return false;
    await writeNote(ctx, at.folder, at.path, text, { expectHash: f.hash, message: `Học: ý đồ nội dung cho bài ${postId}` }, LEARN);
    return true;
  } catch (e) {
    ctx.log(`mcp: chép ý đồ sang ghi chú bài ${postId}: ${e instanceof Error ? e.message : e}`);
    return false;
  }
}

async function linkRow(ctx: ServerContext, r: Row): Promise<boolean> {
  if (r.post_id) return false;
  const p = r.external_post_id ? await findPostByExt(ctx, r.external_post_id) : (r.status === 'published' || r.status === 'scheduled') ? await findPostByText(ctx, r) : undefined;
  if (!p) return false;
  const status = p.status === 'published' && ['draft', 'ready', 'scheduled'].includes(r.status) ? 'published' : r.status;
  await ctx.db.prepare(
        'UPDATE mkt_content SET post_id = ?, external_post_id = COALESCE(external_post_id, ?), permalink = COALESCE(permalink, ?), published_at = COALESCE(published_at, ?), scheduled_at = COALESCE(scheduled_at, ?), channel_id = COALESCE(channel_id, ?), status = ?, updated_at = ? WHERE id = ?',
      ).run(p.id, p.external_post_id, p.permalink, p.published_at, p.scheduled_at, p.channel_id, status, nowIso(), r.id);
  const fresh = (await rowOf(ctx, r.id))!;
  await syncDraftNote(ctx, fresh, false);
  await patchPostNote(ctx, p.id);
  return true;
}

/** Ghép mọi nội dung chưa có bài. Gọi định kỳ (sau khi Marketing đồng bộ bài từ Rocket). */
export async function linkPending(ctx: ServerContext): Promise<number> {
  const rows = (await ctx.db.prepare("SELECT * FROM mkt_content WHERE post_id IS NULL AND status != 'discarded' AND (external_post_id IS NOT NULL OR status IN ('published','scheduled')) AND created_at >= ?")
      .all(new Date(Date.now() - 120 * 86_400_000).toISOString())) as Row[];
  let n = 0;
  for (const r of rows) {
    try {
      if (await linkRow(ctx, r)) n++;
    } catch (e) {
      ctx.log(`mcp: ghép nội dung ${r.id}: ${e instanceof Error ? e.message : e}`);
    }
  }
  return n;
}

/** Khoá ý đồ cho ghi chú bai-dang của bài `postId` (mkt_posts.id); null khi bài không do Kho nội dung tạo. */
export async function intentKeysForPost(ctx: ServerContext, postId: string): Promise<Record<string, unknown> | null> {
  const r = (await ctx.db.prepare('SELECT * FROM mkt_content WHERE post_id = ? ORDER BY updated_at DESC LIMIT 1').get(postId)) as Row | undefined;
  if (!r) return null;
  return clean({
    ...await intentKeys(ctx, intentOf(r.intent_json)),
    noi_dung_id: r.id,
    ban_thao: r.note_path ? `[[${r.note_path.replace(/\.md$/, '')}]]` : undefined,
  });
}

// ── CRUD ──

export interface Saved { item: ContentItem; note: string | null }

export async function createContent(ctx: ServerContext, input: ContentCreateInput, createdBy: string): Promise<Saved> {
  const id = `c_${crypto.randomBytes(6).toString('hex')}`;
  const at = nowIso();
  const intent = normalizeIntent(input.intent);
  await ctx.db.prepare(
        'INSERT INTO mkt_content (id, title, body, status, intent_json, source_json, channels_json, assets_json, tags_json, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      ).run(id, input.title, input.body, input.status, JSON.stringify(intent), input.source ? JSON.stringify(input.source) : null,
        JSON.stringify(input.channels), JSON.stringify(input.assets), JSON.stringify(input.tags), createdBy.slice(0, 120), at, at);
  const r = (await rowOf(ctx, id))!;
  const note = await syncDraftNote(ctx, r, true);
  return { item: await toItem(ctx, (await rowOf(ctx, id))!), note };
}

/** `replaceIntent`: thay nguyên ý đồ (giao diện của chủ gửi đủ, trường bị xoá trắng thì vắng); mặc định gộp (bot chỉ gửi trường cần sửa). */
export async function updateContent(ctx: ServerContext, id: string, p: ContentUpdateInput, o: { replaceIntent?: boolean } = {}): Promise<Saved> {
  const r = await rowOf(ctx, id);
  if (!r) throw new ContentError(`Không có nội dung "${id}". Dùng content_list để xem id.`, 404);
  const set: Record<string, unknown> = {};
  if (p.title !== undefined) set.title = p.title;
  if (p.body !== undefined) set.body = p.body;
  if (p.intent !== undefined) {
    const merged = o.replaceIntent ? p.intent : { ...intentOf(r.intent_json), ...p.intent };
    set.intent_json = JSON.stringify(normalizeIntent(merged));
  }
  if (p.source !== undefined) set.source_json = p.source ? JSON.stringify(p.source) : null;
  if (p.channels !== undefined) set.channels_json = JSON.stringify(p.channels);
  if (p.assets !== undefined) set.assets_json = JSON.stringify(p.assets);
  if (p.tags !== undefined) set.tags_json = JSON.stringify(p.tags);
  if (p.status !== undefined) set.status = p.status;
  if (p.externalPostId !== undefined) set.external_post_id = p.externalPostId || null;
  if (p.permalink !== undefined) set.permalink = p.permalink || null;
  if (p.channelId !== undefined) set.channel_id = p.channelId || null;
  if (p.scheduledAt !== undefined) set.scheduled_at = p.scheduledAt || null;
  if (p.publishedAt !== undefined) set.published_at = p.publishedAt || null;
  if (p.externalPostId !== undefined && p.externalPostId !== r.external_post_id) set.post_id = null; // ghép lại theo mã mới
  const keys = Object.keys(set);
  if (keys.length) {
    set.updated_at = nowIso();
    const cols = Object.keys(set);
    await ctx.db.prepare(`UPDATE mkt_content SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map((c) => set[c]), id);
  }
  let fresh = (await rowOf(ctx, id))!;
  const note = await syncDraftNote(ctx, fresh, p.body !== undefined);
  await linkRow(ctx, fresh);
  fresh = (await rowOf(ctx, id))!;
  if (fresh.post_id && p.intent !== undefined) await patchPostNote(ctx, fresh.post_id);
  return { item: await toItem(ctx, fresh), note };
}

export async function getContent(ctx: ServerContext, id: string): Promise<ContentItem> {
  const r = await rowOf(ctx, id);
  if (!r) throw new ContentError(`Không có nội dung "${id}".`, 404);
  return await toItem(ctx, r);
}

export async function deleteContent(ctx: ServerContext, id: string): Promise<void> {
  const res = await ctx.db.prepare('DELETE FROM mkt_content WHERE id = ?').run(id);
  if (!res.changes) throw new ContentError(`Không có nội dung "${id}".`, 404);
}

export async function listContent(ctx: ServerContext, q: ContentListQuery): Promise<ContentItem[]> {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.status) { where.push('status = ?'); args.push(q.status); }
  if (q.scriptType) { where.push("json_extract(intent_json, '$.scriptType') = ?"); args.push(q.scriptType); }
  if (q.hookType) { where.push("json_extract(intent_json, '$.hookType') = ?"); args.push(q.hookType); }
  if (q.from) { where.push('COALESCE(published_at, scheduled_at) >= ?'); args.push(q.from); }
  if (q.to) { where.push('COALESCE(published_at, scheduled_at) < ?'); args.push(q.to); }
  if (q.q?.trim()) {
    where.push("(title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR json_extract(intent_json, '$.hook') LIKE ? ESCAPE '\\')");
    const like = `%${likeEsc(q.q.trim())}%`;
    args.push(like, like, like);
  }
  const rows = (await ctx.db.prepare(`SELECT * FROM mkt_content ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`).all(...args, q.limit)) as Row[];
  return await seqMap(rows, async (r) => await toItem(ctx, r));
}

export async function contentCounts(ctx: ServerContext): Promise<{ contents: number; published: number }> {
  const r = (await ctx.db.prepare("SELECT COUNT(*) AS n, SUM(status = 'published') AS p FROM mkt_content").get()) as { n: number; p: number | null };
  return { contents: r.n, published: r.p ?? 0 };
}
