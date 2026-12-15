// /api/channels: tổng quan kênh, hồ sơ kênh, chuyển brand, giao bot đề xuất ý tưởng cho kênh sắp hết bài.
import { z } from 'zod';
import { channelFeed, channelsForKol, tagKey } from './feed.js';
import { settingsOf } from '../pg/settings.js';
import { Hono } from 'hono';
import { channelProfilePatchSchema, channelProfileSchema, type AgentTask } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BrainError } from '../brain/errors.js';
import type { AgentTaskDeps } from '../agent-tasks/service.js';
import { saveCatalog } from '../marketing/workspace/store.js';
import { dispatchChannelIdeas, type KaneDeps } from '../kane/jobs.js';
import { brandOfChannels, getProfile, safeCatalog, saveProfile } from './profiles.js';
import { channelsOverview, getChannelOverview, lowChannels } from './service.js';

export class ChannelError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 409 | 500 | 502 = 400) {
    super(message);
  }
}

/** Đổi profile của kênh (hợp nhất patch) và chuyển brand nếu có brandId. Trả tổng quan mới. */
export async function updateChannelProfile(ctx: ServerContext, id: string, patchRaw: unknown, isAdmin: boolean) {
  const exists = await ctx.db.prepare('SELECT 1 FROM mkt_channels WHERE id = ?').get(id);
  if (!exists) throw new ChannelError('Không tìm thấy kênh.', 404);
  const parsed = channelProfilePatchSchema.safeParse(patchRaw);
  if (!parsed.success) throw new ChannelError(`Hồ sơ kênh không hợp lệ${parsed.error.issues[0]?.message ? ` (${parsed.error.issues[0].path.join('.')}: ${parsed.error.issues[0].message})` : ''}.`);
  // partial() vẫn điền mặc định cho trường vắng: chỉ lấy các trường client thật sự gửi.
  const sent = new Set(Object.keys((patchRaw && typeof patchRaw === 'object' ? patchRaw : {}) as object));
  const { brandId, ...all } = parsed.data;
  const patch = Object.fromEntries(Object.entries(all).filter(([k]) => sent.has(k)));
  const brandSent = sent.has('brandId');
  if (brandSent && !isAdmin) throw new ChannelError('Chuyển kênh sang brand khác chỉ quản trị viên làm được.', 403);

  const { catalog, folderId, hash } = await safeCatalog(ctx);
  const merged = channelProfileSchema.parse({ ...(await getProfile(ctx, id)).profile, ...patch });
  // Nhân vật / diện mạo / giọng phải có trong hồ sơ Brain.
  if (merged.personaId) {
    const persona = catalog.personas.find((p) => p.id === merged.personaId);
    if (!persona) throw new ChannelError(`Nhân vật "${merged.personaId}" không có trong hồ sơ Brain.`);
    if (merged.lookId && !persona.looks.some((l) => l.id === merged.lookId)) throw new ChannelError(`Diện mạo "${merged.lookId}" không thuộc nhân vật ${persona.name}.`);
    if (merged.voiceId && !persona.voices.some((v) => v.id === merged.voiceId)) throw new ChannelError(`Giọng "${merged.voiceId}" không thuộc nhân vật ${persona.name}.`);
  } else if (merged.lookId || merged.voiceId) {
    const ok = (key: 'looks' | 'voices', v: string | null) => !v || catalog.personas.some((p) => p[key].some((x) => x.id === v));
    if (!ok('looks', merged.lookId)) throw new ChannelError(`Diện mạo "${merged.lookId}" không có trong hồ sơ Brain.`);
    if (!ok('voices', merged.voiceId)) throw new ChannelError(`Giọng "${merged.voiceId}" không có trong hồ sơ Brain.`);
  }

  if (brandSent) {
    if (!folderId) throw new ChannelError('Chưa có kho Brain để lưu thương hiệu của kênh.', 409);
    if (brandId != null && !catalog.brands.some((b) => b.id === brandId)) throw new ChannelError(`Không có thương hiệu "${brandId}".`, 404);
    const next = {
      ...catalog,
      brands: catalog.brands.map((b) => {
        const rest = b.channelIds.filter((c) => c !== id);
        return b.id === brandId ? { ...b, channelIds: [...rest, id] } : { ...b, channelIds: rest };
      }),
    };
    try {
      await saveCatalog(ctx, folderId, hash, next);
    } catch (e) {
      if (e instanceof BrainError) throw new ChannelError(e.message, e.status === 404 ? 404 : 409);
      throw e;
    }
  }
  await saveProfile(ctx, id, merged);
  return (await getChannelOverview(ctx, id))!;
}

