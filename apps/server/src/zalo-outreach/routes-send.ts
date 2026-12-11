// /api/zalo-outreach: ảnh, gửi nhóm theo lịch, chiến dịch 1-1 / kết bạn.
import { Hono } from 'hono';
import { ZgCampaignInputSchema, ZgCampaignPatchSchema, ZgGroupBroadcastInputSchema, ZgRecipientsSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import * as bc from './broadcasts.js';
import * as cp from './campaigns.js';
import { readMedia, saveMedia } from './media.js';

const BAD = 'Dữ liệu không hợp lệ.';

export function outreachSendRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const numId = (s: string): number | null => (/^\d+$/.test(s) ? Number(s) : null);
  const zerr = (e: { issues: { message: string }[] }) => e.issues[0]?.message || BAD;

  // ---------- ảnh ----------
  app.post('/media', async (c) => {
    let body: Record<string, unknown>;
    try { body = await c.req.parseBody(); } catch { return c.json({ error: 'Không đọc được tệp tải lên.' }, 400); }
    const f = body.file;
    if (!(f instanceof File)) return c.json({ error: 'Chọn một tệp ảnh (trường "file").' }, 400);
    const r = await saveMedia(ctx, Buffer.from(await f.arrayBuffer()), f.name, f.type);
    if (!r.ok) return c.json({ error: r.error }, 400);
    return c.json({ media: r.media }, 201);
  });
  app.get('/media/:id', async (c) => {
    const m = await readMedia(ctx, c.req.param('id'));
    if (!m) return c.json({ error: 'Không tìm thấy ảnh.' }, 404);
    return new Response(new Uint8Array(m.data), { headers: { 'Content-Type': m.mime, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
  });

  // ---------- gửi nhóm theo lịch ----------
  const out = <T,>(c: import('hono').Context, r: T | bc.Fail, status: 200 | 201 = 200) =>
    bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json(r, status);

  app.get('/group-broadcasts', async (c) => c.json({ items: await bc.listBroadcasts(ctx) }));
  app.post('/group-broadcasts', async (c) => {
    const p = ZgGroupBroadcastInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return c.json({ error: zerr(p.error) }, 400);
    const r = await bc.createBroadcast(ctx, p.data);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r }, 201);
  });
  // Đặt trước /:id để "runs" không bị hiểu là id.
  app.get('/group-broadcasts/runs/:runId', async (c) => {
    const id = numId(c.req.param('runId'));
    return id === null ? c.json({ error: 'Không tìm thấy lượt gửi.' }, 404) : out(c, await bc.runDetail(ctx, id));
  });
  app.get('/group-broadcasts/:id', async (c) => {
    const id = numId(c.req.param('id'));
    return id === null ? c.json({ error: 'Không tìm thấy chiến dịch gửi nhóm.' }, 404) : out(c, await bc.broadcastDetail(ctx, id));
  });
  app.patch('/group-broadcasts/:id', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch gửi nhóm.' }, 404);
    const p = ZgGroupBroadcastInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return c.json({ error: zerr(p.error) }, 400);
    const r = await bc.updateBroadcast(ctx, id, p.data);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r });
  });
  app.delete('/group-broadcasts/:id', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch gửi nhóm.' }, 404);
    const r = await bc.deleteBroadcast(ctx, id);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ ok: true });
  });
  app.post('/group-broadcasts/:id/activate', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch gửi nhóm.' }, 404);
    const r = await bc.activateBroadcast(ctx, id);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r });
  });
  app.post('/group-broadcasts/:id/pause', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch gửi nhóm.' }, 404);
    const r = await bc.pauseBroadcast(ctx, id);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r });
  });
  app.post('/group-broadcasts/:id/run-now', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch gửi nhóm.' }, 404);
    const r = await bc.runBroadcastNow(ctx, id);
    if (bc.isFail(r)) return c.json({ error: r.error }, r.status);
    const d = await bc.runDetail(ctx, r.runId);
    return bc.isFail(d) ? c.json({ error: d.error }, d.status) : c.json(d, 201);
  });

  // ---------- chiến dịch 1-1 / kết bạn ----------
  app.get('/campaigns', async (c) => c.json({ items: await cp.listCampaigns(ctx) }));
  app.post('/campaigns', async (c) => {
    const p = ZgCampaignInputSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return c.json({ error: zerr(p.error) }, 400);
    const r = await cp.createCampaign(ctx, p.data);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r }, 201);
  });
  app.get('/campaigns/:id', async (c) => {
    const id = numId(c.req.param('id'));
    return id === null ? c.json({ error: 'Không tìm thấy chiến dịch.' }, 404) : out(c, await cp.campaignDetail(ctx, id));
  });
  app.patch('/campaigns/:id', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch.' }, 404);
    const p = ZgCampaignPatchSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return c.json({ error: zerr(p.error) }, 400);
    const r = await cp.patchCampaign(ctx, id, p.data);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r });
  });
  app.delete('/campaigns/:id', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch.' }, 404);
    const r = await cp.deleteCampaign(ctx, id);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ ok: true });
  });
  app.post('/campaigns/:id/targets', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch.' }, 404);
    const p = ZgRecipientsSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return c.json({ error: zerr(p.error) }, 400);
    return out(c, await cp.addTargets(ctx, id, p.data));
  });
  app.post('/campaigns/:id/activate', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch.' }, 404);
    const r = await cp.activateCampaign(ctx, id);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r });
  });
  app.post('/campaigns/:id/pause', async (c) => {
    const id = numId(c.req.param('id'));
    if (id === null) return c.json({ error: 'Không tìm thấy chiến dịch.' }, 404);
    const r = await cp.pauseCampaign(ctx, id);
    return bc.isFail(r) ? c.json({ error: r.error }, r.status) : c.json({ item: r });
  });

  return app;
}
