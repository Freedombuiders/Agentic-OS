import type { Context } from 'hono';
import { z } from 'zod';
import { defineModule, type ModuleContext } from '../../../src/modules/sdk.js';
import type { BrainChanged } from '../../../src/shared/notes.js';
import { ConflictResolveError, type CrmExporter } from './exporter.js';
import { OrderError, OrderInput, OrderPatch } from './orders.js';
import { crmServices, dropServices } from './service.js';
import { conflictDto, customerDetail, customerRow, orderDto, scoreDto } from './views.js';

/** how often the exporter looks at care's change feed (a new customer shows up as a note within a few seconds) */
const POLL_MS = 3_000;

const stopped = new WeakSet<ModuleContext>();

export function crmExporter(ctx: ModuleContext): CrmExporter {
  return crmServices(ctx).exporter;
}

const errMsg = (err: unknown) => (err instanceof Error ? err.message : String(err));

const tick = async (ctx: ModuleContext) => {
  if (stopped.has(ctx)) return;
  const r = await crmExporter(ctx)
    .run()
    .catch((err) => {
      ctx.log.warn({ err: errMsg(err) }, 'crm: lượt xuất ghi chú lỗi');
      return undefined;
    });
  if (r && (r.imported.length || r.conflicts.length)) ctx.events.emit('customers.changed', { imported: r.imported, conflicts: r.conflicts });
};

const json = async (c: Context): Promise<unknown> => c.req.json().catch(() => undefined);
const fail = (c: Context, status: 400 | 404 | 409, code: string, message: string) => c.json({ error: { code, message } }, status);
const zodText = (e: z.ZodError) => e.issues.map((i) => i.message).slice(0, 3).join('; ');

function orderFail(c: Context, err: unknown) {
  if (err instanceof OrderError) return fail(c, err.code === 'not_found' ? 404 : err.code === 'conflict' ? 409 : 400, err.code, err.message);
  throw err;
}

const Ease = z.object({ ease: z.number().min(0).max(10).nullable() }).strict();
const Resolve = z.object({ keep: z.enum(['app', 'note']) }).strict();
const Portrait = z.object({ agentId: z.string().min(1).max(200).nullable().optional() }).strict();

