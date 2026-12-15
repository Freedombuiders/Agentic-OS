// Thư viện nhân vật: tạo và lưu trong Founder OS (bảng cast_characters + ảnh ở data/cast). Ảnh tải lên hoặc Codex vẽ từ look.
// Không tạo nhân vật trên Google Flow (chủ chốt 04/12/2026): bot dùng ảnh làm reference và chép mô tả giọng vào prompt.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { castFlowSyncSchema, castInputSchema, castPatchSchema, type CastCharacter, type CastFlowSyncInput, type CastImageRole, type CastImageSource, type CastInput } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { runCodexImage } from '../codex/image.js';
import { flowCall, FlowError } from '../flow/engine.js';
import { addPackImage, imageRows, imageView, packComplete, type ImgRow } from './pack.js';

export class CastError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}

interface Row {
  id: string; name: string; role: string; look: string; personality: string; voice_base: string; voice_style: string;
  voice_sample: string; notes: string; image_file: string | null;
  flow_project_id?: string | null; flow_project_url?: string | null; flow_project_title?: string | null; flow_character_name?: string | null;
  created_at: string; updated_at: string;
}

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const MAX_CAST_IMAGE = 15 * 1024 * 1024;

export const castDir = (ctx: ServerContext): string => path.join(ctx.dataDir, 'cast');
const newId = () => `ch_${crypto.randomBytes(6).toString('hex')}`;
const now = () => new Date().toISOString();

