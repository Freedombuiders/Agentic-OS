// [BW] /api/commerce: tổng quan bán hàng, đơn, tồn kho theo size, kênh sàn, nhập CSV, dữ liệu mẫu.
// Khoá sàn (PUT/DELETE /channels/:id) chỉ quản trị: xem apps/server/src/auth/policy.ts.
import { Hono } from 'hono';
import { comChannelSaveSchema, comCsvImportSchema, comOrderPatchSchema, comSkuPatchSchema, comStockAdjustSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { disconnectChannel, listChannels, saveChannel, syncChannel, syncLog, testChannel } from './channels.js';
import { importCsv } from './csv.js';
import { refreshDemoIfStale, seedDemo } from './demo.js';
import { CommerceError, adjustStock, clearDemo, getOrder, inventory, listOrders, listSkus, patchOrder, patchSku, summary } from './repo.js';

function parse<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, v: unknown): T {
  const r = schema.safeParse(v);
  if (!r.success) throw new CommerceError(r.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
  return r.data;
}

export function commerceRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof CommerceError) return c.json({ error: err.message }, err.status);
    ctx.log(`[commerce] lỗi: ${err instanceof Error ? err.message : 'không rõ'}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  app.get('/summary', (c) => {
    refreshDemoIfStale(db);
    return c.json(summary(db));
  });

  app.get('/orders', (c) => {
    const q = c.req.query();
    return c.json(listOrders(db, {
      channel: q.channel || undefined,
      status: q.status || undefined,
      q: q.q || undefined,
      from: q.from || undefined,
      to: q.to || undefined,
      contactId: q.contactId ? Number(q.contactId) : undefined,
      limit: q.limit ? Number(q.limit) : 50,
      offset: q.offset ? Number(q.offset) : 0,
    }));
  });
  app.get('/orders/:id', (c) => c.json(getOrder(db, Number(c.req.param('id')))));
  app.patch('/orders/:id', async (c) => c.json(patchOrder(db, Number(c.req.param('id')), parse(comOrderPatchSchema, await c.req.json().catch(() => null)))));

  app.get('/inventory', (c) => c.json({ rows: inventory(db) }));
  app.get('/skus', (c) => c.json({ items: listSkus(db) }));
  app.post('/inventory/adjust', async (c) => c.json(adjustStock(db, parse(comStockAdjustSchema, await c.req.json().catch(() => null)))));
  app.patch('/skus/:sku', async (c) => c.json(patchSku(db, c.req.param('sku'), parse(comSkuPatchSchema, await c.req.json().catch(() => null)))));

  app.get('/channels', (c) => c.json({ items: listChannels(ctx), log: syncLog(ctx) }));
  app.put('/channels/:id', async (c) => c.json(saveChannel(ctx, c.req.param('id'), parse(comChannelSaveSchema, await c.req.json().catch(() => null)))));
  app.delete('/channels/:id', (c) => c.json(disconnectChannel(ctx, c.req.param('id'))));
  app.post('/channels/:id/test', async (c) => c.json(await testChannel(ctx, c.req.param('id'))));
  app.post('/channels/:id/sync', async (c) => c.json(await syncChannel(ctx, c.req.param('id'))));

  app.post('/import/csv', async (c) => {
    const body = parse(comCsvImportSchema, await c.req.json().catch(() => null));
    return c.json(importCsv(db, body.channelId, body.csv));
  });

  app.post('/demo', (c) => c.json(seedDemo(db)));
  app.delete('/demo', (c) => c.json(clearDemo(db)));

  return app;
}
