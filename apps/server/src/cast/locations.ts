// Thư viện bối cảnh (Video Studio › Locations): ảnh cảnh rộng không người theo tỉ lệ, dùng làm tham chiếu chung cho mọi
// cảnh cùng nơi để phòng không bị "bịa lại" mỗi lần. Sinh bằng Nano Banana 3 (mặc định) hoặc ChatGPT, chủ duyệt.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  STUDIO_LOCATION_RATIOS, studioLocationGenerateSchema, studioLocationInputSchema, studioLocationPatchSchema,
  type CastImageEngine, type StudioLocation, type StudioLocationInput,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { defaultImageRunner, type ImageEngineRunner } from './engines.js';

type Ratio = (typeof STUDIO_LOCATION_RATIOS)[number];
interface StoredImage { ratio: Ratio; file: string; status: 'draft' | 'approved' }
interface Row {
  id: string; name: string; description: string; lighting: string; palette: string; notes: string; images_json: string;
  error: string | null; created_at: string; updated_at: string;
}

export class LocationError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 | 502 = 400) {
    super(message);
  }
}

const dirOf = (ctx: ServerContext) => path.join(ctx.dataDir, 'locations');
const now = () => new Date().toISOString();
const generating = new Map<string, Set<Ratio>>();

function stored(r: Row): StoredImage[] {
  try {
    const v = JSON.parse(r.images_json) as StoredImage[];
    return Array.isArray(v) ? v.filter((i) => i && STUDIO_LOCATION_RATIOS.includes(i.ratio) && typeof i.file === 'string') : [];
  } catch {
    return [];
  }
}

