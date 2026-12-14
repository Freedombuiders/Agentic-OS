// Đăng Reel / ảnh / story lên Instagram qua Composio của chủ (toolkit instagram, tài khoản nối ở AIOS › Cài đặt › Composio).
// Bot không cầm khoá Composio: bot gọi MCP aios instagram_post, server dùng khoá đã mã hoá. docs/INSTAGRAM.md
//
// Ba bước của Instagram, chạy nền vì video cần vài phút xử lý:
//   1. upload: file trên máy → kho file của Composio (Meta chỉ tải được link công khai, AIOS chạy ở 127.0.0.1).
//   2. container: INSTAGRAM_POST_IG_USER_MEDIA tạo bản nháp (chưa ai thấy).
//   3. publish: INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH chờ Instagram xử lý xong rồi đăng. Một container chỉ đăng được
//      một lần, nên thử lại bước này không sinh bài trùng.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import type { ServerContext } from '../../context.js';
import { ComposioError, type ComposioClient } from '../../composio/client.js';
import { getComposioService } from '../../composio/service.js';
import { updateContent } from '../../mcp/content.js';
import { setPublication } from '../../kane/jobs.js';
import { seqMap } from "../../lib/seq.js";

export class InstagramError extends Error {}

export const IG_CAPTION_MAX = 2200;
export const IG_HASHTAG_MAX = 30;
export const IG_MENTION_MAX = 20;
export const IG_KINDS = ['reel', 'image', 'story'] as const;
export type IgKind = (typeof IG_KINDS)[number];

const VIDEO_MIME: Record<string, string> = { '.mp4': 'video/mp4', '.mov': 'video/quicktime' };
const IMAGE_MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const MAX_VIDEO_BYTES = 1024 ** 3; // Reels tối đa 1 GB
const MAX_IMAGE_BYTES = 8 * 1024 ** 2; // ảnh tối đa 8 MB
const CREATE = 'INSTAGRAM_POST_IG_USER_MEDIA';
const PUBLISH = 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH';
const MEDIA_FIELDS = 'id,permalink,timestamp,caption,media_type,media_product_type,thumbnail_url';
const PUBLISH_TRIES = 4;
const DUP_WINDOW_MS = 24 * 3_600_000;

export interface IgAccount {
  igUserId: string;
  channelId: string;
  username: string | null;
  name: string;
  connectedAccountId: string;
  /** Trạng thái kết nối trên Composio (ACTIVE, EXPIRED…); null khi không hỏi được. */
  status: string | null;
}

export interface IgPost {
  id: string; status: 'running' | 'posted' | 'failed'; step: string | null;
  igUserId: string; username: string | null; kind: IgKind; filePath: string | null; mediaUrl: string | null; caption: string;
  containerId: string | null; mediaId: string | null; permalink: string | null; error: string | null; warnings: string[];
  contentId: string | null; kaneJobId: string | null; source: string; createdAt: string; finishedAt: string | null;
}

/** Thay được trong test. Mặc định lấy client + user_id từ Composio của AIOS. */
export interface InstagramDeps {
  client?: ComposioClient | null;
  userIdOf?: (connectedAccountId: string) => Promise<string | undefined>;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  /** Thời gian chờ bước publish xong trước khi trả về "đang đăng" (mặc định 100 giây, dưới hạn chờ của MCP). */
  waitMs?: number;
  /** Nghỉ giữa các lần thử publish khi Instagram chưa xử lý xong video. */
  retryDelayMs?: number;
}

const realSleep = (ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); });

function resolve(ctx: ServerContext, deps: InstagramDeps) {
  const svc = getComposioService(ctx);
  const client = deps.client !== undefined ? deps.client : svc.client();
  if (!client) throw new InstagramError('Chưa nhập API key Composio ở AIOS › Cài đặt › Composio, nên chưa đăng Instagram được.');
  const userIdOf = deps.userIdOf ?? ((id: string) => svc.accountUserId(client, id));
  return { client, userIdOf, now: deps.now ?? (() => new Date()), sleep: deps.sleep ?? realSleep };
}

// ── Tài khoản ──────────────────────────────────────────────────────────────