export default defineModule({
  // No actions: agents cannot record orders, rate customers, change weights or settle conflicts. Every write route
  // below is under /api/m/crm/*, an owner route (src/api/owner.ts).

  routes(app, ctx) {
    const s = () => crmServices(ctx);
    const folderIdOf = () => s().folderId() ?? null;
    const unavailable = (c: Context) => fail(c, 409, 'unavailable', 'Module Chăm sóc khách hàng chưa bật.');

    app.get('/status', (c) => c.json(crmExporter(ctx).status()));

    app.get('/customers', (c) => {
      const care = s().care();
      if (!care) return unavailable(c);
      const limit = Math.min(Math.max(Number(c.req.query('limit')) || 50, 1), 200);
      const page = care.list({ after: c.req.query('after') || null, limit });
      const ex = crmExporter(ctx);
      const conflicted = new Set(s().sync.openAll().map((x) => x.customer_id));
      return c.json({
        items: page.items.map((v) => customerRow(v, ex.indexRow(v.id), folderIdOf(), { hang: s().ranking.rankOf(v.id), xungDot: conflicted.has(v.id) })),
        next: page.next,
      });
    });

    app.get('/customers/:id', (c) => {
      const care = s().care();
      if (!care) return unavailable(c);
      const id = c.req.param('id');
      const v = care.get(id);
      if (!v) return fail(c, 404, 'not_found', 'Không tìm thấy khách này.');
      const now = Date.now();
      const top = s().top();
      const row = s().ranking.compute().rows.find((r) => r.id === id);
      const look = top.lookalikes.find((m) => m.id === id);
      const conflicts = crmExporter(ctx).conflictsOf(id).map(conflictDto);
      const dataTraits = top.traits.filter((t) => t.source === 'du-lieu').length;
      return c.json(
        customerDetail(v, care.history(id, 20), crmExporter(ctx).indexRow(id), folderIdOf(), {
          hang: row?.rank ?? null,
          xungDot: conflicts.length > 0,
          donHang: s().orders.forCustomer(id).map((o) => orderDto(o, now)),
          diem: scoreDto(row, s().ranking.ease(id)),
          xungDotGiaiDoan: conflicts,
          // only for someone who has not bought yet, and only when group A has data traits to compare with
          giongNhomA: !row && dataTraits ? (look ? { matched: look.matched, of: look.of } : { matched: 0, of: dataTraits }) : null,
        }),
      );
    });

    // ---- orders (owner only: /api/m/crm/* is an owner route)

    app.post('/orders', async (c) => {
      const p = OrderInput.safeParse(await json(c));
      if (!p.success) return fail(c, 400, 'bad_request', zodText(p.error));
      const care = s().care();
      if (!care) return unavailable(c);
      if (!care.get(p.data.customerId)) return fail(c, 404, 'not_found', 'Không tìm thấy khách này.');
      try {
        const o = s().orders.add(p.data);
        ctx.audit.log('crm.order.add', o.id, { customerId: o.customerId, amount: o.amount }, 'owner');
        await s().afterDataChange();
        return c.json(orderDto(o, Date.now()), 201);
      } catch (err) {
        return orderFail(c, err);
      }
    });

    app.put('/orders/:id', async (c) => {
      const p = OrderPatch.safeParse(await json(c));
      if (!p.success) return fail(c, 400, 'bad_request', zodText(p.error));
      try {
        const o = s().orders.update(c.req.param('id'), p.data);
        ctx.audit.log('crm.order.update', o.id, { customerId: o.customerId, amount: o.amount }, 'owner');
        await s().afterDataChange();
        return c.json(orderDto(o, Date.now()));
      } catch (err) {
        return orderFail(c, err);
      }
    });

    app.delete('/orders/:id', async (c) => {
      const rev = Number(c.req.query('expectedRevision'));
      if (!Number.isInteger(rev) || rev < 1) return fail(c, 400, 'bad_request', 'Thiếu expectedRevision.');
      try {
        const o = s().orders.remove(c.req.param('id'), rev);
        ctx.audit.log('crm.order.delete', o.id, { customerId: o.customerId }, 'owner');
        await s().afterDataChange();
        return c.json({ ok: true });
      } catch (err) {
        return orderFail(c, err);
      }
    });

    // ---- ranking

    app.put('/customers/:id/ease', async (c) => {
      const p = Ease.safeParse(await json(c));
      if (!p.success) return fail(c, 400, 'bad_request', 'Điểm dễ phục vụ là số từ 0 đến 10, hoặc để trống.');
      const care = s().care();
      if (!care) return unavailable(c);
      const id = c.req.param('id');
      if (!care.get(id)) return fail(c, 404, 'not_found', 'Không tìm thấy khách này.');
      s().ranking.setEase(id, p.data.ease);
      await s().afterDataChange();
      return c.json({ ok: true, ease: p.data.ease });
    });

    app.get('/top', (c) => c.json(s().top()));

    app.put('/weights', async (c) => {
      try {
        const w = s().setWeights(await json(c));
        await s().afterDataChange();
        return c.json({ ok: true, weights: w });
      } catch (err) {
        if ((err as { code?: string }).code === 'bad_request') return fail(c, 400, 'bad_request', errMsg(err));
        throw err;
      }
    });

    app.post('/portrait', async (c) => {
      const p = Portrait.safeParse((await json(c)) ?? {});
      if (!p.success) return fail(c, 400, 'bad_request', 'Yêu cầu không hợp lệ.');
      const r = await s().refreshPortrait({ agentId: p.data.agentId ?? null });
      ctx.events.emit('customers.changed', {});
      return c.json(r);
    });

    // ---- giai_doan conflicts

    app.get('/conflicts', (c) => {
      const care = s().care();
      const name = (id: string) => care?.get(id)?.displayName ?? id;
      return c.json({ items: crmExporter(ctx).conflicts().map((x) => ({ ...conflictDto(x), customerId: x.customer_id, ten: name(x.customer_id) })) });
    });

    app.post('/conflicts/:id/resolve', async (c) => {
      const p = Resolve.safeParse(await json(c));
      if (!p.success) return fail(c, 400, 'bad_request', 'Chọn giữ giá trị của app (app) hoặc của ghi chú (note).');
      const id = Number(c.req.param('id'));
      if (!Number.isInteger(id)) return fail(c, 404, 'not_found', 'Không tìm thấy mục khác nhau này.');
      try {
        const r = await crmExporter(ctx).resolveConflict(id, p.data.keep);
        ctx.audit.log('crm.conflict.resolve', String(id), { keep: p.data.keep, customerId: r.customer_id }, 'owner');
        ctx.events.emit('customers.changed', {});
        return c.json(conflictDto(r));
      } catch (err) {
        if (err instanceof ConflictResolveError) return fail(c, err.code === 'not_found' ? 404 : err.code === 'conflict' ? 409 : 400, err.code, err.message);
        throw err;
      }
    });
  },

  start(ctx) {
    stopped.delete(ctx);
    // a note edited outside the app (Obsidian, the in-app editor): its giai_doan may need to reach care now, not at the
    // next poll; a new gioi_thieu_boi may change the ranks
    ctx.events.on('brain:changed', (payload) => {
      const e = payload as BrainChanged;
      if (stopped.has(ctx) || !e || typeof e.folderId !== 'string' || !Array.isArray(e.paths)) return;
      if (e.by === 'module:crm') return;
      const svc = crmServices(ctx);
      if (e.folderId !== svc.folderId()) return;
      if (!e.paths.some((p) => typeof p === 'string' && p.startsWith('khach-hang/'))) return;
      void (async () => {
        try {
          const r = await svc.exporter.notesChanged(e.folderId, e.paths);
          if (r && (r.imported.length || r.conflicts.length)) ctx.events.emit('customers.changed', { imported: r.imported, conflicts: r.conflicts });
          if (svc.ranking.recompute().length) await svc.exporter.run();
        } catch (err) {
          ctx.log.warn({ err: errMsg(err) }, 'crm: đọc thay đổi ghi chú khách lỗi');
        }
      })();
    });
    // never block startup: the first full export runs in the background, in batches
    setImmediate(() => void tick(ctx));
    ctx.schedule.every('export-notes', POLL_MS, () => tick(ctx));
    // the portrait note follows the data once a week even when nobody presses the button (no bot pass)
    ctx.schedule.every('portrait-weekly', '0 7 * * 1', async () => {
      const svc = crmServices(ctx);
      if (svc.orders.count() === 0) return;
      await svc.refreshPortrait({}).catch((err) => ctx.log.warn({ err: errMsg(err) }, 'crm: cập nhật chân dung hằng tuần lỗi'));
    });
  },

  async stop(ctx) {
    stopped.add(ctx);
    await dropServices(ctx)?.exporter.stop();
  },
});
