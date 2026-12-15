// Bộ ảnh nhân vật (Identity Pack): ảnh theo vai, sinh bằng ChatGPT hoặc Nano Banana 3 từ ảnh chuẩn đã duyệt, máy chấm độ
// giống rồi chủ duyệt. Chỉ ảnh approved được dùng làm tham chiếu. Ảnh front approved = ảnh chuẩn (cast_characters.image_file).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CAST_IMAGE_ROLES, CAST_REQUIRED_ROLES, castGenerateSchema,
  type CastGenerateInput, type CastCharacter, type CastImage, type CastImageEngine, type CastImageRole, type CastImageSource, type CastImageStatus,
} from '@aios/shared';
import { IMAGE_EXTS } from '../studio/uploads.js';
import type { ServerContext } from '../context.js';
import { defaultEngine, defaultImageRunner, type ImageEngineRunner } from './engines.js';
import { defaultTextRunner, judgeFace, judgeThreshold, type TextRunner } from './judge.js';

export interface PackDeps { packImage?: ImageEngineRunner; judge?: TextRunner }

export class PackError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}

export interface ImgRow {
  id: string; cast_id: string; role: string; outfit: string; source: string; status: string; score: number | null; note: string;
  file: string | null; created_at: string;
}

export const castDirOf = (ctx: ServerContext): string => path.join(ctx.dataDir, 'cast');
const newId = () => `ci_${crypto.randomBytes(6).toString('hex')}`;
const now = () => new Date().toISOString();
const MAX_ATTEMPTS = 3; // 1 lần + tối đa 2 lần sinh lại khi điểm dưới ngưỡng

export function imageView(ctx: ServerContext, r: ImgRow): CastImage {
  const p = r.file ? path.join(castDirOf(ctx), r.file) : null;
  return {
    id: r.id, castId: r.cast_id, role: r.role as CastImage['role'], outfit: r.outfit, source: r.source as CastImageSource,
    status: r.status as CastImageStatus, score: r.score === null || r.score === undefined ? null : Number(r.score), note: r.note,
    path: p && fs.existsSync(p) ? p : null, createdAt: r.created_at,
  };
}

export const packComplete = (images: CastImage[]): boolean =>
  CAST_REQUIRED_ROLES.every((role) => images.some((i) => i.role === role && i.status === 'approved' && i.path));

export async function imageRows(ctx: ServerContext, castId?: string): Promise<ImgRow[]> {
  return castId
    ? ((await ctx.db.prepare('SELECT * FROM cast_images WHERE cast_id = ? ORDER BY created_at DESC, rowid DESC').all(castId)) as ImgRow[])
    : ((await ctx.db.prepare('SELECT * FROM cast_images ORDER BY created_at DESC, rowid DESC').all()) as ImgRow[]);
}

async function imageRow(ctx: ServerContext, castId: string, imageId: string): Promise<ImgRow> {
  const r = (await ctx.db.prepare('SELECT * FROM cast_images WHERE id = ? AND cast_id = ?').get(imageId, castId)) as ImgRow | undefined;
  if (!r) throw new PackError('Không thấy ảnh này.', 404);
  return r;
}

async function castRow(ctx: ServerContext, castId: string): Promise<{ id: string; name: string; look: string }> {
  const r = (await ctx.db.prepare('SELECT id, name, look FROM cast_characters WHERE id = ?').get(castId)) as { id: string; name: string; look: string } | undefined;
  if (!r) throw new PackError('Không thấy nhân vật này.', 404);
  return r;
}

const fileUsed = async (ctx: ServerContext, file: string): Promise<boolean> =>
  !!(await ctx.db.prepare('SELECT 1 AS x FROM cast_images WHERE file = ? UNION SELECT 1 AS x FROM cast_characters WHERE image_file = ?').get(file, file));