function view(ctx: ServerContext, r: Row, imgs: ImgRow[]): CastCharacter {
  const imagePath = r.image_file ? path.join(castDir(ctx), r.image_file) : null;
  const hasImage = !!imagePath && fs.existsSync(imagePath);
  const images = imgs.filter((i) => i.cast_id === r.id).map((i) => imageView(ctx, i));
  return {
    id: r.id, name: r.name, role: r.role, look: r.look, personality: r.personality,
    voiceBase: r.voice_base as CastCharacter['voiceBase'], voiceStyle: r.voice_style, voiceSample: r.voice_sample, notes: r.notes,
    flowProjectId: r.flow_project_id ?? '', flowProjectUrl: r.flow_project_url ?? '', flowProjectTitle: r.flow_project_title ?? '', flowCharacterName: r.flow_character_name ?? '',
    hasImage, imagePath: hasImage ? imagePath : null, images, packComplete: packComplete(images), createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

const rowOf = async (ctx: ServerContext, id: string) => (await ctx.db.prepare('SELECT * FROM cast_characters WHERE id = ?').get(id)) as Row | undefined;

export async function listCast(ctx: ServerContext): Promise<CastCharacter[]> {
  const imgs = await imageRows(ctx);
  return ((await ctx.db.prepare('SELECT * FROM cast_characters ORDER BY updated_at DESC').all()) as Row[]).map((r) => view(ctx, r, imgs));
}

export async function getCast(ctx: ServerContext, id: string): Promise<CastCharacter> {
  const r = await rowOf(ctx, id);
  if (!r) throw new CastError('Không thấy nhân vật này.', 404);
  return view(ctx, r, await imageRows(ctx, r.id));
}

/** Tìm theo mã ch_… hoặc tên (không phân biệt hoa thường). */
export async function findCast(ctx: ServerContext, idOrName: string): Promise<CastCharacter> {
  const key = idOrName.trim();
  const r = ((await ctx.db.prepare('SELECT * FROM cast_characters WHERE id = ? OR lower(name) = lower(?)').get(key, key)) as Row | undefined);
  if (!r) throw new CastError(`Không thấy nhân vật "${key}" trong thư viện. Xem danh sách bằng cast_list.`, 404);
  return view(ctx, r, await imageRows(ctx, r.id));
}

async function nameTaken(ctx: ServerContext, name: string, exceptId?: string): Promise<boolean> {
  const r = (await ctx.db.prepare('SELECT id FROM cast_characters WHERE lower(name) = lower(?)').get(name)) as { id: string } | undefined;
  return !!r && r.id !== exceptId;
}

export async function createCast(ctx: ServerContext, body: unknown): Promise<CastCharacter> {
  const parsed = castInputSchema.safeParse(body);
  if (!parsed.success) throw new CastError(parsed.error.issues[0]?.message ?? 'Thông tin nhân vật không hợp lệ.');
  const c = parsed.data;
  if (await nameTaken(ctx, c.name)) throw new CastError(`Đã có nhân vật tên "${c.name}".`, 409);
  const id = newId();
  const t = now();
  await ctx.db.prepare(`INSERT INTO cast_characters (id, name, role, look, personality, voice_base, voice_style, voice_sample, notes, flow_project_id, flow_project_url, flow_project_title, flow_character_name, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, c.name, c.role, c.look, c.personality, c.voiceBase, c.voiceStyle, c.voiceSample, c.notes, c.flowProjectId, c.flowProjectUrl, c.flowProjectTitle, c.flowCharacterName, t, t);
  return await getCast(ctx, id);
}

const COLS: Record<keyof CastInput, string> = {
  name: 'name', role: 'role', look: 'look', personality: 'personality', voiceBase: 'voice_base', voiceStyle: 'voice_style', voiceSample: 'voice_sample', notes: 'notes',
  flowProjectId: 'flow_project_id', flowProjectUrl: 'flow_project_url', flowProjectTitle: 'flow_project_title', flowCharacterName: 'flow_character_name',
};

export async function updateCast(ctx: ServerContext, id: string, body: unknown): Promise<CastCharacter> {
  await getCast(ctx, id);
  const parsed = castPatchSchema.safeParse(body);
  if (!parsed.success) throw new CastError(parsed.error.issues[0]?.message ?? 'Thông tin nhân vật không hợp lệ.');
  // partial() vẫn điền default cho trường vắng mặt: chỉ ghi các trường thật sự được gửi lên.
  const sent = body && typeof body === 'object' ? Object.keys(body) : [];
  const entries = Object.entries(parsed.data).filter(([k]) => sent.includes(k) && k in COLS) as [keyof CastInput, string][];
  const name = entries.find(([k]) => k === 'name')?.[1];
  if (name && await nameTaken(ctx, name, id)) throw new CastError(`Đã có nhân vật tên "${name}".`, 409);
  if (entries.length) {
    await ctx.db.prepare(`UPDATE cast_characters SET ${entries.map(([k]) => `${COLS[k]} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
            .run(...entries.map(([, v]) => v), now(), id);
  }
  return await getCast(ctx, id);
}

export async function deleteCast(ctx: ServerContext, id: string): Promise<void> {
  const r = await rowOf(ctx, id);
  if (!r) throw new CastError('Không thấy nhân vật này.', 404);
  const files = new Set([r.image_file, ...(await imageRows(ctx, id)).map((i) => i.file)].filter((f): f is string => !!f));
  await ctx.db.prepare('DELETE FROM cast_characters WHERE id = ?').run(id);
  for (const f of files) fs.rmSync(path.join(castDir(ctx), f), { force: true });
  fs.rmSync(path.join(castDir(ctx), id), { recursive: true, force: true });
}

function sniffMime(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

/** Ghi ảnh chuẩn (front, duyệt luôn; ảnh front cũ chuyển sang loại, vẫn giữ trong bộ ảnh). Nhận JPG, PNG, WEBP. */
export async function saveCastImage(ctx: ServerContext, id: string, buf: Buffer, source: CastImageSource = 'upload'): Promise<CastCharacter> {
  const r = await rowOf(ctx, id);
  if (!r) throw new CastError('Không thấy nhân vật này.', 404);
  if (!buf.length) throw new CastError('Chưa có ảnh.');
  if (buf.length > MAX_CAST_IMAGE) throw new CastError('Ảnh quá lớn (tối đa 15 MB).');
  const mime = sniffMime(buf);
  if (!mime) throw new CastError('Chỉ nhận ảnh JPG, PNG hoặc WEBP.');
  await addPackImage(ctx, id, 'front', buf, { source, status: 'approved', ext: EXT[mime] });
  return await getCast(ctx, id);
}

/** Tải ảnh vào một vai của bộ ảnh (chờ duyệt; ảnh front tải lên được duyệt luôn như trước). */
export async function addCastRoleImage(ctx: ServerContext, id: string, role: CastImageRole, buf: Buffer, outfit?: string, approved = false): Promise<CastCharacter> {
  await getCast(ctx, id);
  if (role === 'front') return await saveCastImage(ctx, id, buf);
  if (!buf.length) throw new CastError('Chưa có ảnh.');
  if (buf.length > MAX_CAST_IMAGE) throw new CastError('Ảnh quá lớn (tối đa 15 MB).');
  const mime = sniffMime(buf);
  if (!mime) throw new CastError('Chỉ nhận ảnh JPG, PNG hoặc WEBP.');
  await addPackImage(ctx, id, role, buf, { source: 'upload', status: approved ? 'approved' : 'draft', outfit, ext: EXT[mime] });
  return await getCast(ctx, id);
}

/** Bot đưa ảnh có sẵn trên máy (ảnh Codex vẽ, ảnh chủ gửi) vào thư viện. */
export async function importCastImage(ctx: ServerContext, id: string, file: string, source: CastImageSource = 'upload'): Promise<CastCharacter> {
  if (!path.isAbsolute(file)) throw new CastError('Cần đường dẫn tuyệt đối tới ảnh.');
  let buf: Buffer;
  try {
    buf = fs.readFileSync(file);
  } catch {
    throw new CastError(`Không đọc được ảnh ${file}.`);
  }
  return await saveCastImage(ctx, id, buf, source);
}

export async function castImageFile(ctx: ServerContext, id: string): Promise<{ file: string; mime: string }> {
  const c = await getCast(ctx, id);
  if (!c.imagePath) throw new CastError('Nhân vật chưa có ảnh.', 404);
  return { file: c.imagePath, mime: MIME[path.extname(c.imagePath).slice(1).toLowerCase()] ?? 'application/octet-stream' };
}

/** Khối khoá giọng chép nguyên văn vào MỌI cảnh nhân vật nói (cùng chữ ở mọi clip, mọi video thì giọng mới giữ được). */
export const voiceBlock = (c: Pick<CastCharacter, 'name' | 'voiceBase' | 'voiceStyle'>): string | null =>
  c.voiceStyle
    ? `VOICE LOCK: ${c.name.toUpperCase()} VOICE (${c.voiceBase ? `${c.voiceBase} — ` : ''}${c.voiceStyle.replace(/[.\s]+$/, '')}, same voice across all clips).`
    : null;

// ── Vẽ chân dung bằng Codex ────────────────────────────────────────────────────────────────────────────────────

type ImageRunner = (ctx: ServerContext, prompt: string, images: string[]) => Promise<{ file: string; cleanup: () => void }>;
type FlowCaller = <T = unknown>(method: string, args?: unknown, timeoutMs?: number) => Promise<T>;
export interface CastDeps { image?: ImageRunner; flow?: FlowCaller }

const defaultRunner: ImageRunner = (ctx, prompt, images) => runCodexImage(ctx, prompt, { images });
const busy = new Set<string>();

/** Prompt chân dung tham chiếu: một người, đứng thẳng, nền xám trơn, để mọi cảnh sau chép mặt và dáng từ ảnh này. */
export function portraitPrompt(c: Pick<CastCharacter, 'look' | 'hasImage'>, note?: string): string {
  return [
    `Photorealistic reference portrait photo of exactly one person: ${c.look.trim().replace(/\.?$/, '.')}`,
    note?.trim() ? `${note.trim().replace(/\.?$/, '.')}` : '',
    c.hasImage ? 'Keep the face, hair and build of the person in the attached reference image exactly; this is the same person.' : '',
    'Vertical 3:4 frame (1024x1536). Standing upright facing the camera, head to waist visible, both hands visible, natural relaxed pose.',
    'Plain neutral light grey studio background, soft even daylight, natural skin texture, sharp focus. No text, no watermark, no logo.',
  ].filter(Boolean).join(' ');
}

/**
 * Codex (gói ChatGPT, image_gen) vẽ chân dung từ look; có ảnh cũ thì gửi kèm để giữ mặt. Ảnh mới thay ảnh cũ.
 * Mất 1–3 phút; mỗi nhân vật chỉ một lượt vẽ cùng lúc.
 */
export async function drawCastPortrait(ctx: ServerContext, id: string, note?: string, deps: CastDeps = {}): Promise<CastCharacter> {
  const c = await getCast(ctx, id);
  if (!c.look.trim()) throw new CastError('Viết mô tả ngoại hình (look) trước, Codex vẽ theo đó.');
  if (busy.has(id)) throw new CastError('Đang vẽ chân dung nhân vật này, chờ xong rồi thử lại.', 409);
  busy.add(id);
  const run = deps.image ?? defaultRunner;
  let cleanup = () => {};
  try {
    const out = await run(ctx, portraitPrompt(c, note), c.imagePath ? [c.imagePath] : []);
    cleanup = out.cleanup;
    return await importCastImage(ctx, id, out.file, 'chatgpt');
  } catch (e) {
    if (e instanceof CastError) throw e;
    throw new CastError(`Codex không vẽ được: ${e instanceof Error ? e.message : String(e)}`, 502);
  } finally {
    cleanup();
    busy.delete(id);
  }
}

/**
 * Gắn nhân vật với một dự án Google Flow riêng (1 nhân vật ↔ 1 project Flow) và tuỳ chọn đăng ký nhân vật + giọng cố định
 * vào project đó (asset:<tên>). Khi đã có project cũ và createProject=false, chỉ đăng ký lại nhân vật vào project đang mở.
 */
export async function syncCastFlow(ctx: ServerContext, id: string, body: unknown = {}, deps: CastDeps = {}): Promise<CastCharacter> {
  const c = await getCast(ctx, id);
  const parsed = castFlowSyncSchema.safeParse(body ?? {});
  if (!parsed.success) throw new CastError(parsed.error.issues[0]?.message ?? 'Tham số đồng bộ Flow không hợp lệ.');
  const opts: CastFlowSyncInput = parsed.data;
  const call: FlowCaller = deps.flow ?? flowCall;

  let projectId = c.flowProjectId;
  let projectUrl = c.flowProjectUrl;
  let projectTitle = c.flowProjectTitle;
  let charName = c.flowCharacterName;

  try {
    if (!projectId || opts.createProject) {
      const title = (opts.projectTitle?.trim() || `Cast · ${c.name}`).slice(0, 80);
      const made = await call<{ id: string; url: string; title?: string }>('new_project', { title }, 90_000);
      projectId = made.id;
      projectUrl = made.url;
      projectTitle = made.title || title;
      charName = '';
      await ctx.db.prepare('UPDATE cast_characters SET flow_project_id = ?, flow_project_url = ?, flow_project_title = ?, flow_character_name = ?, updated_at = ? WHERE id = ?')
        .run(projectId, projectUrl, projectTitle, charName, now(), id);
    }

    if (opts.registerCharacter) {
      if (!c.imagePath && !c.look.trim()) throw new CastError('Cần có ảnh chuẩn (front) hoặc mô tả ngoại hình (look) trước khi tạo nhân vật trên Flow.');
      const payload: Record<string, unknown> = {
        name: c.name.slice(0, 60),
        ...(c.imagePath ? { image: c.imagePath } : { describe: c.look.trim().slice(0, 1200) }),
        ...(c.imagePath && c.look.trim() ? { look: c.look.trim().slice(0, 1200) } : {}),
        ...(c.personality.trim() ? { personality: c.personality.trim().slice(0, 500) } : {}),
        ...(c.voiceBase ? { voice: c.voiceBase } : {}),
        ...(c.voiceBase && c.voiceStyle.trim() ? { voice_style: c.voiceStyle.trim().slice(0, 600), voice_name: `${c.name} Voice`.slice(0, 60) } : {}),
        ...(c.voiceBase && c.voiceSample.trim() ? { voice_sample: c.voiceSample.trim().slice(0, 120) } : {}),
      };
      await call('character', payload, 240_000);
      charName = c.name.slice(0, 60);
      await ctx.db.prepare('UPDATE cast_characters SET flow_character_name = ?, updated_at = ? WHERE id = ?').run(charName, now(), id);
    }
  } catch (e) {
    if (e instanceof CastError) throw e;
    if (e instanceof FlowError) throw new CastError(e.message, e.status === 503 ? 502 : e.status === 404 ? 404 : 502);
    throw new CastError(`Đồng bộ Flow lỗi: ${e instanceof Error ? e.message : String(e)}`, 502);
  }
  return await getCast(ctx, id);
}

/** Bản cho bot: mọi thứ cần để dùng nhân vật trong prompt video. */
export function castForBot(c: CastCharacter) {
  return {
    id: c.id, name: c.name, role: c.role, look: c.look, personality: c.personality,
    image: c.imagePath,
    pack: c.images.filter((i) => i.status === 'approved' && i.path).map((i) => ({ role: i.role, outfit: i.outfit || undefined, path: i.path, score: i.score })),
    packComplete: c.packComplete,
    voice: c.voiceBase ? { base: c.voiceBase, style: c.voiceStyle || null, sample: c.voiceSample || null } : null,
    voiceBlock: voiceBlock(c), notes: c.notes || null,
    flowProject: c.flowProjectId ? { id: c.flowProjectId, url: c.flowProjectUrl, title: c.flowProjectTitle, characterAsset: c.flowCharacterName ? `asset:${c.flowCharacterName}` : null } : null,
  };
}

export const CAST_HOW_TO = [
  'Khi chủ yêu cầu tạo ảnh KOL trong chat, dùng cast_studio_generate một lần với nhân vật và mô tả cảnh, tự phối các chi tiết còn thiếu. Chờ cast_studio_status theo đúng ids đến khi done rồi gửi file ảnh vào chat. Không yêu cầu chủ vào Studio bấm tạo.',
  'Ưu tiên nhân vật trong thư viện này thay vì tự nghĩ ra nhân vật mới; chủ đã duyệt mặt và giọng.',
  'Dự án Google Flow riêng: nếu nhân vật có flowProject.url, làm việc trong đúng project đó để giữ gọn tài sản và giọng riêng. Có thể dùng flowProject.characterAsset (vd "asset:Chloe") để khoá giọng & nhân vật native trên Flow, hoặc kết hợp ảnh keyframe (first_frame) cho cảnh bán sản phẩm cần chuẩn từng chi tiết.',
  'Ảnh tham chiếu: gọi cast_refs {characters, shot} để lấy đúng ảnh cho từng cảnh (Flow tối đa 3 ảnh: front + góc hợp khung + bối cảnh), rồi đưa vào reference_images và chép refsLine vào prompt. pack = bộ ảnh đã duyệt theo góc.',
  'KHÔNG tả lại khuôn mặt trong prompt khi đã có ảnh; chỉ tả nơi, hành động, trang phục, ánh sáng. Chỉ dùng look khi nhân vật chưa có ảnh.',
  'Ảnh khung đầu có nhân vật: chấm bằng cast_judge trước khi đưa chủ duyệt; dưới ngưỡng thì tạo lại (tối đa 2 lần, đưa issues vào prompt).',
  'Cảnh có nhân vật đó nói: chép voiceBlock nguyên văn ngay sau phần tả cảnh, rồi viết lời theo từng giây (0.0-2.4 s: "…").',
  'Thiết kế nhân vật mới được chủ duyệt thì lưu bằng cast_save (kèm đường dẫn ảnh).',
];