/** Tài khoản Instagram AIOS đã đồng bộ (mkt_ig_accounts), kèm trạng thái kết nối hiện tại trên Composio. */
export async function listAccounts(ctx: ServerContext, deps: InstagramDeps = {}): Promise<{ accounts: IgAccount[]; errors: string[] }> {
  const rows = (await ctx.db.prepare(
      `SELECT a.ig_user_id, a.connected_account_id, a.username, c.name
       FROM mkt_ig_accounts a LEFT JOIN mkt_channels c ON c.id = 'instagram:' || a.ig_user_id
      WHERE a.connected_account_id IS NOT NULL ORDER BY a.username`,
    ).all()) as { ig_user_id: string; connected_account_id: string; username: string | null; name: string | null }[];
  const errors: string[] = [];
  const live = new Map<string, string>();
  let liveOk = false;
  try {
    const { client } = resolve(ctx, deps);
    for (const a of await client.listConnectedAccounts(['instagram'])) live.set(String(a.id), String(a.status ?? 'UNKNOWN').toUpperCase());
    liveOk = true;
  } catch (e) { errors.push(e instanceof Error ? e.message : String(e)); }
  return {
    accounts: rows.map((r) => ({
      igUserId: r.ig_user_id, channelId: `instagram:${r.ig_user_id}`, username: r.username,
      name: r.name || (r.username ? `@${r.username}` : r.ig_user_id), connectedAccountId: r.connected_account_id,
      status: liveOk ? (live.get(r.connected_account_id) ?? 'MISSING') : null,
    })),
    errors,
  };
}

const NO_ACCOUNT = 'Chưa có tài khoản Instagram nào trong AIOS. Chủ nối Instagram (tài khoản Business/Creator) ở AIOS › Cài đặt › Composio rồi bấm đồng bộ ở Social.';

/** Chọn tài khoản theo channelId "instagram:<id>", ig user id, @username hoặc ca_…; bỏ trống khi chỉ có một tài khoản. */
export function pickAccount(accounts: IgAccount[], ref?: string): IgAccount {
  if (!accounts.length) throw new InstagramError(NO_ACCOUNT);
  const list = accounts.map((a) => `${a.channelId} (@${a.username ?? '?'})`).join(', ');
  let acc: IgAccount | undefined;
  if (ref) {
    const k = ref.trim().replace(/^@/, '').toLowerCase();
    acc = accounts.find((a) => [a.channelId, a.igUserId, a.connectedAccountId, a.username ?? ''].some((v) => v.toLowerCase() === k));
    if (!acc) throw new InstagramError(`Không có tài khoản Instagram "${ref}". Đang có: ${list}.`);
  } else {
    const active = accounts.filter((a) => a.status === null || a.status === 'ACTIVE');
    if (active.length !== 1) throw new InstagramError(`Có ${active.length} tài khoản Instagram, hỏi chủ đăng lên tài khoản nào rồi truyền account. Đang có: ${list}.`);
    acc = active[0]!;
  }
  if (acc.status !== null && acc.status !== 'ACTIVE') {
    throw new InstagramError(`Kết nối Composio của @${acc.username ?? acc.igUserId} đang ${acc.status}. Chủ nối lại Instagram ở AIOS › Cài đặt › Composio.`);
  }
  return acc;
}

// ── Kiểm tra đầu vào ───────────────────────────────────────────────────────

export function checkCaption(caption: string): string | null {
  if (caption.length > IG_CAPTION_MAX) return `Caption dài ${caption.length} ký tự, Instagram cho tối đa ${IG_CAPTION_MAX}.`;
  const tags = caption.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0;
  if (tags > IG_HASHTAG_MAX) return `Caption có ${tags} hashtag, Instagram cho tối đa ${IG_HASHTAG_MAX}.`;
  const mentions = caption.match(/(^|\s)@[\w.]+/g)?.length ?? 0;
  if (mentions > IG_MENTION_MAX) return `Caption nhắc ${mentions} tài khoản, Instagram cho tối đa ${IG_MENTION_MAX}.`;
  return null;
}

interface Media { kind: IgKind; video: boolean; file?: { path: string; name: string; mimetype: string; size: number; mtimeMs: number }; url?: string }

