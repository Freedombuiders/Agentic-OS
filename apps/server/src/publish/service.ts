// Cổng đăng bài theo brand (docs/BRAND-PUBLISHING.md).
// Bot → MCP "aios" brand_publish → AIOS kiểm: kênh thuộc brand, việc đã duyệt, đường đăng → AIOS tự gọi Rocket AI / Composio.
// Bot không giữ token, không chọn Page/socialAccountId: AIOS tra theo brand → kênh. Mỗi lần đăng ghi một dòng publish_requests.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  type BrandPublishInput, type BrandPublishResult, type BrandPublishTargets, type MarketingBrand, type PublishRequest,
  type PublishRoute, type PublishStatus, type PublishTarget,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { kanePostBlocker } from '../channels/approval.js';
import { getProfile, safeCatalog } from '../channels/profiles.js';
import { getComposioService } from '../composio/service.js';
import { getJob, setPublication } from '../kane/jobs.js';
import { updateContent } from '../mcp/content.js';
import { getPost as getIgPost, startPublish as startIgPublish, type PublishInput as IgInput, type PublishResult as IgResult } from '../marketing/instagram/publish.js';
import type { RocketClient } from '../marketing/rocket.js';
import { getMarketingService } from '../marketing/service.js';
import { arr } from '../marketing/util.js';
import { expandHome, mediaOf } from './assets.js';
import { seqMap } from "../lib/seq.js";
import { getVideo, recordPublished } from "../video-library/service.js";

export class PublishError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 409 | 502 = 400) { super(message); }
}

export interface PublishDeps {
  rocket?: RocketClient | null;
  fetch?: typeof fetch;
  instagram?: (input: IgInput, by: 'bot' | 'owner') => Promise<IgResult>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
}

interface ChannelRow {
  id: string; platform: string; name: string; url: string | null; social_account_id: string | null;
  can_publish: number; status: string; enabled: number;
}

const MIME: Record<string, string> = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif' };
const MAX_VIDEO = 200 * 1024 * 1024;
const MAX_IMAGE = 25 * 1024 * 1024;

const realSleep = (ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); });
const nowIso = (deps: PublishDeps) => (deps.now?.() ?? new Date()).toISOString();

// ── Brand & kênh ────────────────────────────────────────────────────────────

export async function needBrand(ctx: ServerContext, brandId: string): Promise<MarketingBrand> {
  const { catalog } = await safeCatalog(ctx);
  const b = catalog.brands.find((x) => x.id === brandId);
  if (!b) {
    const ids = catalog.brands.map((x) => `${x.id} (${x.name})`).join(', ');
    throw new PublishError(`Không có thương hiệu "${brandId}". ${ids ? `Các brand đang có: ${ids}.` : 'Chưa khai báo brand nào: chủ tạo brand ở AIOS › Thương hiệu trước.'}`, 404);
  }
  return b;
}

async function channelRow(ctx: ServerContext, id: string): Promise<ChannelRow | null> {
  return ((await ctx.db.prepare('SELECT id, platform, name, url, social_account_id, can_publish, status, enabled FROM mkt_channels WHERE id = ?').get(id)) as ChannelRow | undefined) ?? null;
}

/** Đường đăng của một kênh: kênh có socialAccountId của Rocket → Rocket; Instagram nối Composio → Composio; còn lại chưa đăng được. */
export function routeOf(ctx: ServerContext, ch: ChannelRow): { route: PublishRoute; ready: boolean; reason: string | null } {
  if (ch.social_account_id) {
    if (!getMarketingService(ctx).connected()) return { route: 'rocket', ready: false, reason: 'Chưa nối Rocket AI ở Marketing › Kết nối dịch vụ.' };
    if (ch.status !== 'active' || !ch.can_publish) return { route: 'rocket', ready: false, reason: `Kênh cần kết nối lại trong Rocket AI${ch.status === 'disconnected' ? ' (đã ngắt)' : ''}.` };
    return { route: 'rocket', ready: true, reason: null };
  }
  if (ch.platform === 'instagram') {
    const ok = getComposioService(ctx).getConnection().connected;
    return { route: 'composio-instagram', ready: ok, reason: ok ? null : 'Chưa nhập API key Composio ở AIOS › Cài đặt › Composio.' };
  }
  const hint = ch.platform === 'youtube' ? 'Kênh YouTube này chưa nối trong Rocket AI (Integrations). Nối xong bấm Đồng bộ ở Marketing để AIOS đăng được cả video lẫn Shorts.'
    : ch.platform === 'facebook' ? 'Page này chưa có trong Rocket AI. Nối Page trong Rocket AI rồi Đồng bộ lại.'
    : `AIOS chưa có đường đăng tự động cho nền tảng ${ch.platform}.`;
  return { route: 'none', ready: false, reason: hint };
}

