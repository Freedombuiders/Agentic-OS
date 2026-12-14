// /api/crm: CRM thông thường (khách, công ty, cơ hội, hợp đồng, hoạt động, việc).
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { ServerContext } from '../context.js';
import * as repo from './repo.js';
import { CrmError } from './repo.js';
import { EXPORT_KINDS, exportCsv, importRows } from './io.js';
import { import10x } from './import-10x.js';

export function crmRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof CrmError) return c.json({ error: err.message }, err.status);
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: 'Dữ liệu bị trùng (mã đã tồn tại).' }, 409);
    ctx.log(`[crm] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const b = await c.req.json().catch(() => null);
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new CrmError('Dữ liệu gửi lên không hợp lệ.');
    return b as Record<string, unknown>;
  };
  const optBody = async (c: Context): Promise<Record<string, unknown>> => {
    const b = await c.req.json().catch(() => ({}));
    return b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  };
  const id = (c: Context, name = 'id'): number => {
    const n = Number(c.req.param(name));
    if (!Number.isInteger(n) || n <= 0) throw new CrmError('Mã không hợp lệ.', 404);
    return n;
  };
  const query = (c: Context): Record<string, unknown> => c.req.query();

  // cài đặt + thống kê
  app.get('/settings', async (c) => c.json(await repo.getSettings(db)));
  app.put('/settings', async (c) => c.json(await repo.saveSettings(db, await body(c))));
  app.get('/stats', async (c) => c.json(await repo.stats(db, c.req.query('from'), c.req.query('to'))));

  // khách
  app.get('/contacts', async (c) => c.json(await repo.listContacts(db, query(c))));
  app.get('/contacts/duplicates', async (c) => {
    const x = c.req.query();
    return c.json(await repo.findDuplicates(db, { phone: x.phone, email: x.email, excludeId: x.excludeId ? Number(x.excludeId) : undefined }));
  });
  app.post('/contacts/merge', async (c) => {
    const b = await body(c);
    return c.json(await repo.mergeContacts(db, Number(b.keepId), Number(b.mergeId)));
  });
  app.post('/contacts', async (c) => c.json(await repo.createContact(db, await body(c)), 201));
  app.get('/contacts/:id', async (c) => c.json(await repo.contactDetail(db, id(c))));
  app.patch('/contacts/:id', async (c) => c.json(await repo.updateContact(db, id(c), await body(c))));
  app.delete('/contacts/:id', async (c) => {
    await repo.setDeleted(db, 'crm_contacts', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/contacts/:id/restore', async (c) => {
    await repo.setDeleted(db, 'crm_contacts', id(c), false);
    return c.json(await repo.getContact(db, id(c)));
  });
  app.post('/contacts/:id/links', async (c) => {
    await repo.addLink(db, id(c), await body(c));
    return c.json({ ok: true });
  });
  app.delete('/contacts/:id/links', async (c) => {
    await repo.removeLink(db, id(c), await body(c));
    return c.json({ ok: true });
  });

  // công ty
  app.get('/companies', async (c) => c.json(await repo.listCompanies(db, query(c))));
  app.post('/companies', async (c) => c.json(await repo.createCompany(db, await body(c)), 201));
  app.get('/companies/:id', async (c) => c.json(await repo.companyDetail(db, id(c))));
  app.patch('/companies/:id', async (c) => c.json(await repo.updateCompany(db, id(c), await body(c))));
  app.delete('/companies/:id', async (c) => {
    await repo.setDeleted(db, 'crm_companies', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/companies/:id/restore', async (c) => {
    await repo.setDeleted(db, 'crm_companies', id(c), false);
    return c.json(await repo.getCompanyRow(db, id(c)));
  });

  // cơ hội
  app.get('/deals', async (c) => c.json(await repo.listDeals(db, query(c))));
  app.post('/deals', async (c) => c.json(await repo.createDeal(db, await body(c)), 201));
  app.get('/deals/:id', async (c) => c.json(await repo.getDeal(db, id(c))));
  app.patch('/deals/:id', async (c) => c.json(await repo.updateDeal(db, id(c), await body(c))));
  app.delete('/deals/:id', async (c) => {
    await repo.setDeleted(db, 'crm_deals', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/deals/:id/restore', async (c) => {
    await repo.setDeleted(db, 'crm_deals', id(c), false);
    return c.json(await repo.getDeal(db, id(c)));
  });

  // hợp đồng + đợt thanh toán
  app.get('/contracts', async (c) => c.json(await repo.listContracts(db, query(c))));
  app.post('/contracts', async (c) => c.json(await repo.createContract(db, await body(c)), 201));
  app.get('/contracts/:id', async (c) => c.json(await repo.getContract(db, id(c))));
  app.patch('/contracts/:id', async (c) => c.json(await repo.updateContract(db, id(c), await body(c))));
  app.delete('/contracts/:id', async (c) => {
    await repo.setDeleted(db, 'crm_contracts', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/contracts/:id/restore', async (c) => {
    await repo.setDeleted(db, 'crm_contracts', id(c), false);
    return c.json(await repo.getContract(db, id(c)));
  });
  app.post('/payments/:id/pay', async (c) => c.json(await repo.payPayment(db, id(c), await optBody(c), false)));
  app.post('/payments/:id/unpay', async (c) => c.json(await repo.payPayment(db, id(c), {}, true)));

  // hoạt động
  app.get('/activities', async (c) => c.json(await repo.listActivities(db, query(c))));
  app.post('/activities', async (c) => c.json(await repo.createActivity(db, await body(c)), 201));
  app.patch('/activities/:id', async (c) => c.json(await repo.updateActivity(db, id(c), await body(c))));
  app.delete('/activities/:id', async (c) => {
    await repo.deleteActivity(db, id(c));
    return c.json({ ok: true });
  });

  // việc cần làm
  app.get('/tasks', async (c) => c.json(await repo.listTasks(db, query(c))));
  app.post('/tasks', async (c) => c.json(await repo.createTask(db, await body(c)), 201));
  app.patch('/tasks/:id', async (c) => c.json(await repo.updateTask(db, id(c), await body(c))));
  app.delete('/tasks/:id', async (c) => {
    await repo.deleteTask(db, id(c));
    return c.json({ ok: true });
  });

  // xuất / nhập
  app.get('/export/:file', async (c) => {
    const m = /^(\w+)\.csv$/.exec(c.req.param('file'));
    const kind = m?.[1] ?? '';
    if (!(EXPORT_KINDS as readonly string[]).includes(kind)) throw new CrmError('Loại xuất không hợp lệ.', 404);
    return new Response(await exportCsv(db, kind), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="crm-${kind}.csv"` },
    });
  });
  app.post('/import/10x', async (c) => {
    const b = await body(c);
    return c.json(await import10x(db, typeof b.dir === 'string' ? b.dir : ''));
  });
  app.post('/import/:kind', async (c) => {
    const b = await body(c);
    return c.json(await importRows(db, c.req.param('kind'), b.rows as Record<string, unknown>[], b.mode === 'update' ? 'update' : 'skip'));
  });

  return app;
}