export async function topUpChannels(ctx: ServerContext, channelIds: string[] | undefined, count: number, deps: KaneDeps = {}): Promise<{ tasks: AgentTask[]; errors: string[] }> {
  const all = (await channelsOverview(ctx)).channels;
  const picked = channelIds?.length ? all.filter((c) => channelIds.includes(c.channel.id)) : lowChannels(all);
  const byBrand = new Map<string, string[]>();
  for (const c of picked) byBrand.set(c.brandId ?? '', [...(byBrand.get(c.brandId ?? '') ?? []), c.channel.id]);
  const tasks: AgentTask[] = [];
  const errors: string[] = [];
  for (const [brand, ids] of byBrand) {
    try {
      tasks.push(await dispatchChannelIdeas(ctx, ids, count, deps));
    } catch (e) {
      errors.push(`${brand ? `Brand ${brand}` : 'Kênh chưa gán brand'}: ${(e as Error).message}`);
    }
  }
  return { tasks, errors };
}

/** Mount tại /api/channels. */
export function channelsRoutes(ctx: ServerContext, deps: AgentTaskDeps = {}): Hono {
  const r = new Hono();
  const kdeps = deps as KaneDeps;

  r.onError((e, c) => {
    if (e instanceof ChannelError) return c.json({ error: e.message }, e.status);
    ctx.log(`channels: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  const count = (v: unknown) => Math.min(20, Math.max(1, Math.floor(Number(v)) || 5));
  // Không có principal (kiểm thử, kết nối nội bộ) coi như quản trị.
  const isAdmin = (c: { get: (k: string) => unknown }) => {
    const p = c.get('principal') as { role?: string } | undefined;
    return !p || p.role === 'admin';
  };

  r.get('/', async (c) => c.json(await channelsOverview(ctx)));

  r.post('/top-up', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { channelIds?: unknown; count?: unknown } | null;
    const ids = Array.isArray(body?.channelIds) ? body.channelIds.filter((x): x is string => typeof x === 'string') : undefined;
    return c.json(await topUpChannels(ctx, ids, count(body?.count), kdeps));
  });

  const feed = async (id: string) => {
    if (!await ctx.db.prepare('SELECT 1 FROM mkt_channels WHERE id=?').get(id)) throw new ChannelError('Không tìm thấy kênh.', 404);
    return channelFeed(ctx, id);
  };
  r.get('/by-kol/:kol', async c => c.json(await channelsForKol(ctx, c.req.param('kol'))));
  r.get('/:id/feed', async c => c.json(await feed(c.req.param('id'))));
  r.put('/:id/feed/kols', async c => {
    if (!isAdmin(c)) throw new ChannelError('Chỉ quản trị viên được gắn KOL.', 403);
    const input = z.object({ entry: z.string().min(1).max(1024), ids: z.array(z.string().min(1).max(120)).max(30) }).safeParse(await c.req.json().catch(() => null));
    if (!input.success) throw new ChannelError('Danh sách KOL không hợp lệ.');
    const channel = c.req.param('id');
    const data = await feed(channel);
    const { entry, ids } = input.data;
    if (entry !== 'channel' && !data.entries.some(e => e.id === entry)) throw new ChannelError('Bài không thuộc kênh.', 404);
    if (ids.some(id => !data.kols.some(k => k.id === id))) throw new ChannelError('Không tìm thấy KOL.');
    await settingsOf(ctx.db).set(tagKey(channel, entry), JSON.stringify([...new Set(ids)]));
    return c.json({ ok: true });
  });

  r.get('/:id', async (c) => {
    const o = await getChannelOverview(ctx, c.req.param('id'));
    if (!o) throw new ChannelError('Không tìm thấy kênh.', 404);
    return c.json(o);
  });

  r.put('/:id/profile', async (c) => {
    const body = await c.req.json().catch(() => null);
    return c.json(await updateChannelProfile(ctx, c.req.param('id'), body, isAdmin(c)));
  });

  r.post('/:id/ideas', async (c) => {
    const id = c.req.param('id');
    if (!(await getChannelOverview(ctx, id))) throw new ChannelError('Không tìm thấy kênh.', 404);
    const body = (await c.req.json().catch(() => null)) as { count?: unknown } | null;
    try {
      return c.json({ task: await dispatchChannelIdeas(ctx, [id], count(body?.count), kdeps) });
    } catch (e) {
      throw new ChannelError((e as Error).message, ((e as { status?: number }).status as 400 | 404 | 409 | 502 | undefined) ?? 400);
    }
  });

  return r;
}