function view(ctx: ServerContext, r: Row): StudioLocation {
  return {
    id: r.id, name: r.name, description: r.description, lighting: r.lighting, palette: r.palette, notes: r.notes,
    images: stored(r).map((i) => ({ ratio: i.ratio, path: path.join(dirOf(ctx), i.file), status: i.status })).filter((i) => fs.existsSync(i.path)),
    generating: [...(generating.get(r.id) ?? [])], error: r.error, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

async function rowOf(ctx: ServerContext, id: string): Promise<Row> {
  const r = (await ctx.db.prepare('SELECT * FROM studio_locations WHERE id = ? OR lower(name) = lower(?)').get(id, id)) as Row | undefined;
  if (!r) throw new LocationError(`Không thấy bối cảnh "${id}".`, 404);
  return r;
}

export async function findLocationSafe(ctx: ServerContext, idOrName: string): Promise<StudioLocation | null> {
  try {
    return await getLocation(ctx, idOrName);
  } catch {
    return null;
  }
}

export async function listLocations(ctx: ServerContext): Promise<StudioLocation[]> {
  return ((await ctx.db.prepare('SELECT * FROM studio_locations ORDER BY updated_at DESC').all()) as Row[]).map((r) => view(ctx, r));
}

export async function getLocation(ctx: ServerContext, idOrName: string): Promise<StudioLocation> {
  return view(ctx, await rowOf(ctx, idOrName));
}

async function nameTaken(ctx: ServerContext, name: string, exceptId?: string): Promise<boolean> {
  const r = (await ctx.db.prepare('SELECT id FROM studio_locations WHERE lower(name) = lower(?)').get(name)) as { id: string } | undefined;
  return !!r && r.id !== exceptId;
}

export async function createLocation(ctx: ServerContext, body: unknown): Promise<StudioLocation> {
  const p = studioLocationInputSchema.safeParse(body);
  if (!p.success) throw new LocationError(p.error.issues[0]?.message ?? 'Thông tin bối cảnh không hợp lệ.');
  if (await nameTaken(ctx, p.data.name)) throw new LocationError(`Đã có bối cảnh tên "${p.data.name}".`, 409);
  const id = `loc_${crypto.randomBytes(6).toString('hex')}`;
  const t = now();
  const d = p.data;
  await ctx.db.prepare(`INSERT INTO studio_locations (id, name, description, lighting, palette, notes, images_json, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(id, d.name, d.description, d.lighting, d.palette, d.notes, '[]', t, t);
  return await getLocation(ctx, id);
}

const COLS: Record<keyof StudioLocationInput, string> = { name: 'name', description: 'description', lighting: 'lighting', palette: 'palette', notes: 'notes' };

export async function updateLocation(ctx: ServerContext, id: string, body: unknown): Promise<StudioLocation> {
  const r = await rowOf(ctx, id);
  const p = studioLocationPatchSchema.safeParse(body);
  if (!p.success) throw new LocationError(p.error.issues[0]?.message ?? 'Thông tin bối cảnh không hợp lệ.');
  const sent = body && typeof body === 'object' ? Object.keys(body) : [];
  const entries = Object.entries(p.data).filter(([k]) => sent.includes(k) && k in COLS) as [keyof StudioLocationInput, string][];
  const name = entries.find(([k]) => k === 'name')?.[1];
  if (name && await nameTaken(ctx, name, r.id)) throw new LocationError(`Đã có bối cảnh tên "${name}".`, 409);
  if (entries.length) {
    await ctx.db.prepare(`UPDATE studio_locations SET ${entries.map(([k]) => `${COLS[k]} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...entries.map(([, v]) => v), now(), r.id);
  }
  return await getLocation(ctx, r.id);
}

export async function deleteLocation(ctx: ServerContext, id: string): Promise<void> {
  const r = await rowOf(ctx, id);
  await ctx.db.prepare('DELETE FROM studio_locations WHERE id = ?').run(r.id);
  for (const i of stored(r)) fs.rmSync(path.join(dirOf(ctx), i.file), { force: true });
}

async function saveImages(ctx: ServerContext, id: string, images: StoredImage[], error: string | null = null): Promise<void> {
  await ctx.db.prepare('UPDATE studio_locations SET images_json = ?, error = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(images), error, now(), id);
}

/** Đặt ảnh cho một tỉ lệ (thay ảnh cũ). */
export async function setLocationImage(ctx: ServerContext, id: string, ratio: Ratio, src: string | Buffer, status: 'draft' | 'approved' = 'draft'): Promise<StudioLocation> {
  const r = await rowOf(ctx, id);
  const ext = typeof src === 'string' ? path.extname(src).slice(1) || 'png' : 'png';
  const file = `${r.id}-${ratio.replace(':', 'x')}-${Date.now().toString(36)}.${ext}`;
  fs.mkdirSync(dirOf(ctx), { recursive: true });
  if (typeof src === 'string') fs.copyFileSync(src, path.join(dirOf(ctx), file));
  else fs.writeFileSync(path.join(dirOf(ctx), file), src);
  const old = stored(r);
  for (const i of old.filter((x) => x.ratio === ratio)) fs.rmSync(path.join(dirOf(ctx), i.file), { force: true });
  await saveImages(ctx, r.id, [...old.filter((x) => x.ratio !== ratio), { ratio, file, status }]);
  return await getLocation(ctx, r.id);
}

export async function approveLocationImage(ctx: ServerContext, id: string, ratio: Ratio, approved: boolean): Promise<StudioLocation> {
  const r = await rowOf(ctx, id);
  const imgs = stored(r);
  if (!imgs.some((i) => i.ratio === ratio)) throw new LocationError(`Chưa có ảnh ${ratio}.`, 404);
  await saveImages(ctx, r.id, imgs.map((i) => (i.ratio === ratio ? { ...i, status: approved ? 'approved' : 'draft' } : i)), r.error);
  return await getLocation(ctx, r.id);
}

/** Prompt ảnh bối cảnh: cảnh rộng, không người, thấy nguồn sáng và các chi tiết dễ kiểm. */
export function locationPrompt(l: Pick<StudioLocationInput, 'name' | 'description' | 'lighting' | 'palette'>): string {
  return [
    `Photorealistic establishing wide shot of a location with NO people in it: ${(l.description || l.name).trim().replace(/\.?$/, '.')}`,
    l.lighting.trim() ? `Lighting: ${l.lighting.trim().replace(/\.?$/, '.')}` : 'Natural, motivated lighting with a clearly visible light source.',
    l.palette.trim() ? `Colour palette: ${l.palette.trim().replace(/\.?$/, '.')}` : '',
    'Show the whole space and 3-4 distinctive, easy-to-recognise details. Eye-level camera, sharp focus, realistic textures.',
    'No people, no text, no logo, no watermark.',
  ].filter(Boolean).join(' ');
}

/** Sinh ảnh cho các tỉ lệ (chạy nền). Trả ngay; `done` xong khi hết việc. */
export async function generateLocation(ctx: ServerContext, id: string, body: unknown, run: ImageEngineRunner = defaultImageRunner): Promise<{ location: StudioLocation; done: Promise<void> }> {
  const r = await rowOf(ctx, id);
  const p = studioLocationGenerateSchema.safeParse(body ?? {});
  if (!p.success) throw new LocationError(p.error.issues[0]?.message ?? 'Yêu cầu không hợp lệ.');
  if (!r.description.trim()) throw new LocationError('Tả bối cảnh (tiếng Anh) trước khi sinh ảnh.');
  if (generating.get(r.id)?.size) throw new LocationError('Đang sinh ảnh cho bối cảnh này.', 409);
  const engine: CastImageEngine = p.data.engine ?? 'nano-banana-3';
  const set = new Set<Ratio>(p.data.ratios);
  generating.set(r.id, set);
  const done = (async () => {
    let error: string | null = null;
    try {
      for (const ratio of p.data.ratios) {
        try {
          const out = await run(ctx, engine, locationPrompt(r), [], ratio);
          try {
            await setLocationImage(ctx, r.id, ratio, out.file);
          } finally {
            out.cleanup();
          }
        } catch (e) {
          error = `${ratio}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300);
        }
        set.delete(ratio);
      }
    } finally {
      generating.delete(r.id);
      try {
        const cur = await rowOf(ctx, r.id);
        await saveImages(ctx, r.id, stored(cur), error);
      } catch { /* đã xoá */ }
    }
  })();
  return { location: await getLocation(ctx, r.id), done };
}

/** Ảnh đã duyệt theo tỉ lệ (ưu tiên đúng tỉ lệ, không có thì tỉ lệ còn lại). */
export function locationImageFor(l: StudioLocation, ratio: Ratio = '9:16'): string | null {
  const ok = l.images.filter((i) => i.status === 'approved');
  return (ok.find((i) => i.ratio === ratio) ?? ok[0])?.path ?? null;
}

export function locationForBot(l: StudioLocation) {
  return {
    id: l.id, name: l.name, description: l.description, lighting: l.lighting || null, palette: l.palette || null,
    images: l.images.filter((i) => i.status === 'approved').map((i) => ({ ratio: i.ratio, path: i.path })), notes: l.notes || null,
  };
}

export async function locationImageFile(ctx: ServerContext, id: string, ratio: Ratio): Promise<string> {
  const l = await getLocation(ctx, id);
  const hit = l.images.find((i) => i.ratio === ratio);
  if (!hit) throw new LocationError('Chưa có ảnh.', 404);
  return hit.path;
}
