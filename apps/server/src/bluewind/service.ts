// Phòng Bluewind: dữ liệu sản phẩm (Product Lock), ảnh thật, video quảng cáo. Bảng bw_products / bw_videos (migration 047).
// File: data/bluewind/photos/<productId>/<file>; data/bluewind/videos/<videoId>/{clips,keyframes,qc}. Tài liệu: docs/BLUEWIND.md
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ZodError } from 'zod';
import {
  BW_PHOTO_ROLES, bwFold, bwPhotoRoleSchema, bwProductInputSchema, bwProductPatchSchema, bwVideoInputSchema, bwVideoPatchSchema,
  type BwLintResult, type BwPhotoRole, type BwProduct, type BwProductInput, type BwQcReport, type BwVideo, type BwVideoPatch,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BwError } from './errors.js';

export const MAX_BW_PHOTO = 15 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT_BY_MIME: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const now = () => new Date().toISOString();
const hex = (n: number) => crypto.randomBytes(n).toString('hex');

export const bwDir = (ctx: ServerContext): string => path.join(ctx.dataDir, 'bluewind');
export const photosDir = (ctx: ServerContext, productId: string): string => path.join(bwDir(ctx), 'photos', productId);
export const videoDir = (ctx: ServerContext, videoId: string): string => path.join(bwDir(ctx), 'videos', videoId);

/** Lỗi zod đầu tiên thành câu tiếng Việt kèm tên trường. */
function zodMessage(err: ZodError, fallback: string): string {
  const i = err.issues[0];
  if (!i) return fallback;
  const where = i.path.length ? `${i.path.join('.')}: ` : '';
  return `${fallback} (${where}${i.message})`;
}

/** Các khoá thật sự có trong body (partial() vẫn điền default cho trường vắng mặt). */
const sentKeys = (body: unknown): string[] => (body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body) : []);

// ---------------------------------------------------------------- Sản phẩm

interface ProductRow { id: string; slug: string; name: string; status: string; json: string; created_at: string; updated_at: string }

function inputOf(r: ProductRow): BwProductInput {
  const parsed = bwProductInputSchema.safeParse({ ...(JSON.parse(r.json) as object), name: r.name, slug: r.slug, status: r.status });
  if (!parsed.success) throw new BwError(zodMessage(parsed.error, `Dữ liệu sản phẩm ${r.slug} hỏng`), 400);
  return parsed.data;
}

function productView(ctx: ServerContext, r: ProductRow): BwProduct {
  const input = inputOf(r);
  const { slug: _slug, ...rest } = input;
  const photoPaths: Record<string, string> = {};
  for (const c of input.colors) {
    for (const p of c.photos) {
      const abs = path.join(photosDir(ctx, r.id), p.file);
      if (fs.existsSync(abs)) photoPaths[p.file] = abs;
    }
  }
  return { ...rest, id: r.id, slug: r.slug, createdAt: r.created_at, updatedAt: r.updated_at, photoPaths };
}

const productRow = (ctx: ServerContext, idOrSlug: string): ProductRow | undefined =>
  ctx.db.prepare('SELECT * FROM bw_products WHERE id = ? OR slug = ?').get(idOrSlug, idOrSlug) as ProductRow | undefined;

export function listProducts(ctx: ServerContext): BwProduct[] {
  return (ctx.db.prepare('SELECT * FROM bw_products ORDER BY created_at DESC, rowid DESC').all() as ProductRow[]).map((r) => productView(ctx, r));
}

export function getProduct(ctx: ServerContext, idOrSlug: string): BwProduct {
  const r = productRow(ctx, idOrSlug);
  if (!r) throw new BwError('Không thấy sản phẩm này.', 404);
  return productView(ctx, r);
}

/** Suy slug từ tên: bỏ dấu, chữ thường, gạch nối. */
export function slugify(name: string): string {
  return bwFold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
}

function checkColors(input: Pick<BwProductInput, 'colors'>): void {
  const seen = new Set<string>();
  for (const c of input.colors) {
    if (seen.has(c.id)) throw new BwError(`Trùng mã màu "${c.id}" trong cùng sản phẩm.`, 400);
    seen.add(c.id);
  }
}

function writeProductJson(input: BwProductInput): string {
  const { slug: _s, name: _n, status: _st, ...rest } = input;
  return JSON.stringify(rest);
}