function checkMedia(input: { file?: string; url?: string; kind?: IgKind }): Media {
  if (!!input.file === !!input.url) throw new InstagramError('Truyền đúng một trong hai: file (đường dẫn tuyệt đối trên máy) hoặc url (link công khai tới file .mp4/.jpg).');
  let ext: string;
  let file: Media['file'];
  if (input.file) {
    if (!path.isAbsolute(input.file)) throw new InstagramError('file phải là đường dẫn tuyệt đối trên máy chạy AIOS.');
    let st: fs.Stats;
    try { st = fs.statSync(input.file); } catch { throw new InstagramError(`Không thấy file ${input.file}.`); }
    if (!st.isFile()) throw new InstagramError(`${input.file} không phải file.`);
    ext = path.extname(input.file).toLowerCase();
    const mimetype = VIDEO_MIME[ext] ?? IMAGE_MIME[ext];
    if (!mimetype) throw new InstagramError('Instagram chỉ nhận video .mp4/.mov hoặc ảnh .jpg/.jpeg. Ảnh PNG thì đổi sang JPG trước.');
    const max = VIDEO_MIME[ext] ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (st.size > max) throw new InstagramError(`File ${Math.round(st.size / 1024 ** 2)} MB, quá giới hạn ${Math.round(max / 1024 ** 2)} MB của Instagram.`);
    if (st.size === 0) throw new InstagramError('File rỗng.');
    file = { path: input.file, name: path.basename(input.file), mimetype, size: st.size, mtimeMs: st.mtimeMs };
  } else {
    let u: URL;
    try { u = new URL(input.url!); } catch { throw new InstagramError('url không hợp lệ.'); }
    if (u.protocol !== 'https:') throw new InstagramError('url phải là https:// công khai (Meta tải về), không dùng 127.0.0.1/localhost.');
    if (/^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0)/.test(u.hostname)) throw new InstagramError('url trỏ vào máy nội bộ, Meta không tải được. Truyền file thay vì url.');
    ext = path.extname(u.pathname).toLowerCase();
  }
  const video = ext in VIDEO_MIME || (!input.file && input.kind === 'reel');
  const kind: IgKind = input.kind ?? (video ? 'reel' : 'image');
  if (kind === 'reel' && !video) throw new InstagramError('Reel cần video .mp4/.mov.');
  if (kind === 'image' && video) throw new InstagramError('Bài ảnh cần file .jpg; video thì dùng kind "reel".');
  return { kind, video, file, url: input.url };
}

// ── Lưu trữ ────────────────────────────────────────────────────────────────

function rowOut(r: Record<string, unknown>): IgPost {
  let warnings: string[] = [];
  try { warnings = r.warnings ? JSON.parse(String(r.warnings)) : []; } catch { /* bỏ */ }
  return {
    id: String(r.id), status: r.status as IgPost['status'], step: (r.step as string | null) ?? null,
    igUserId: String(r.ig_user_id), username: (r.username as string | null) ?? null, kind: r.kind as IgKind,
    filePath: (r.file_path as string | null) ?? null, mediaUrl: (r.media_url as string | null) ?? null, caption: String(r.caption),
    containerId: (r.container_id as string | null) ?? null, mediaId: (r.media_id as string | null) ?? null, permalink: (r.permalink as string | null) ?? null,
    error: (r.error as string | null) ?? null, warnings, contentId: (r.content_id as string | null) ?? null, kaneJobId: (r.kane_job_id as string | null) ?? null,
    source: String(r.source), createdAt: String(r.created_at), finishedAt: (r.finished_at as string | null) ?? null,
  };
}

/** Lần đăng đang chạy trong tiến trình này (để biết dòng "running" nào bị bỏ dở do server khởi động lại). */
const inflight = new WeakMap<ServerContext, Map<string, Promise<void>>>();
const flights = (ctx: ServerContext) => { let m = inflight.get(ctx); if (!m) { m = new Map(); inflight.set(ctx, m); } return m; };

const STALE = 'Server AIOS khởi động lại khi đang đăng. Mở Instagram kiểm tra bài đã lên chưa trước khi đăng lại.';

export async function getPost(ctx: ServerContext, id: string): Promise<IgPost | null> {
  const r = (await ctx.db.prepare('SELECT * FROM instagram_posts WHERE id = ?').get(id)) as Record<string, unknown> | undefined;
  if (!r) return null;
  if (r.status === 'running' && !flights(ctx).has(id)) {
    await ctx.db.prepare("UPDATE instagram_posts SET status = 'failed', error = ?, finished_at = ? WHERE id = ? AND status = 'running'").run(STALE, new Date().toISOString(), id);
    return await getPost(ctx, id);
  }
  return rowOut(r);
}