/** Ảnh front approved mới nhất → cast_characters.image_file (imagePath của nhân vật). */
async function syncFront(ctx: ServerContext, castId: string): Promise<void> {
  const r = (await ctx.db.prepare(`SELECT file FROM cast_images WHERE cast_id = ? AND role = 'front' AND status = 'approved' AND file IS NOT NULL
    ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(castId)) as { file: string } | undefined;
  await ctx.db.prepare('UPDATE cast_characters SET image_file = ?, updated_at = ? WHERE id = ?').run(r?.file ?? null, now(), castId);
}

/** Duyệt một ảnh: các ảnh approved khác cùng vai (cùng bộ đồ nếu là outfit) chuyển sang rejected. */
async function approve(ctx: ServerContext, r: ImgRow): Promise<void> {
  const others = (await ctx.db.prepare(`SELECT id, outfit FROM cast_images WHERE cast_id = ? AND role = ? AND status = 'approved' AND id <> ?`).all(r.cast_id, r.role, r.id)) as Array<{ id: string; outfit: string }>;
  for (const o of others) {
    if (r.role === 'outfit' && o.outfit.trim().toLowerCase() !== r.outfit.trim().toLowerCase()) continue;
    await ctx.db.prepare(`UPDATE cast_images SET status = 'rejected' WHERE id = ?`).run(o.id);
  }
  await ctx.db.prepare(`UPDATE cast_images SET status = 'approved' WHERE id = ?`).run(r.id);
}

function writeFile(ctx: ServerContext, castId: string, imageId: string, src: string | Buffer, ext = 'png'): string {
  const rel = path.join(castId, `${imageId}-${Date.now().toString(36)}.${ext}`);
  const dest = path.join(castDirOf(ctx), rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (typeof src === 'string') fs.copyFileSync(src, dest);
  else fs.writeFileSync(dest, src);
  return rel;
}

export interface AddImageOpts { source: CastImageSource; status?: CastImageStatus; outfit?: string; score?: number | null; note?: string; ext?: string }

/** Thêm một ảnh có sẵn (file trên máy hoặc nội dung) vào bộ ảnh. */
export async function addPackImage(ctx: ServerContext, castId: string, role: CastImageRole, src: string | Buffer, o: AddImageOpts): Promise<CastImage> {
  await castRow(ctx, castId);
  if (!CAST_IMAGE_ROLES.includes(role)) throw new PackError('Vai ảnh không hợp lệ.');
  if (role === 'outfit' && !o.outfit?.trim()) throw new PackError('Ảnh bộ đồ cần tên bộ đồ.');
  const id = newId();
  const file = writeFile(ctx, castId, id, src, o.ext);
  await ctx.db.prepare(`INSERT INTO cast_images (id, cast_id, role, outfit, source, status, score, note, file, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(id, castId, role, role === 'outfit' ? o.outfit!.trim() : '', o.source, o.status ?? 'draft', o.score ?? null, o.note ?? '', file, now());
  const row = await imageRow(ctx, castId, id);
  if (row.status === 'approved') {
    await approve(ctx, row);
    if (role === 'front') await syncFront(ctx, castId);
  }
  return imageView(ctx, await imageRow(ctx, castId, id));
}

export async function setPackImageStatus(ctx: ServerContext, castId: string, imageId: string, status: 'approved' | 'rejected' | 'draft'): Promise<CastImage> {
  const r = await imageRow(ctx, castId, imageId);
  if (r.status === 'generating') throw new PackError('Ảnh đang tạo, chờ xong rồi duyệt.', 409);
  if (status === 'approved' && !(r.file && fs.existsSync(path.join(castDirOf(ctx), r.file)))) throw new PackError('Ảnh không còn file, không duyệt được.');
  if (status === 'approved') await approve(ctx, r);
  else await ctx.db.prepare('UPDATE cast_images SET status = ? WHERE id = ?').run(status, imageId);
  if (r.role === 'front') await syncFront(ctx, castId);
  return imageView(ctx, await imageRow(ctx, castId, imageId));
}

export async function deletePackImage(ctx: ServerContext, castId: string, imageId: string): Promise<void> {
  const r = await imageRow(ctx, castId, imageId);
  if (r.status === 'generating') throw new PackError('Ảnh đang tạo, chờ xong rồi xoá.', 409);
  await ctx.db.prepare('DELETE FROM cast_images WHERE id = ?').run(imageId);
  if (r.role === 'front') await syncFront(ctx, castId);
  if (r.file && !(await fileUsed(ctx, r.file))) fs.rmSync(path.join(castDirOf(ctx), r.file), { force: true });
}

export async function packImageFile(ctx: ServerContext, castId: string, imageId: string): Promise<string> {
  const v = imageView(ctx, await imageRow(ctx, castId, imageId));
  if (!v.path) throw new PackError('Ảnh chưa có file.', 404);
  return v.path;
}

// ── Sinh ảnh ──────────────────────────────────────────────────────────────────────────────────────────────────

const ROLE_SHOT: Record<CastImageRole, string> = {
  front: 'Head-and-shoulders portrait, looking straight into the camera, face fully visible, neutral relaxed expression.',
  three_quarter: 'Head-and-shoulders portrait, head turned about 45 degrees to the side (three-quarter view), eyes toward the camera.',
  profile: 'Head-and-shoulders portrait in exact side profile (90 degrees), looking to the side.',
  full_body: 'Full-body photo, standing upright, head to feet visible, arms relaxed, facing the camera.',
  smile: 'Head-and-shoulders portrait facing the camera with a natural open smile showing the teeth.',
  neutral: 'Head-and-shoulders portrait facing the camera with a calm, serious, closed-mouth expression.',
  outfit: 'Three-quarter-length photo from head to knees, standing, facing the camera.',
};

/** Prompt một ảnh trong bộ: chỉ đổi góc/khung, giữ nguyên người trong ảnh chuẩn. */
export function packPrompt(role: CastImageRole, c: { name: string; look: string }, o: { hasRefs: boolean; outfit?: string; note?: string; issues?: string[] }): string {
  return [
    `Photorealistic identity reference photo of exactly one person${o.hasRefs ? '' : `: ${c.look.trim().replace(/\.?$/, '.')}`}`,
    o.hasRefs ? 'This is the SAME person as in the attached reference image(s): copy the face, eyes, nose, mouth, skin tone, hairline, hair, age and build exactly. Do not beautify, re-age or redesign them.' : '',
    ROLE_SHOT[role],
    role === 'outfit' && o.outfit ? `Wearing ${o.outfit.trim().replace(/\.$/, '')}.` : 'Same clothing as in the reference image.',
    o.note?.trim() ? o.note.trim().replace(/\.?$/, '.') : '',
    o.issues?.length ? `The previous attempt was rejected because: ${o.issues.join('; ')}. Fix exactly that.` : '',
    'Plain neutral light grey studio background, soft even daylight, natural skin texture, sharp focus. No text, no watermark, no logo.',
  ].filter(Boolean).join(' ');
}

const ROLE_ASPECT: Record<CastImageRole, '3:4' | '9:16'> = { front: '3:4', three_quarter: '3:4', profile: '3:4', full_body: '9:16', smile: '3:4', neutral: '3:4', outfit: '9:16' };

function approvedFile(images: CastImage[], role: CastImageRole): string | null {
  return images.find((i) => i.role === role && i.status === 'approved' && i.path)?.path ?? null;
}

const busy = new Set<string>();
export const packBusy = (castId: string): boolean => busy.has(castId);

/**
 * Sinh các ảnh theo vai (chạy nền, lần lượt). Trả ngay các ảnh ở trạng thái generating; `done` xong khi hết việc.
 * Vai khác front cần ảnh front đã duyệt; front không có ảnh chuẩn thì vẽ từ look.
 */
export async function generatePack(
  ctx: ServerContext, cast: CastCharacter, body: unknown, deps: PackDeps = {},
): Promise<{ images: CastImage[]; done: Promise<void> }> {
  const parsed = castGenerateSchema.safeParse(body);
  if (!parsed.success) throw new PackError(parsed.error.issues[0]?.message ?? 'Yêu cầu không hợp lệ.');
  const input = parsed.data;
  const studio = 'prompt' in input ? input : null;
  const outfit = 'outfit' in input ? input.outfit : undefined;
  const roles: CastImage['role'][] = studio ? Array.from({ length: studio.count }, () => 'studio' as const) : [...new Set(input.roles)];
  if (studio?.composition) {
    const file = path.resolve(studio.composition);
    if (path.dirname(file) !== path.resolve(ctx.dataDir, 'studio', 'uploads') ||
        !IMAGE_EXTS.includes(path.extname(file)) || !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
      throw new PackError('Ảnh bố cục không hợp lệ.');
    }
    studio.composition = file;
  }
  if (roles.includes('outfit') && !outfit?.trim()) throw new PackError('Tả bộ đồ (tiếng Anh) để sinh ảnh bộ đồ.');
  const front = approvedFile(cast.images, 'front');
  if (!front && roles.some((r) => r !== 'front')) throw new PackError('Duyệt ảnh chuẩn (front) trước, các góc khác sinh từ ảnh đó.');
  if (!front && !cast.look.trim()) throw new PackError('Viết mô tả ngoại hình (look) hoặc tải ảnh front lên trước.');
  if (busy.has(cast.id)) throw new PackError('Đang sinh ảnh cho nhân vật này, chờ xong rồi thử lại.', 409);
  const engine: CastImageEngine = input.engine ?? defaultEngine(ctx);

  const ids: Array<{ id: string; role: CastImage['role'] }> = [];
  busy.add(cast.id);
  try {
    for (const role of roles) {
      const id = newId();
      await ctx.db.prepare(`INSERT INTO cast_images (id, cast_id, role, outfit, source, status, note, created_at) VALUES (?,?,?,?,?,?,?,?)`)
        .run(id, cast.id, role, role === 'outfit' ? outfit!.trim() : '', engine, 'generating', '', now());
      ids.push({ id, role });
    }
  } catch (error) {
    busy.delete(cast.id);
    for (const { id } of ids) await ctx.db.prepare('DELETE FROM cast_images WHERE id = ?').run(id);
    throw error;
  }
  const done = (async () => {
    try {
      for (const { id, role } of ids) await generateOne(ctx, cast, id, role, engine, input, front, deps);
    } finally {
      busy.delete(cast.id);
    }
  })();
  const images = (await imageRows(ctx, cast.id)).filter((r) => ids.some((x) => x.id === r.id)).map((r) => imageView(ctx, r));
  return { images, done };
}

async function generateOne(
  ctx: ServerContext, cast: CastCharacter, id: string, role: CastImage['role'], engine: CastImageEngine,
  input: CastGenerateInput, front: string | null, deps: PackDeps,
): Promise<void> {
  const runImage = deps.packImage ?? defaultImageRunner;
  const runJudge = deps.judge ?? defaultTextRunner;
  // Tham chiếu: ảnh front chuẩn; ảnh toàn thân/bộ đồ thêm ảnh full_body đã duyệt nếu có (giữ dáng người).
  const fullBody = approvedFile(cast.images, 'full_body');
  const studio = 'prompt' in input ? input : null;
  const refs = [front, role === 'outfit' || studio ? fullBody : null, studio?.composition].filter((f): f is string => !!f);
  const judgeRefs = [front, approvedFile(cast.images, 'three_quarter')].filter((f): f is string => !!f);
  const threshold = judgeThreshold(ctx);
  let issues: string[] = [];
  try {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let out;
      if (studio) {
        const prompt = [
          'Create a new photograph. Preserve the exact facial identity, age and features of the person in image 1.',
          fullBody && 'Use image 2 for body proportions.',
          studio.composition && 'Use the last image only for composition, pose and lighting. Ignore its identity and face.',
          studio.prompt || 'Natural editorial portrait, soft daylight.',
        ].filter(Boolean).join(' ');
        out = await runImage(ctx, engine, prompt, refs, studio.aspect);
      } else {
        if (role === 'studio' || 'prompt' in input) throw new PackError('Vai ảnh không hợp lệ.');
        out = await runImage(ctx, engine, packPrompt(role, cast, { hasRefs: refs.length > 0, outfit: input.outfit, note: input.note, issues }), refs, ROLE_ASPECT[role]);
      }
      let file: string;
      try {
        file = writeFile(ctx, cast.id, id, out.file, path.extname(out.file).slice(1) || 'png');
      } finally {
        out.cleanup();
      }
      const prev = (await ctx.db.prepare('SELECT file FROM cast_images WHERE id = ?').get(id)) as { file: string | null } | undefined;
      await ctx.db.prepare('UPDATE cast_images SET file = ? WHERE id = ?').run(file, id);
      if (prev?.file && prev.file !== file && !(await fileUsed(ctx, prev.file))) fs.rmSync(path.join(castDirOf(ctx), prev.file), { force: true });
      if (studio) {
        await ctx.db.prepare(`UPDATE cast_images SET status = 'draft', note = ? WHERE id = ?`).run(studio.prompt, id);
        return;
      }
      if (!judgeRefs.length) {
        await ctx.db.prepare(`UPDATE cast_images SET status = 'draft', note = ? WHERE id = ?`).run('Ảnh chuẩn đầu tiên: anh duyệt bằng mắt.', id);
        return;
      }
      let verdict;
      try {
        verdict = await judgeFace(ctx, judgeRefs, path.join(castDirOf(ctx), file), cast.name, runJudge);
      } catch (e) {
        await ctx.db.prepare(`UPDATE cast_images SET status = 'draft', note = ? WHERE id = ?`).run(`Chưa chấm được: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300), id);
        return;
      }
      const pass = verdict.score >= threshold && verdict.samePerson;
      const note = pass ? (verdict.issues.join('; ') || 'Giống ảnh chuẩn.') : `Lần ${attempt}: ${verdict.issues.join('; ') || 'không giống ảnh chuẩn'}`;
      await ctx.db.prepare('UPDATE cast_images SET score = ?, note = ? WHERE id = ?').run(verdict.score, note.slice(0, 500), id);
      if (pass || attempt === MAX_ATTEMPTS) {
        await ctx.db.prepare(`UPDATE cast_images SET status = 'draft' WHERE id = ?`).run(id);
        return;
      }
      issues = verdict.issues.length ? verdict.issues : ['the face does not match the reference'];
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await ctx.db.prepare(`UPDATE cast_images SET status = 'failed', note = ? WHERE id = ?`).run(msg.slice(0, 300), id);
  }
}

/** Ảnh còn "generating" khi server khởi động lại là việc đã mất: chuyển sang failed. */
export async function failStaleGenerating(ctx: ServerContext): Promise<void> {
  await ctx.db.prepare(`UPDATE cast_images SET status = 'failed', note = 'Máy chủ khởi động lại khi đang tạo, tạo lại.' WHERE status = 'generating'`).run();
}