export function createProduct(ctx: ServerContext, body: unknown): BwProduct {
  const parsed = bwProductInputSchema.safeParse(body);
  if (!parsed.success) throw new BwError(zodMessage(parsed.error, 'Thông tin sản phẩm không hợp lệ'), 400);
  const input = parsed.data;
  const slug = input.slug ?? slugify(input.name);
  if (!slug) throw new BwError('Không suy được slug từ tên sản phẩm, hãy nhập slug (a-z, 0-9, gạch nối).', 400);
  checkColors(input);
  if (ctx.db.prepare('SELECT 1 FROM bw_products WHERE slug = ?').get(slug)) throw new BwError(`Đã có sản phẩm với slug "${slug}".`, 409);
  const id = `bwp_${hex(6)}`;
  const t = now();
  ctx.db.prepare('INSERT INTO bw_products (id, slug, name, status, json, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, slug, input.name, input.status, writeProductJson({ ...input, slug }), t, t);
  return getProduct(ctx, id);
}

export function updateProduct(ctx: ServerContext, id: string, body: unknown): BwProduct {
  const r = productRow(ctx, id);
  if (!r) throw new BwError('Không thấy sản phẩm này.', 404);
  const parsed = bwProductPatchSchema.safeParse(body);
  if (!parsed.success) throw new BwError(zodMessage(parsed.error, 'Thông tin sản phẩm không hợp lệ'), 400);
  const sent = sentKeys(body);
  const patch = Object.fromEntries(Object.entries(parsed.data).filter(([k]) => sent.includes(k)));
  const merged = bwProductInputSchema.parse({ ...inputOf(r), ...patch });
  checkColors(merged);
  const slug = merged.slug ?? r.slug;
  if (slug !== r.slug && ctx.db.prepare('SELECT 1 FROM bw_products WHERE slug = ? AND id <> ?').get(slug, r.id)) {
    throw new BwError(`Đã có sản phẩm với slug "${slug}".`, 409);
  }
  ctx.db.prepare('UPDATE bw_products SET slug = ?, name = ?, status = ?, json = ?, updated_at = ? WHERE id = ?')
    .run(slug, merged.name, merged.status, writeProductJson({ ...merged, slug }), now(), r.id);
  return getProduct(ctx, r.id);
}

export function deleteProduct(ctx: ServerContext, id: string): void {
  const r = productRow(ctx, id);
  if (!r) throw new BwError('Không thấy sản phẩm này.', 404);
  const used = (ctx.db.prepare('SELECT COUNT(*) AS n FROM bw_videos WHERE product_id = ?').get(r.id) as { n: number }).n;
  if (used) throw new BwError(`Còn ${used} video dùng sản phẩm này, xoá video trước.`, 409);
  ctx.db.prepare('DELETE FROM bw_products WHERE id = ?').run(r.id);
  fs.rmSync(photosDir(ctx, r.id), { recursive: true, force: true });
}

// ---------------------------------------------------------------- Ảnh sản phẩm

function sniffMime(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

/** Tên file ảnh hợp lệ: không có thư mục, không .. */
function safeBase(file: string): string {
  if (!file || file !== path.basename(file) || file.includes('..') || file.includes('\0') || file.includes('\\')) {
    throw new BwError('Tên file ảnh không hợp lệ.', 400);
  }
  return file;
}

export function addPhoto(
  ctx: ServerContext,
  productId: string,
  colorId: string,
  opts: { role?: string; label?: string; mime?: string; bytes: Buffer },
): BwProduct {
  const r = productRow(ctx, productId);
  if (!r) throw new BwError('Không thấy sản phẩm này.', 404);
  const input = inputOf(r);
  const color = input.colors.find((c) => c.id === colorId);
  if (!color) throw new BwError(`Sản phẩm chưa có màu "${colorId}".`, 404);
  const role = bwPhotoRoleSchema.safeParse(opts.role ?? 'other');
  if (!role.success) throw new BwError(`Vai trò ảnh không hợp lệ. Chọn một trong: ${BW_PHOTO_ROLES.join(', ')}.`, 400);
  const { bytes } = opts;
  if (!bytes.length) throw new BwError('Chưa có ảnh.', 400);
  if (bytes.length > MAX_BW_PHOTO) throw new BwError('Ảnh quá lớn (tối đa 15 MB).', 400);
  const mime = sniffMime(bytes);
  if (!mime || !EXT_BY_MIME[mime]) throw new BwError('Chỉ nhận ảnh JPG, PNG hoặc WEBP.', 400);
  if (opts.mime && opts.mime.startsWith('image/') && EXT_BY_MIME[opts.mime] === undefined) throw new BwError('Chỉ nhận ảnh JPG, PNG hoặc WEBP.', 400);
  const label = (opts.label ?? '').trim().slice(0, 120);
  const file = `${colorId}-${role.data}-${hex(3)}.${EXT_BY_MIME[mime]}`;
  fs.mkdirSync(photosDir(ctx, r.id), { recursive: true });
  fs.writeFileSync(path.join(photosDir(ctx, r.id), file), bytes);
  color.photos.push({ file, label, role: role.data as BwPhotoRole });
  ctx.db.prepare('UPDATE bw_products SET json = ?, updated_at = ? WHERE id = ?').run(writeProductJson(input), now(), r.id);
  return getProduct(ctx, r.id);
}

export function removePhoto(ctx: ServerContext, productId: string, colorId: string, file: string): BwProduct {
  const r = productRow(ctx, productId);
  if (!r) throw new BwError('Không thấy sản phẩm này.', 404);
  safeBase(file);
  const input = inputOf(r);
  const color = input.colors.find((c) => c.id === colorId);
  if (!color) throw new BwError(`Sản phẩm chưa có màu "${colorId}".`, 404);
  const i = color.photos.findIndex((p) => p.file === file);
  if (i < 0) throw new BwError('Không thấy ảnh này trong màu đã chọn.', 404);
  color.photos.splice(i, 1);
  fs.rmSync(path.join(photosDir(ctx, r.id), file), { force: true });
  ctx.db.prepare('UPDATE bw_products SET json = ?, updated_at = ? WHERE id = ?').run(writeProductJson(input), now(), r.id);
  return getProduct(ctx, r.id);
}

export function photoFile(ctx: ServerContext, productId: string, file: string): { file: string; mime: string } {
  const r = productRow(ctx, productId);
  if (!r) throw new BwError('Không thấy sản phẩm này.', 404);
  safeBase(file);
  const abs = path.join(photosDir(ctx, r.id), file);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) throw new BwError('Không thấy ảnh.', 404);
  return { file: abs, mime: MIME_BY_EXT[path.extname(abs).slice(1).toLowerCase()] ?? 'application/octet-stream' };
}

// ---------------------------------------------------------------- Video

interface VideoRow {
  id: string; title: string; product_id: string; color_id: string; concept_id: string; voice_mode: string; brief: string; status: string;
  scenes_json: string; clips_json: string; final_file: string | null; captioned_file: string | null; qc_json: string | null;
  lint_json: string | null; note: string; task_id: string | null; created_at: string; updated_at: string;
}

function jsonOr<T>(s: string | null, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

function videoView(r: VideoRow): BwVideo {
  return {
    id: r.id, title: r.title, productId: r.product_id, colorId: r.color_id, conceptId: r.concept_id,
    voiceMode: r.voice_mode as BwVideo['voiceMode'], brief: r.brief, status: r.status as BwVideo['status'],
    scenes: jsonOr(r.scenes_json, []), clips: jsonOr(r.clips_json, []), finalFile: r.final_file, captionedFile: r.captioned_file,
    qc: jsonOr<BwQcReport | null>(r.qc_json, null), lint: jsonOr<BwLintResult | null>(r.lint_json, null),
    note: r.note, taskId: r.task_id, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

const videoRow = (ctx: ServerContext, id: string): VideoRow | undefined =>
  ctx.db.prepare('SELECT * FROM bw_videos WHERE id = ?').get(id) as VideoRow | undefined;

export function listVideos(ctx: ServerContext, opts: { productId?: string } = {}): BwVideo[] {
  let pid = opts.productId;
  if (pid) {
    // Chấp nhận cả slug.
    const p = productRow(ctx, pid);
    pid = p?.id ?? pid;
  }
  const rows = (pid
    ? ctx.db.prepare('SELECT * FROM bw_videos WHERE product_id = ? ORDER BY created_at DESC, rowid DESC').all(pid)
    : ctx.db.prepare('SELECT * FROM bw_videos ORDER BY created_at DESC, rowid DESC').all()) as VideoRow[];
  return rows.map(videoView);
}

export function getVideo(ctx: ServerContext, id: string): BwVideo {
  const r = videoRow(ctx, id);
  if (!r) throw new BwError('Không thấy video này.', 404);
  return videoView(r);
}

export function createVideo(ctx: ServerContext, body: unknown): BwVideo {
  const parsed = bwVideoInputSchema.safeParse(body);
  if (!parsed.success) throw new BwError(zodMessage(parsed.error, 'Thông tin video không hợp lệ'), 400);
  const v = parsed.data;
  const p = productRow(ctx, v.productId);
  if (!p) throw new BwError('Không thấy sản phẩm của video.', 404);
  if (!inputOf(p).colors.some((c) => c.id === v.colorId)) throw new BwError(`Sản phẩm chưa có màu "${v.colorId}".`, 400);
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(v.conceptId)) throw new BwError('Mã concept chỉ gồm chữ, số, gạch (tối đa 20 ký tự), vd K1.', 400);
  const id = `bwv_${hex(6)}`;
  const t = now();
  ctx.db.prepare(`INSERT INTO bw_videos (id, title, product_id, color_id, concept_id, voice_mode, brief, status, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,'brief',?,?)`).run(id, v.title, p.id, v.colorId, v.conceptId, v.voiceMode, v.brief, t, t);
  for (const d of ['clips', 'keyframes', 'qc']) fs.mkdirSync(path.join(videoDir(ctx, id), d), { recursive: true });
  return getVideo(ctx, id);
}

const uniqueN = (items: { n: number }[], what: string): void => {
  if (new Set(items.map((i) => i.n)).size !== items.length) throw new BwError(`Số thứ tự ${what} bị trùng.`, 400);
};

export function updateVideo(
  ctx: ServerContext,
  id: string,
  patch: BwVideoPatch & { qc?: BwQcReport | null; lint?: BwLintResult | null; taskId?: string | null },
): BwVideo {
  const r = videoRow(ctx, id);
  if (!r) throw new BwError('Không thấy video này.', 404);
  const parsed = bwVideoPatchSchema.safeParse(patch);
  if (!parsed.success) throw new BwError(zodMessage(parsed.error, 'Thông tin video không hợp lệ'), 400);
  const sent = sentKeys(patch);
  const has = (k: string) => sent.includes(k) && (patch as Record<string, unknown>)[k] !== undefined;
  const d = parsed.data;
  const sets: string[] = [];
  const vals: unknown[] = [];
  const put = (col: string, v: unknown) => { sets.push(`${col} = ?`); vals.push(v); };
  if (has('title') && d.title !== undefined) put('title', d.title);
  if (has('brief') && d.brief !== undefined) put('brief', d.brief);
  if (has('status') && d.status !== undefined) put('status', d.status);
  if (has('note') && d.note !== undefined) put('note', d.note);
  if (has('scenes') && d.scenes) {
    uniqueN(d.scenes, 'cảnh');
    put('scenes_json', JSON.stringify([...d.scenes].sort((a, b) => a.n - b.n)));
  }
  if (has('clips') && d.clips) {
    uniqueN(d.clips, 'clip');
    put('clips_json', JSON.stringify([...d.clips].sort((a, b) => a.n - b.n)));
  }
  if (has('finalFile')) put('final_file', d.finalFile ?? null);
  if (has('captionedFile')) put('captioned_file', d.captionedFile ?? null);
  if ('qc' in patch && patch.qc !== undefined) put('qc_json', patch.qc ? JSON.stringify(patch.qc) : null);
  if ('lint' in patch && patch.lint !== undefined) put('lint_json', patch.lint ? JSON.stringify(patch.lint) : null);
  if ('taskId' in patch && patch.taskId !== undefined) put('task_id', patch.taskId);
  if (sets.length) ctx.db.prepare(`UPDATE bw_videos SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...vals, now(), id);
  return getVideo(ctx, id);
}

export function deleteVideo(ctx: ServerContext, id: string): void {
  if (!videoRow(ctx, id)) throw new BwError('Không thấy video này.', 404);
  ctx.db.prepare('DELETE FROM bw_videos WHERE id = ?').run(id);
  fs.rmSync(videoDir(ctx, id), { recursive: true, force: true });
}

const inside = (root: string, f: string): boolean => {
  const rel = path.relative(root, f);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

/** Cho phép phát file nằm trong thư mục video hoặc trong data/flow/out. Chống traversal và symlink thoát ra ngoài. */
export function videoFileForServe(ctx: ServerContext, id: string, absPath: string): string {
  if (!videoRow(ctx, id)) throw new BwError('Không thấy video này.', 404);
  if (!absPath || !path.isAbsolute(absPath) || absPath.includes('\0')) throw new BwError('Cần đường dẫn tuyệt đối tới file.', 400);
  const target = path.resolve(absPath);
  const roots = [videoDir(ctx, id), path.join(ctx.dataDir, 'flow', 'out')];
  if (!roots.some((root) => inside(path.resolve(root), target))) throw new BwError('File nằm ngoài thư mục video, không phát được.', 404);
  let real: string;
  try {
    real = fs.realpathSync(target);
  } catch {
    throw new BwError('Không thấy file.', 404);
  }
  const realRoots = roots.map((root) => {
    try { return fs.realpathSync(root); } catch { return path.resolve(root); }
  });
  if (!realRoots.some((root) => inside(root, real))) throw new BwError('File nằm ngoài thư mục video, không phát được.', 404);
  if (!fs.statSync(real).isFile()) throw new BwError('Không thấy file.', 404);
  return real;
}