export async function listPosts(ctx: ServerContext, limit = 20): Promise<IgPost[]> {
  const ids = (await ctx.db.prepare('SELECT id FROM instagram_posts ORDER BY created_at DESC LIMIT ?').all(limit)) as { id: string }[];
  return (await seqMap(ids, async (x) => (await getPost(ctx, x.id))!)).filter(Boolean);
}

/** Chờ lần đăng xong tối đa ms rồi trả trạng thái hiện tại. */
export async function waitPost(ctx: ServerContext, id: string, ms: number): Promise<IgPost | null> {
  const p = flights(ctx).get(id);
  if (p) await Promise.race([p, realSleep(ms)]);
  return await getPost(ctx, id);
}

// ── Đăng ───────────────────────────────────────────────────────────────────

export interface PublishInput {
  account?: string;
  file?: string;
  url?: string;
  caption: string;
  kind?: IgKind;
  shareToFeed?: boolean;
  coverUrl?: string;
  thumbOffsetMs?: number;
  contentId?: string;
  kaneJobId?: string;
}

export type PublishResult =
  | { ok: true; post: IgPost; duplicate?: boolean }
  | { ok: false; error: string };

const strOf = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
/** id trong phản hồi Composio: d.id, d.data.id, d.response_data.id. */
export function idOf(d: unknown): string | null {
  const x = d as Record<string, any> | null;
  return strOf(x?.id) ?? strOf(x?.data?.id) ?? strOf(x?.response_data?.id) ?? strOf(x?.data?.data?.id) ?? null;
}
const sameCaption = (a: string, b: string) => a.replace(/\r\n/g, '\n').trim() === b.replace(/\r\n/g, '\n').trim();

