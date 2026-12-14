// Đồng bộ: các bài Facebook đã đăng (mkt_posts, do marketing đồng bộ từ Rocket AI) thành ghi chú `bai-dang`.
// Ghi chú dựng từ dòng hiện tại + số đo Rocket, nên chạy lại hay dừng giữa chừng không tạo bản thứ hai.
import type { Principal } from '../brain/notes.js';
import { writeNote } from '../brain/notes.js';
import { BrainError } from '../brain/errors.js';
import { listNotes, readNoteFile } from './notes.js';
import { folderState, type Env, type FolderState } from './env.js';
import { BLOCK_NAME, NOTE_DIR, blockMarkdown, initialBody, milestoneFor, initialData, measuredMilestones, mergeSoDo, notePath, VIDEO_FORMATS, FORMAT_TO_DINH_DANG, type LearnPost, type SoDoEntry } from './format.js';
import { buildNote, setBlock, setKeys } from './fm.js';
import { snapshotFor, type Candidate, type MetricsSource, type PostMetrics } from './metrics.js';
import { intentKeysForPost } from '../mcp/content.js';

export const SYSTEM: Principal = { kind: 'system', id: 'learn' };
const WINDOW_DAYS = 90;

export interface SyncResult {
  status: FolderState;
  created: number;
  updated: number;
  /** số bài có số đo ở một mốc trong lượt này */
  measured: number;
  posts: number;
  error?: string;
}

interface PostRow {
  id: string; text: string; permalink: string | null; published_at: string; external_post_id: string | null; post_type: string | null; inbox_id: string | null;
}

const lookup = (m: Map<string, PostMetrics>, ext: string | null): PostMetrics | undefined => {
  if (!ext) return undefined;
  return m.get(ext) ?? m.get(ext.split('_').pop() ?? ext);
};

/** Mọi bài đã đăng của kênh Facebook trong 90 ngày. */
export async function publishedPosts(env: Env, metrics: Map<string, PostMetrics>): Promise<Array<{ post: LearnPost; m: PostMetrics | undefined; inboxId: string | null }>> {
  const from = new Date((env.now() - WINDOW_DAYS * 86400) * 1000).toISOString();
  const rows = (await env.ctx.db.prepare(
      "SELECT p.id, p.text, p.permalink, p.published_at, p.external_post_id, p.post_type, c.inbox_id FROM mkt_posts p LEFT JOIN mkt_channels c ON c.id = p.channel_id WHERE p.platform = 'facebook' AND p.status = 'published' AND p.published_at IS NOT NULL AND p.published_at >= ? ORDER BY p.published_at",
    ).all(from)) as PostRow[];
  return rows.flatMap((r) => {
    const t = Date.parse(r.published_at);
    if (!Number.isFinite(t)) return [];
    const m = lookup(metrics, r.external_post_id);
    const fmt = m?.format ?? (r.post_type ? formatFromPostType(r.post_type) : undefined);
    return [{
      inboxId: r.inbox_id,
      post: {
        id: r.id, text: r.text, publishedAt: Math.floor(t / 1000),
        ...(r.external_post_id ? { fbPostId: r.external_post_id } : {}),
        ...(r.permalink ? { permalink: r.permalink } : {}),
        ...(fmt ? { format: fmt } : {}),
        ...(m?.videoLengthS ? { videoLengthS: m.videoLengthS } : {}),
      },
      m,
    }];
  });
}

function formatFromPostType(t: string): string | undefined {
  const x = t.toLowerCase();
  if (x.includes('reel')) return 'reel';
  if (x.includes('video')) return 'video';
  if (x.includes('album')) return 'album';
  if (x.includes('photo') || x.includes('image')) return 'photo';
  if (x.includes('link')) return 'link';
  if (x.includes('text') || x.includes('status')) return 'text';
  return undefined;
}

/** Ý đồ lúc tạo (Kho nội dung, MCP "aios") của bài; lỗi không được làm hỏng lượt đồng bộ. */
async function intentOf(env: Env, postId: string): Promise<Record<string, unknown>> {
  try {
    return await intentKeysForPost(env.ctx, postId) ?? {};
  } catch {
    return {};
  }
}