export async function targetOf(ctx: ServerContext, ch: ChannelRow): Promise<PublishTarget> {
  const r = routeOf(ctx, ch);
  const { profile } = await getProfile(ctx, ch.id);
  return { channelId: ch.id, name: ch.name, platform: ch.platform, url: ch.url, ...r, market: profile.market, language: profile.language };
}

export async function brandTargets(ctx: ServerContext, brandId: string): Promise<BrandPublishTargets> {
  const b = await needBrand(ctx, brandId);
  const targets: PublishTarget[] = [];
  for (const id of b.channelIds) {
    const ch = await channelRow(ctx, id);
    targets.push(ch ? await targetOf(ctx, ch) : { channelId: id, name: id, platform: id.split(':')[0] ?? 'other', url: null, route: 'none', ready: false, reason: 'Kênh không còn trong danh sách kênh đã đồng bộ.' });
  }
  return { brandId: b.id, brandName: b.name, targets };
}

/** Đường đăng của mọi kênh (cho màn Kênh). */
export async function allRoutes(ctx: ServerContext): Promise<Record<string, PublishTarget>> {
  const rows = (await ctx.db.prepare('SELECT id, platform, name, url, social_account_id, can_publish, status, enabled FROM mkt_channels').all()) as ChannelRow[];
  return Object.fromEntries(await seqMap(rows, async (r) => [r.id, await targetOf(ctx, r)]));
}

// ── Nhật ký publish_requests ────────────────────────────────────────────────

interface ReqRow {
  id: string; brand_id: string; channel_id: string; platform: string; route: PublishRoute; kane_job_id: string | null; content_id: string | null;
  request_key: string; status: PublishStatus; provider_post_id: string | null; permalink: string | null; error: string | null;
  scheduled_at: string | null; text: string; by_who: string; created_at: string; updated_at: string;
}