export async function startPublish(ctx: ServerContext, input: PublishInput, source: 'bot' | 'owner', deps: InstagramDeps = {}): Promise<PublishResult> {
  const caption = input.caption.trim();
  try {
    const bad = checkCaption(caption);
    if (bad) return { ok: false, error: bad };
    const media = checkMedia(input);
    if (media.kind !== 'story' && !caption) return { ok: false, error: 'Thiếu caption.' };
    const { now } = resolve(ctx, deps);
    const { accounts, errors } = await listAccounts(ctx, deps);
    if (!accounts.length && errors.length) return { ok: false, error: `Không đọc được tài khoản Instagram: ${errors[0]}` };
    const acc = pickAccount(accounts, input.account);

    const src = media.file ? `file:${fs.realpathSync(media.file.path)}:${media.file.size}:${Math.round(media.file.mtimeMs)}` : `url:${media.url}`;
    const fingerprint = createHash('sha256').update([acc.igUserId, media.kind, src, caption].join('\n')).digest('hex');

    // Bot gọi lại cùng bài: trả lần đăng đang chạy hoặc đã lên trong 24 giờ, không đăng lần hai.
    const since = new Date(now().getTime() - DUP_WINDOW_MS).toISOString();
    const prev = (await ctx.db.prepare("SELECT id FROM instagram_posts WHERE fingerprint = ? AND created_at >= ? AND status IN ('running', 'posted') ORDER BY created_at DESC LIMIT 1")
          .get(fingerprint, since)) as { id: string } | undefined;
    if (prev) {
      const p = await getPost(ctx, prev.id);
      if (p && p.status !== 'failed') return { ok: true, post: p, duplicate: true };
    }

    const id = `igp_${randomBytes(6).toString('hex')}`;
    await ctx.db.prepare(
            `INSERT INTO instagram_posts (id, status, step, ig_user_id, username, composio_account_id, kind, file_path, media_url, caption, share_to_feed, fingerprint,
         content_id, kane_job_id, source, created_at) VALUES (?, 'running', 'upload', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(id, acc.igUserId, acc.username, acc.connectedAccountId, media.kind, media.file?.path ?? null, media.url ?? null, caption,
            media.kind === 'reel' ? (input.shareToFeed === false ? 0 : 1) : null, fingerprint, input.contentId ?? null, input.kaneJobId ?? null, source, now().toISOString());
    ctx.log(`instagram: bắt đầu đăng ${id} (${media.kind}, @${acc.username ?? acc.igUserId}, ${source})`);

    const job = runPost(ctx, id, acc, media, input, deps).finally(() => flights(ctx).delete(id));
    flights(ctx).set(id, job);
    await Promise.race([job, realSleep(deps.waitMs ?? 100_000)]);
    return { ok: true, post: (await getPost(ctx, id))! };
  } catch (e) {
    if (e instanceof InstagramError || e instanceof ComposioError) return { ok: false, error: e.message };
    throw e;
  }
}

async function runPost(ctx: ServerContext, id: string, acc: IgAccount, media: Media, input: PublishInput, deps: InstagramDeps): Promise<void> {
  const warnings: string[] = [];
  const set = async (f: Record<string, unknown>) => {
    const keys = Object.keys(f);
    await ctx.db.prepare(`UPDATE instagram_posts SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => f[k]), id);
  };
  let step = 'upload';
  let client: ComposioClient; let userIdOf: (id: string) => Promise<string | undefined>; let now: () => Date; let sleep: (ms: number) => Promise<void>;
  try {
    ({ client, userIdOf, now, sleep } = resolve(ctx, deps));
  } catch (e) {
    await set({ status: 'failed', error: (e as Error).message, finished_at: new Date().toISOString() });
    return;
  }
  const createdAt = ((await ctx.db.prepare('SELECT created_at FROM instagram_posts WHERE id = ?').get(id)) as { created_at: string }).created_at;
  const kane = async (p: Parameters<typeof setPublication>[3]) => {
    if (!input.kaneJobId) return;
    try { await setPublication(ctx, input.kaneJobId, 'instagram', p, true); } catch (e) { warnings.push(`Không ghi được vào việc Kane ${input.kaneJobId}: ${(e as Error).message}`); }
  };

  try {
    const userId = await userIdOf(acc.connectedAccountId);
    const exec = (slug: string, args: Record<string, unknown>, timeoutMs?: number) =>
      client.execute(slug, args, { connectedAccountId: acc.connectedAccountId, userId, timeoutMs });

    // 1. Đưa file lên Composio.
    const args: Record<string, unknown> = { ig_user_id: 'me' };
    if (media.file) {
      const bytes = await fs.promises.readFile(media.file.path);
      const ref = await client.uploadFile({ toolkit: 'instagram', tool: CREATE, name: media.file.name, mimetype: media.file.mimetype, bytes });
      args[media.video ? 'video_file' : 'image_file'] = ref;
    } else {
      args[media.video ? 'video_url' : 'image_url'] = media.url;
    }

    // 2. Tạo container.
    step = 'container'; await set({ step });
    if (media.kind === 'reel') {
      args.media_type = 'REELS';
      args.share_to_feed = input.shareToFeed !== false;
      if (input.coverUrl) args.cover_url = input.coverUrl;
      if (input.thumbOffsetMs !== undefined) args.thumb_offset = input.thumbOffsetMs;
    } else if (media.kind === 'story') args.media_type = 'STORIES';
    if (media.kind !== 'story') args.caption = input.caption.trim();
    const containerId = idOf(await exec(CREATE, args, 180_000));
    if (!containerId) throw new InstagramError('Composio tạo container nhưng không trả mã container.');
    step = 'publish'; await set({ step, container_id: containerId });

    // 3. Đăng. Tool tự chờ container FINISHED (tối đa max_wait_seconds); video lâu hơn thì thử lại với cùng container.
    let mediaId: string | null = null;
    let lastErr: unknown = null;
    for (let i = 0; i < PUBLISH_TRIES && !mediaId; i++) {
      if (i) await sleep(deps.retryDelayMs ?? 15_000);
      try {
        mediaId = idOf(await exec(PUBLISH, { ig_user_id: 'me', creation_id: containerId, max_wait_seconds: media.video ? 240 : 60, poll_interval_seconds: 5 }, 300_000));
        if (!mediaId) lastErr = new InstagramError('Composio báo đăng xong nhưng không trả mã bài.');
      } catch (e) {
        lastErr = e;
        const msg = (e as Error).message;
        // Container hỏng (video sai định dạng, quá dài…) thì thử lại vô ích.
        if (e instanceof ComposioError && e.kind === 'auth') break;
        if (/status_code[^A-Z]*ERROR|EXPIRED|invalid (video|image)|unsupported|aspect ratio|duration/i.test(msg)) break;
      }
      if (!mediaId) {
        // Lần gọi trước có thể đã đăng dù báo lỗi (mạng ngắt giữa chừng): tìm bài mới nhất trùng caption trước khi thử lại.
        mediaId = await findRecent(exec, createdAt, input.caption.trim(), media.kind);
        if (mediaId) warnings.push('Composio báo lỗi khi đăng nhưng bài đã lên Instagram; AIOS ghép theo caption.');
      }
    }
    if (!mediaId) throw lastErr ?? new InstagramError('Đăng không thành công.');

    // 4. Đọc lại bài để lấy link và kiểm caption.
    step = 'done';
    let info: any = null;
    try { info = await exec('INSTAGRAM_GET_IG_MEDIA', { ig_media_id: mediaId, fields: MEDIA_FIELDS }); } catch (e) { warnings.push(`Đã đăng nhưng không đọc lại được bài: ${(e as Error).message}`); }
    const m = info?.data && !info.id ? info.data : info;
    const permalink = strOf(m?.permalink);
    const postedAt = strOf(m?.timestamp) ? new Date(String(m.timestamp)).toISOString() : now().toISOString();
    if (media.kind !== 'story' && typeof m?.caption === 'string' && !sameCaption(m.caption, input.caption)) {
      warnings.push('Caption trên Instagram khác bản đã gửi (có thể bị cắt hoặc đổi ký tự). Mở bài kiểm tra; Instagram không cho sửa caption qua API.');
    }
    await set({ status: 'posted', step, media_id: mediaId, permalink, finished_at: now().toISOString(), error: null });
    ctx.log(`instagram: đã đăng ${id} → ${mediaId}`);

    // Hiện ngay ở Social; lượt đồng bộ sau bổ sung ảnh + số đo.
    try {
      const cid = `instagram:${acc.igUserId}`;
      const cap = input.caption.trim();
      await ctx.db.prepare(
                `INSERT OR IGNORE INTO mkt_posts (id, channel_id, channel_name, platform, source, status, post_type, text, title, permalink, published_at, external_post_id, sort_at, media_count)
         VALUES (?, ?, ?, 'instagram', 'page', 'published', ?, ?, ?, ?, ?, ?, ?, 1)`,
              ).run(`${cid}#${mediaId}`, cid, acc.name, media.kind === 'reel' ? 'reel' : media.kind === 'image' ? 'photo' : 'story', cap,
                cap.split('\n').find((l) => l.trim())?.trim().slice(0, 120) || null, permalink, postedAt, mediaId, postedAt);
    } catch (e) { warnings.push(`Không ghi được vào Social: ${(e as Error).message}`); }

    if (input.contentId) {
      try { await updateContent(ctx, input.contentId, { status: 'published', externalPostId: mediaId, ...(permalink ? { permalink } : {}), channelId: `instagram:${acc.igUserId}`, publishedAt: postedAt }); }
      catch (e) { warnings.push(`Không cập nhật được nội dung ${input.contentId}: ${(e as Error).message}`); }
    }
    await kane({ status: 'posted', url: permalink ?? `https://www.instagram.com/${acc.username ?? ''}/`, account: acc.username ? `@${acc.username}` : acc.name, postedAt });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const where = step === 'upload' ? 'tải file lên' : step === 'container' ? 'tạo bản nháp' : 'đăng';
    const unsure = step === 'publish' ? ' Có thể bài vẫn lên sau ít phút: mở Instagram kiểm tra trước khi đăng lại.' : '';
    const error = `Lỗi ở bước ${where}: ${msg}${unsure}`.slice(0, 1000);
    await set({ status: 'failed', error, finished_at: new Date().toISOString() });
    await kane({ status: 'failed', error: error.slice(0, 500) });
    ctx.log(`instagram: đăng ${id} lỗi (${msg})`);
  } finally {
    await set({ warnings: warnings.length ? JSON.stringify(warnings) : null });
  }
}

/** Bài mới nhất của tài khoản đăng sau `since` có caption trùng (reel/ảnh); null nếu không có hoặc không đọc được. */
async function findRecent(exec: (slug: string, args: Record<string, unknown>) => Promise<unknown>, since: string, caption: string, kind: IgKind): Promise<string | null> {
  if (kind === 'story' || !caption) return null;
  try {
    const d: any = await exec('INSTAGRAM_GET_IG_USER_MEDIA', { ig_user_id: 'me', limit: 5, fields: 'id,caption,timestamp' });
    const items: any[] = [d, d?.data, d?.data?.data, d?.response_data].find(Array.isArray) ?? [];
    const t0 = Date.parse(since) - 60_000;
    const hit = items.find((m) => Date.parse(m?.timestamp ?? '') >= t0 && typeof m?.caption === 'string' && sameCaption(m.caption, caption));
    return hit?.id ? String(hit.id) : null;
  } catch { return null; }
}