export async function syncPostNotes(env: Env, source: MetricsSource): Promise<SyncResult> {
  const status = folderState(env);
  const res: SyncResult = { status, created: 0, updated: 0, measured: 0, posts: 0 };
  if (status !== 'ok') return res; // chưa chọn thư mục / thư mục mất: không đọc, không ghi
  const folder = env.folder();
  const tz = env.tz();
  const nowSec = env.now();
  let metrics = new Map<string, PostMetrics>();
  const db = env.ctx.db;
  // Chỉ hỏi Rocket những bài đang ở một mốc mà ghi chú chưa có số đo (mốc đầu tiên ghi, không ghi đè).
  const haveMoc = new Map((await listNotes(env.ctx, folder, NOTE_DIR, 'bai-dang')).map((n) => [String(n.data.id ?? ''), new Set((Array.isArray(n.data.so_do) ? (n.data.so_do as SoDoEntry[]) : []).map((e) => e?.moc))]));
  const cands: Candidate[] = (await publishedPosts(env, new Map())).flatMap((x) => {
    const moc = milestoneFor((nowSec - x.post.publishedAt) / 3600);
    if (!moc || !x.post.fbPostId || !x.inboxId || haveMoc.get(x.post.id)?.has(moc)) return [];
    return [{ extId: x.post.fbPostId, inboxId: x.inboxId, publishedAt: x.post.publishedAt }];
  });
  try { if (cands.length) metrics = await source(cands); } catch (e) { res.error = `Không đọc được số đo từ Rocket AI: ${(e as Error).message}`; }

  const items = await publishedPosts(env, metrics);
  res.posts = items.length;
  const index = new Map(((await db.prepare('SELECT post_id, rel_path FROM learn_post_index WHERE folder_id = ?').all(folder)) as { post_id: string; rel_path: string }[]).map((r) => [r.post_id, r.rel_path]));
  const byId = new Map((await listNotes(env.ctx, folder, NOTE_DIR, 'bai-dang')).map((n) => [String(n.data.id ?? ''), n.relPath]));
  const remember = db.prepare('INSERT OR REPLACE INTO learn_post_index (folder_id, post_id, rel_path, created_at) VALUES (?,?,?,?)');

  for (const { post, m } of items) {
    try {
      const snap = snapshotFor(m, post.publishedAt, nowSec);
      let path = index.get(post.id);
      let note = path ? await readNoteFile(env.ctx, folder, path) : null;
      if (!note) { // chủ đổi tên hay chuyển chỗ: tìm theo id trước khi tạo mới
        const found = byId.get(post.id);
        if (found) { path = found; note = await readNoteFile(env.ctx, folder, found); }
      }
      if (!note) {
        const data = { ...initialData(post, tz, snap ? [snap] : []), ...await intentOf(env, post.id) };
        const body = initialBody(post, mergeSoDo([], snap ? [snap] : [], tz));
        let target = notePath(post, tz);
        const text = buildNote(data, body);
        try {
          await writeNote(env.ctx, folder, target, text, { message: `Học: ghi chú bài ${post.id}` }, SYSTEM);
        } catch (e) {
          if (!(e instanceof BrainError) || e.status !== 409) throw e;
          target = notePath(post, tz, true); // tên đã bị bài khác dùng
          await writeNote(env.ctx, folder, target, text, { message: `Học: ghi chú bài ${post.id}` }, SYSTEM);
        }
        await remember.run(folder, post.id, target, nowSec);
        res.created++;
        if (snap) res.measured++;
        continue;
      }
      await remember.run(folder, post.id, path!, nowSec);
      // Chỉ cập nhật khoá máy quản lý + điền khoá còn trống; chữ của chủ giữ nguyên.
      const patch: Record<string, unknown> = {};
      const have = Array.isArray(note.data.so_do) ? (note.data.so_do as SoDoEntry[]) : [];
      let soDo = have;
      if (snap && !have.some((e) => e?.moc === snap.milestone)) { // mốc đầu tiên ghi, không ghi đè về sau
        soDo = mergeSoDo(have, [snap], tz);
        patch.so_do = soDo;
        patch.moc_da_do = measuredMilestones(soDo);
        res.measured++;
      }
      const empty = (k: string) => note!.data[k] === undefined || note!.data[k] === null || note!.data[k] === '';
      if (empty('ma_bai') && post.fbPostId) patch.ma_bai = post.fbPostId;
      if (empty('link') && post.permalink) patch.link = post.permalink;
      for (const [k, v] of Object.entries(await intentOf(env, post.id))) if (empty(k)) patch[k] = v;
      const dd = (note.data.dinh_dang as string | undefined) ?? (post.format ? FORMAT_TO_DINH_DANG[post.format] : undefined);
      if (empty('do_dai') && post.videoLengthS && dd && VIDEO_FORMATS.has(dd)) patch.do_dai = Math.round(post.videoLengthS);
      if (!Object.keys(patch).length) continue;
      let text = setKeys(note.text, patch);
      if (patch.so_do) text = setBlock(text, BLOCK_NAME, blockMarkdown(soDo));
      if (text === note.text) continue;
      await writeNote(env.ctx, folder, path!, text, { expectHash: note.hash, message: `Học: số đo bài ${post.id}` }, SYSTEM);
      res.updated++;
    } catch (e) {
      env.ctx.log(`learn: bài ${post.id}: ${(e as Error).message}`);
    }
  }
  return res;
}