async function toRequest(ctx: ServerContext, r: ReqRow): Promise<PublishRequest> {
  const { catalog } = await safeCatalog(ctx);
  return {
    id: r.id, brandId: r.brand_id, brandName: catalog.brands.find((b) => b.id === r.brand_id)?.name ?? null,
    channelId: r.channel_id, channelName: (await channelRow(ctx, r.channel_id))?.name ?? null, platform: r.platform, route: r.route,
    kaneJobId: r.kane_job_id, contentId: r.content_id, status: r.status, providerPostId: r.provider_post_id, permalink: r.permalink,
    error: r.error, scheduledAt: r.scheduled_at, text: r.text, by: r.by_who, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export async function listRequests(ctx: ServerContext, o: { brandId?: string; channelId?: string; kaneJobId?: string; limit?: number } = {}): Promise<PublishRequest[]> {
  const where: string[] = [];
  const args: unknown[] = [];
  if (o.brandId) { where.push('brand_id = ?'); args.push(o.brandId); }
  if (o.channelId) { where.push('channel_id = ?'); args.push(o.channelId); }
  if (o.kaneJobId) { where.push('kane_job_id = ?'); args.push(o.kaneJobId); }
  const rows = (await ctx.db.prepare(`SELECT * FROM publish_requests ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ?`).all(...args, Math.min(200, o.limit ?? 50))) as ReqRow[];
  return await seqMap(rows, async (r) => await toRequest(ctx, r));
}

export async function getRequest(ctx: ServerContext, id: string): Promise<PublishRequest> {
  const r = (await ctx.db.prepare('SELECT * FROM publish_requests WHERE id = ?').get(id)) as ReqRow | undefined;
  if (!r) throw new PublishError(`Không có lần đăng ${id}.`, 404);
  return await toRequest(ctx, r);
}

async function patchRequest(ctx: ServerContext, id: string, p: Partial<Pick<ReqRow, 'status' | 'provider_post_id' | 'permalink' | 'error'>>, deps: PublishDeps): Promise<void> {
  const keys = Object.keys(p) as Array<keyof typeof p>;
  if (!keys.length) return;
  await ctx.db.prepare(`UPDATE publish_requests SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => p[k] ?? null), nowIso(deps), id);
}

// ── Nội dung, file ──────────────────────────────────────────────────────────

interface Media { name: string; mime: string; bytes: Buffer; kind: 'image' | 'video'; localPath: string | null }

async function loadMedia(ref: string, deps: PublishDeps): Promise<Media> {
  const raw = ref.trim();
  if (/^https?:\/\//i.test(raw)) {
    const res = await (deps.fetch ?? fetch)(raw, { signal: AbortSignal.timeout(120_000) }).catch(() => null);
    if (!res?.ok) throw new PublishError(`Không tải được file ${raw.slice(0, 200)}.`);
    const name = path.basename(new URL(raw).pathname) || 'media.mp4';
    const ext = path.extname(name).toLowerCase();
    const mime = MIME[ext] ?? res.headers.get('content-type')?.split(';')[0] ?? '';
    const bytes = Buffer.from(await res.arrayBuffer());
    const kind = mime.startsWith('video/') ? 'video' : mime.startsWith('image/') ? 'image' : null;
    if (!kind || !Object.values(MIME).includes(mime)) throw new PublishError('Chỉ đăng được video .mp4/.mov hoặc ảnh .jpg/.png/.gif.');
    return { name, mime, bytes, kind, localPath: null };
  }
  const file = expandHome(raw.replace(/^file:\/\//, ''));
  if (!path.isAbsolute(file)) throw new PublishError('file phải là đường dẫn tuyệt đối trên máy chủ AIOS (hoặc link https).');
  let st: fs.Stats;
  try { st = fs.statSync(file); } catch { throw new PublishError(`Không thấy file ${file}.`, 404); }
  if (!st.isFile()) throw new PublishError(`${file} không phải là file.`);
  const ext = path.extname(file).toLowerCase();
  const mime = MIME[ext];
  const media = mediaOf(file);
  if (!mime || (media !== 'image' && media !== 'video')) throw new PublishError('Chỉ đăng được video .mp4/.mov hoặc ảnh .jpg/.png/.gif.');
  if (st.size > (media === 'video' ? MAX_VIDEO : MAX_IMAGE)) throw new PublishError(`File quá lớn (${Math.round(st.size / 1048576)} MB). Video tối đa 200 MB, ảnh 25 MB.`);
  return { name: path.basename(file), mime, bytes: fs.readFileSync(file), kind: media, localPath: file };
}

function postTypeFor(platform: string, aspect: string, media: Media | null, asked: BrandPublishInput['postType']): 'text' | 'photo' | 'video' | 'reel' {
  if (asked !== 'auto') return asked;
  if (!media) return 'text';
  if (media.kind === 'image') return 'photo';
  if (platform === 'instagram') return 'reel';
  return aspect === '9:16' ? 'reel' : 'video';
}

const cleanTitle = (s: string) => s.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);

// ── Rocket ──────────────────────────────────────────────────────────────────

const ROCKET_STATUS: Record<string, PublishStatus> = { published: 'posted', scheduled: 'scheduled', failed: 'failed', cancelled: 'failed', missed: 'failed', publishing: 'processing', partial: 'processing', draft: 'processing' };

async function rocketUpload(c: RocketClient, m: Media, deps: PublishDeps): Promise<string> {
  const prep = await c.callTool<any>('prepare_media_upload', { fileName: m.name, mimeType: m.mime, size: m.bytes.length });
  const fileId = String(prep?.fileId ?? prep?.id ?? '');
  const url = String(prep?.uploadUrl ?? '');
  if (!fileId || !url) throw new PublishError('Rocket AI không trả chỗ tải file lên.', 502);
  const headers: Record<string, string> = {};
  if (prep.headers && typeof prep.headers === 'object') for (const [k, v] of Object.entries(prep.headers)) headers[k] = String(v);
  const put = await (deps.fetch ?? fetch)(url, { method: String(prep.method ?? 'PUT'), headers, body: new Uint8Array(m.bytes), signal: AbortSignal.timeout(300_000) }).catch(() => null);
  if (!put?.ok) throw new PublishError(`Tải file lên Rocket AI lỗi${put ? ` (${put.status})` : ''}.`, 502);
  await c.callTool('finalize_media_upload', { fileId });
  return fileId;
}

/** Trạng thái một tài khoản trong bài Rocket (post.targets[] khớp socialAccountId). */
function rocketTarget(post: any, socialAccountId: string): { status: PublishStatus; permalink: string | null; error: string | null; externalId: string | null } {
  const p = post?.post ?? post;
  const t = arr(p?.targets).find((x: any) => String(x?.socialAccountId) === socialAccountId) ?? arr(p?.targets)[0] ?? p;
  const raw = String(t?.status ?? p?.status ?? '');
  return {
    status: ROCKET_STATUS[raw] ?? 'processing',
    permalink: typeof t?.permalink === 'string' && t.permalink ? t.permalink : null,
    error: typeof t?.errorMessage === 'string' && t.errorMessage ? t.errorMessage : null,
    externalId: t?.externalPostId ? String(t.externalPostId) : null,
  };
}

/** Lỗi kiểm thử (confirm:false) của Rocket, nếu đọc được. */
function rocketProblems(r: any): string[] {
  const out: string[] = [];
  const pick = (o: any) => { for (const k of ['problems', 'errors', 'issues']) for (const x of arr(o?.[k])) out.push(typeof x === 'string' ? x : String(x?.message ?? JSON.stringify(x))); };
  pick(r); pick(r?.post);
  for (const t of arr(r?.targets ?? r?.accounts ?? r?.post?.targets)) pick(t);
  return out.filter(Boolean).slice(0, 5);
}

// ── Ghi kết quả về Kane / Kho nội dung ──────────────────────────────────────

async function afterPosted(ctx: ServerContext, req: { kane_job_id: string | null; content_id: string | null; channel_id: string; provider_post_id?: string | null; video_id?: string | null; brand_id?: string }, ch: ChannelRow, permalink: string, externalId: string | null): Promise<string | null> {
  const notes: string[] = [];
  if (req.video_id && req.brand_id) {
    try { await recordPublished(ctx, { videoId: req.video_id, brandId: req.brand_id, mktChannel: ch, permalink }); } catch (e) { notes.push(`Không ghi được vào Kho video: ${(e as Error).message}`); }
  }
  if (req.kane_job_id) {
    try { await setPublication(ctx, req.kane_job_id, ch.id, { status: 'posted', url: permalink, account: ch.name }, true); } catch (e) { notes.push(`Không ghi được vào việc Kane: ${(e as Error).message}`); }
  }
  if (req.content_id) {
    try { await updateContent(ctx, req.content_id, { status: 'published', permalink, channelId: ch.id, publishedAt: new Date().toISOString(), ...(externalId ? { externalPostId: externalId } : {}) }); } catch (e) { notes.push(`Không ghi được Kho nội dung: ${(e as Error).message}`); }
  }
  return notes.length ? notes.join(' ') : null;
}

async function afterFailed(ctx: ServerContext, req: { kane_job_id: string | null }, ch: ChannelRow, error: string): Promise<void> {
  if (!req.kane_job_id) return;
  try { await setPublication(ctx, req.kane_job_id, ch.id, { status: 'failed', error }, true); } catch { /* việc không còn kênh này */ }
}

// ── Đăng ────────────────────────────────────────────────────────────────────

export async function brandPublish(ctx: ServerContext, input: BrandPublishInput, by: 'bot' | 'owner', deps: PublishDeps = {}): Promise<BrandPublishResult> {
  const brand = await needBrand(ctx, input.brandId);
  if (input.videoId) await getVideo(ctx, input.videoId).catch(() => { throw new PublishError(`Không có video ${input.videoId} trong Kho video (video_library_list để xem).`, 404); });
  const channelIds = [...new Set(input.channelIds)];
  const outside = channelIds.filter((id) => !brand.channelIds.includes(id));
  if (outside.length) {
    const own = (await brandTargets(ctx, brand.id)).targets.map((t) => `${t.channelId} (${t.name})`).join(', ');
    throw new PublishError(`Kênh ${outside.join(', ')} không thuộc brand ${brand.name}. AIOS chỉ đăng lên kênh của đúng brand. Kênh của ${brand.name}: ${own || 'chưa gán kênh nào (chủ gán ở AIOS › Thương hiệu › Kênh)'}.`, 403);
  }
  const chans = await seqMap(channelIds, async (id) => {
        const ch = await channelRow(ctx, id);
        if (!ch) throw new PublishError(`Kênh ${id} không còn trong danh sách kênh đã đồng bộ.`, 404);
        return ch;
      });

  // Duyệt: có việc Kane thì kiểm phía máy chủ (ownerApproved một mình không đủ).
  const job = input.kaneJobId ? await (async () => { try { return await getJob(ctx, input.kaneJobId!); } catch { throw new PublishError(`Không có việc Kane ${input.kaneJobId}.`, 404); } })() : null;
  if (job) {
    if (job.brandId && job.brandId !== brand.id) throw new PublishError(`Việc ${job.id} thuộc brand ${job.brandId}, không phải ${brand.id}. Không đăng chéo brand.`, 403);
    for (const ch of chans) {
      if (job.channelIds.length && !job.channelIds.includes(ch.id)) throw new PublishError(`Kênh ${ch.name} không nằm trong các kênh đích của việc ${job.id}. Chủ thêm kênh vào việc rồi duyệt lại.`, 409);
      const block = await kanePostBlocker(ctx, job.id, ch.platform, ch.id);
      if (block) throw new PublishError(block, 409);
    }
  }

  const textFor = (ch: ChannelRow): string => {
    const own = input.textByChannel[ch.id]?.trim();
    if (own) return own;
    if (input.text.trim()) return input.text.trim();
    const pub = job?.publications.find((p) => p.channelId === ch.id);
    return (pub?.caption || pub?.hook || '').trim();
  };
  const fileRef = input.file ?? job?.assetUrl ?? undefined;
  const results: BrandPublishResult['results'] = [];
  const plan = await seqMap(chans, async (ch) => ({ ch, ...routeOf(ctx, ch), text: textFor(ch), aspect: (await getProfile(ctx, ch.id)).profile.aspect }));

  for (const p of plan) {
    if (!p.ready) results.push({ channelId: p.ch.id, name: p.ch.name, route: p.route, ok: false, status: 'failed', requestId: null, permalink: null, error: p.reason, note: null });
    else if (!fileRef && (p.ch.platform === 'instagram' || p.ch.platform === 'youtube')) results.push({ channelId: p.ch.id, name: p.ch.name, route: p.route, ok: false, status: 'failed', requestId: null, permalink: null, error: `${p.ch.platform === 'youtube' ? 'YouTube' : 'Instagram'} cần một video/ảnh: truyền file.`, note: null });
    else if (!fileRef && !p.text) results.push({ channelId: p.ch.id, name: p.ch.name, route: p.route, ok: false, status: 'failed', requestId: null, permalink: null, error: 'Bài chữ cần nội dung: truyền text.', note: null });
  }
  const runnable = plan.filter((p) => !results.some((r) => r.channelId === p.ch.id));
  if (input.dryRun) {
    for (const p of runnable) results.push({ channelId: p.ch.id, name: p.ch.name, route: p.route, ok: true, status: 'checked', requestId: null, permalink: null, error: null, note: `Sẽ đăng qua ${p.route === 'rocket' ? 'Rocket AI' : 'Composio'}${input.scheduledAt ? ` lúc ${input.scheduledAt}` : ' ngay'}.` });
    return { ok: results.every((r) => r.ok), dryRun: true, results: order(results, channelIds) };
  }

  let media: Media | null = null;
  if (fileRef && runnable.length) media = await loadMedia(fileRef, deps);

  const baseKey = input.kaneJobId ?? `h${crypto.createHash('sha256').update(JSON.stringify([brand.id, input.text, input.textByChannel, fileRef ?? '', input.scheduledAt ?? ''])).digest('hex').slice(0, 20)}`;

  // Rocket: tải file lên một lần cho mọi kênh.
  const rocketPlan = runnable.filter((p) => p.route === 'rocket');
  let rocket: RocketClient | null = null;
  let rocketFileId: string | null = null;
  if (rocketPlan.length) {
    rocket = deps.rocket !== undefined ? deps.rocket : getMarketingService(ctx).client();
    if (!rocket) {
      for (const p of rocketPlan) results.push({ channelId: p.ch.id, name: p.ch.name, route: 'rocket', ok: false, status: 'failed', requestId: null, permalink: null, error: 'Không mở được kết nối Rocket AI (token hỏng hoặc chưa nối).', note: null });
    } else if (media) {
      try { rocketFileId = await rocketUpload(rocket, media, deps); } catch (e) {
        for (const p of rocketPlan) results.push({ channelId: p.ch.id, name: p.ch.name, route: 'rocket', ok: false, status: 'failed', requestId: null, permalink: null, error: (e as Error).message, note: null });
        rocket = null;
      }
    }
  }

  for (const p of runnable) {
    if (results.some((r) => r.channelId === p.ch.id)) continue;
    const key = `aios:${baseKey}:${p.ch.id}`;
    const like = `${key.replace(/[\\%_]/g, (m) => `\\${m}`)}:%`;
    const sameKey = "(request_key = ? OR request_key LIKE ? ESCAPE '\\')";
    const existing = (await ctx.db.prepare(`SELECT * FROM publish_requests WHERE ${sameKey} ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(key, like)) as ReqRow | undefined;
    if (existing && existing.status !== 'failed') {
      results.push({ channelId: p.ch.id, name: p.ch.name, route: existing.route, ok: true, status: existing.status, requestId: existing.id, permalink: existing.permalink, error: null, note: 'Bài này đã gửi đăng trước đó, AIOS KHÔNG đăng lại. Xem trạng thái bằng brand_publish_status.' });
      continue;
    }
    const attempt = existing ? ((await ctx.db.prepare(`SELECT COUNT(*) n FROM publish_requests WHERE ${sameKey}`).get(key, like)) as { n: number }).n : 0;
    const requestKey = attempt ? `${key}:${attempt + 1}` : key;
    const id = `pr_${crypto.randomUUID()}`;
    const at = nowIso(deps);
    await ctx.db.prepare(
            `INSERT INTO publish_requests (id, brand_id, channel_id, platform, route, kane_job_id, content_id, request_key, status, scheduled_at, text, by_who, created_at, updated_at, video_id)
       VALUES (?,?,?,?,?,?,?,?,'sending',?,?,?,?,?,?)`,
          ).run(id, brand.id, p.ch.id, p.ch.platform, p.route, input.kaneJobId ?? null, input.contentId ?? null, requestKey, input.scheduledAt ?? null, p.text.slice(0, 10000), by, at, at, input.videoId ?? null);
    const req = { kane_job_id: input.kaneJobId ?? null, content_id: input.contentId ?? null, channel_id: p.ch.id, video_id: input.videoId ?? null, brand_id: brand.id };

    try {
      if (p.route === 'rocket') {
        const r = await publishRocket(ctx, rocket!, p.ch, { requestKey, text: p.text, fileId: rocketFileId, postType: postTypeFor(p.ch.platform, p.aspect, media, input.postType), title: cleanTitle(input.title || job?.title || p.text.split('\n')[0] || brand.name), scheduledAt: input.scheduledAt }, deps);
        await patchRequest(ctx, id, { status: r.status, provider_post_id: r.postId, permalink: r.permalink, error: r.error }, deps);
        let note: string | null = null;
        if (r.status === 'posted' && r.permalink) note = await afterPosted(ctx, req, p.ch, r.permalink, r.externalId);
        if (r.status === 'failed') await afterFailed(ctx, req, p.ch, r.error ?? 'Rocket AI báo đăng lỗi.');
        results.push({ channelId: p.ch.id, name: p.ch.name, route: 'rocket', ok: r.status !== 'failed', status: r.status, requestId: id, permalink: r.permalink, error: r.error, note: note ?? statusNote(r.status, id) });
      } else {
        const igInput: IgInput = { account: p.ch.id, ...(media?.localPath ? { file: media.localPath } : /^https?:/i.test(fileRef ?? '') ? { url: fileRef } : {}), caption: p.text, contentId: input.contentId, kaneJobId: input.kaneJobId, ...(input.postType === 'photo' ? { kind: 'image' as const } : {}) };
        const ig = deps.instagram ? await deps.instagram(igInput, by) : await startIgPublish(ctx, igInput, by);
        if (!ig.ok) {
          await patchRequest(ctx, id, { status: 'failed', error: ig.error }, deps);
          results.push({ channelId: p.ch.id, name: p.ch.name, route: 'composio-instagram', ok: false, status: 'failed', requestId: id, permalink: null, error: ig.error, note: null });
        } else {
          const status: PublishStatus = ig.post.status === 'posted' ? 'posted' : ig.post.status === 'failed' ? 'failed' : 'processing';
          await patchRequest(ctx, id, { status, provider_post_id: ig.post.id, permalink: ig.post.permalink, error: ig.post.error }, deps);
          results.push({ channelId: p.ch.id, name: p.ch.name, route: 'composio-instagram', ok: status !== 'failed', status, requestId: id, permalink: ig.post.permalink, error: ig.post.error, note: ig.duplicate ? 'Bài trùng trong 24 giờ, AIOS không đăng lại.' : statusNote(status, id) });
        }
      }
    } catch (e) {
      const msg = (e as Error).message || 'Đăng lỗi.';
      await patchRequest(ctx, id, { status: 'failed', error: msg }, deps);
      await afterFailed(ctx, req, p.ch, msg);
      results.push({ channelId: p.ch.id, name: p.ch.name, route: p.route, ok: false, status: 'failed', requestId: id, permalink: null, error: msg, note: null });
    }
  }
  return { ok: results.every((r) => r.ok), dryRun: false, results: order(results, channelIds) };
}

const order = <T extends { channelId: string }>(rs: T[], ids: string[]) => [...rs].sort((a, b) => ids.indexOf(a.channelId) - ids.indexOf(b.channelId));

function statusNote(s: PublishStatus, id: string): string | null {
  if (s === 'processing') return `Nền tảng đang xử lý. Gọi brand_publish_status {requestId:"${id}"} sau 1–2 phút; KHÔNG gọi brand_publish lần nữa.`;
  if (s === 'scheduled') return 'Đã lên lịch. AIOS tự ghi link khi bài lên (đồng bộ Rocket mỗi giờ), hoặc gọi brand_publish_status sau giờ đăng.';
  if (s === 'posted') return 'Đã đăng. Báo chủ link bài.';
  return null;
}

async function publishRocket(ctx: ServerContext, c: RocketClient, ch: ChannelRow, o: { requestKey: string; text: string; fileId: string | null; postType: 'text' | 'photo' | 'video' | 'reel'; title: string; scheduledAt?: string }, deps: PublishDeps) {
  const settings: Record<string, unknown> = {};
  if (ch.platform === 'youtube') Object.assign(settings, { title: o.title, privacyStatus: 'public', selfDeclaredMadeForKids: false });
  else if (ch.platform === 'facebook' && (o.postType === 'video' || o.postType === 'reel') && o.title) settings.title = o.title;
  if (ch.platform === 'youtube' && o.postType !== 'video' && o.postType !== 'reel') throw new PublishError('YouTube chỉ nhận một video.');
  const body = {
    requestKey: o.requestKey, timezone: getMarketingService(ctx).tz(), baseText: o.text,
    targets: [{ socialAccountId: ch.social_account_id!, postType: o.postType, ...(Object.keys(settings).length ? { settings } : {}) }],
    ...(o.fileId ? { mediaFileIds: [o.fileId] } : {}),
    ...(o.scheduledAt ? { scheduledAt: o.scheduledAt } : { publishNow: true }),
  };
  const check = await c.callTool<any>('schedule_post', { ...body, confirm: false });
  const problems = rocketProblems(check);
  if (problems.length) return { status: 'failed' as PublishStatus, postId: null, permalink: null, error: `Rocket AI từ chối: ${problems.join('; ')}`, externalId: null };
  const res = await c.callTool<any>('schedule_post', { ...body, confirm: true });
  const postId = String(res?.post?.id ?? res?.id ?? res?.postId ?? '') || null;
  let t = rocketTarget(res, ch.social_account_id!);
  // Đăng ngay: chờ ngắn để lấy link; video lâu hơn thì để brand_publish_status lấy sau.
  if (!o.scheduledAt && postId && t.status === 'processing') {
    for (let i = 0; i < 3 && t.status === 'processing'; i++) {
      await (deps.sleep ?? realSleep)(4000);
      try { t = rocketTarget(await c.callTool<any>('get_post', { postId }), ch.social_account_id!); } catch { break; }
    }
  }
  if (t.status === 'posted' && !t.permalink) t = { ...t, status: 'processing' };
  return { status: t.status, postId, permalink: t.permalink, error: t.error, externalId: t.externalId };
}

/** Làm mới trạng thái một lần đăng (hỏi Rocket / Instagram), ghi link vào Kane / Kho nội dung khi vừa lên. */
export async function refreshRequest(ctx: ServerContext, id: string, deps: PublishDeps = {}): Promise<PublishRequest> {
  const r = (await ctx.db.prepare('SELECT * FROM publish_requests WHERE id = ?').get(id)) as ReqRow | undefined;
  if (!r) throw new PublishError(`Không có lần đăng ${id}.`, 404);
  if (r.status === 'posted' || r.status === 'failed' || !r.provider_post_id) return await toRequest(ctx, r);
  const ch = await channelRow(ctx, r.channel_id);
  if (!ch) return await toRequest(ctx, r);
  if (r.route === 'rocket') {
    const c = deps.rocket !== undefined ? deps.rocket : getMarketingService(ctx).client();
    if (!c) throw new PublishError('Không mở được kết nối Rocket AI.', 409);
    let t = rocketTarget(await c.callTool<any>('get_post', { postId: r.provider_post_id }), ch.social_account_id ?? '');
    if (t.status === 'posted' && !t.permalink) t = { ...t, status: 'processing' };
    await patchRequest(ctx, id, { status: t.status, permalink: t.permalink, error: t.error }, deps);
    if (t.status === 'posted' && t.permalink) await afterPosted(ctx, r, ch, t.permalink, t.externalId);
    if (t.status === 'failed') await afterFailed(ctx, r, ch, t.error ?? 'Rocket AI báo đăng lỗi.');
  } else {
    const p = await getIgPost(ctx, r.provider_post_id);
    if (p) {
      const status: PublishStatus = p.status === 'posted' ? 'posted' : p.status === 'failed' ? 'failed' : 'processing';
      await patchRequest(ctx, id, { status, permalink: p.permalink, error: p.error }, deps);
    }
  }
  return await getRequest(ctx, id);
}
