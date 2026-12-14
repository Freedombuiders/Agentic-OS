// API Xưởng UGC (mount tại /api/ugc).
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { ZodError, z } from 'zod';
import { UGC_HUNT_STATUSES, ugcApproveSchema, ugcHuntItemInputSchema, ugcHuntRunSchema, ugcJobCreateSchema, type UgcHuntStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { AgentTaskDeps } from '../agent-tasks/service.js';
import { regularFile, serveRanged, VIDEO_TYPES } from '../studio/routes.js';
import {
  addHunt, approveUgcJob, cancelUgcJob, createUgcJob, deleteHunt, deleteUgcJob, dispatchUgcJob, getUgcJob, keyframeFile, listHunt,
  listUgcJobs, runHunt, setHuntStatus, setUgcBot, ugcSettings, UgcError,
} from './service.js';
import { ensureUgcBot } from './bot.js';
import { GenbotLinkError } from '../genbot/bots.js';

const IMG_TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

export function ugcRoutes(ctx: ServerContext, deps: AgentTaskDeps = {}): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof UgcError) return c.json({ error: e.message }, e.status);
    if (e instanceof GenbotLinkError) return c.json({ error: e.message }, e.status as 400 | 403 | 404 | 409 | 500 | 502 | 503);
    if (e instanceof ZodError) return c.json({ error: e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    ctx.log(`ugc: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  const body = async (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => ({}));

  r.get('/settings', (c) => c.json(ugcSettings(ctx)));
  r.put('/settings', async (c) => {
    const b = z.object({ botId: z.string().min(1).nullable() }).parse(await body(c));
    return c.json(await setUgcBot(ctx, b.botId));
  });

  /** Tạo/cập nhật bot ugc-clone-video trong GenBot (cần AIOS đã ghép đôi GenBot) và chọn làm bot Xưởng UGC. */
  r.post('/bot/ensure', async (c) => c.json(await ensureUgcBot(ctx)));

  r.get('/jobs', async (c) => c.json(await listUgcJobs(ctx)));
  r.post('/jobs', async (c) => c.json(await createUgcJob(ctx, ugcJobCreateSchema.parse(await body(c)), deps), 201));
  r.get('/jobs/:id', async (c) => c.json(await getUgcJob(ctx, c.req.param('id'))));
  r.post('/jobs/:id/dispatch', async (c) => c.json(await dispatchUgcJob(ctx, c.req.param('id'), deps)));
  r.post('/jobs/:id/approve', async (c) => c.json(await approveUgcJob(ctx, c.req.param('id'), ugcApproveSchema.parse(await body(c)), deps)));
  r.post('/jobs/:id/cancel', async (c) => c.json(await cancelUgcJob(ctx, c.req.param('id'))));
  r.delete('/jobs/:id', async (c) => { await deleteUgcJob(ctx, c.req.param('id')); return c.json({ ok: true }); });
  r.get('/jobs/:id/keyframes/:scene', async (c) => {
    const file = await keyframeFile(ctx, c.req.param('id'), Number(c.req.param('scene')));
    const type = IMG_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    return new Response(fs.readFileSync(file), { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=60' } });
  });
  r.get('/jobs/:id/video', async (c) => {
    const j = await getUgcJob(ctx, c.req.param('id'));
    const type = j.outputPath ? VIDEO_TYPES[path.extname(j.outputPath).toLowerCase()] : undefined;
    const st = regularFile(j.outputPath);
    if (!j.outputPath || !st || !type) throw new UgcError('Chưa có video.', 404);
    return serveRanged(c, j.outputPath, st.size, type);
  });

  r.get('/hunt', async (c) => {
    const s = c.req.query('status');
    return c.json(await listHunt(ctx, (UGC_HUNT_STATUSES as readonly string[]).includes(s ?? '') ? (s as UgcHuntStatus) : undefined));
  });
  r.post('/hunt', async (c) => {
    const b = z.object({ items: z.array(ugcHuntItemInputSchema).min(1).max(50) }).parse(await body(c));
    return c.json(await addHunt(ctx, b.items, 'manual'), 201);
  });
  r.post('/hunt/run', async (c) => c.json(await runHunt(ctx, ugcHuntRunSchema.parse(await body(c)), deps)));
  r.patch('/hunt/:id', async (c) => {
    const b = z.object({ status: z.enum(UGC_HUNT_STATUSES) }).parse(await body(c));
    return c.json(await setHuntStatus(ctx, c.req.param('id'), b.status));
  });
  r.delete('/hunt/:id', async (c) => { await deleteHunt(ctx, c.req.param('id')); return c.json({ ok: true }); });
  return r;
}
