// /api/crm: CRM thông thường (khách, công ty, cơ hội, hợp đồng, hoạt động, việc).
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { ServerContext } from '../context.js';
import { principalRef, type Principal } from '../auth/types.js';
import * as repo from './repo.js';
import { CrmError } from './repo.js';
import { EXPORT_KINDS, exportCsv, importRows } from './io.js';
import { import10x } from './import-10x.js';
import { linkPancake, pancakeStatus, searchPancake, withPancake } from './pancake.js';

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
  const actor = (c: Context): string => {
    const p = c.get('principal') as Principal | undefined;
    return p?.name || p?.email || principalRef(p);
  };

  // cài đặt + thống kê
  app.get('/settings', (c) => c.json(repo.getSettings(db)));
  app.put('/settings', async (c) => c.json(repo.saveSettings(db, await body(c))));
  app.get('/stats', (c) => c.json(repo.stats(db, c.req.query('from'), c.req.query('to'))));

  // Chỉ dùng id hội thoại nội bộ, máy chủ tự tra page và mã ngoài.
  app.get('/pancake/conversations', async (c) => c.json(await searchPancake(ctx, c.req.query('q') ?? '')));
  app.get('/pancake/conversations/:id', (c) => c.json(pancakeStatus(db, id(c))));
  app.post('/pancake/conversations/:id/link', async (c) => c.json(linkPancake(db, id(c), await body(c), actor(c))));

  // khách
  app.get('/contacts', (c) => c.json(repo.listContacts(db, query(c))));
  app.get('/contacts/duplicates', (c) => {
    const x = c.req.query();
    return c.json(repo.findDuplicates(db, { phone: x.phone, email: x.email, excludeId: x.excludeId ? Number(x.excludeId) : undefined }));
  });
  app.post('/contacts/merge', async (c) => {
    const b = await body(c);
    return c.json(repo.mergeContacts(db, Number(b.keepId), Number(b.mergeId)));
  });
  app.post('/contacts', async (c) => c.json(repo.createContact(db, await body(c)), 201));
  app.get('/contacts/:id', async (c) => c.json(await withPancake(ctx, repo.contactDetail(db, id(c)))));
  app.patch('/contacts/:id', async (c) => c.json(repo.updateContact(db, id(c), await body(c))));
  app.delete('/contacts/:id', (c) => {
    repo.setDeleted(db, 'crm_contacts', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/contacts/:id/restore', (c) => {
    repo.setDeleted(db, 'crm_contacts', id(c), false);
    return c.json(repo.getContact(db, id(c)));
  });
  app.post('/contacts/:id/links', async (c) => {
    const b = await body(c);
    if (repo.str(b.channel) === 'pancake') {
      linkPancake(db, { accountId: repo.str(b.accountId), peerId: repo.str(b.peerId) }, { contactId: id(c) }, actor(c));
    } else repo.addLink(db, id(c), b);
    return c.json({ ok: true });
  });
  app.delete('/contacts/:id/links', async (c) => {
    repo.removeLink(db, id(c), await body(c), actor(c));
    return c.json({ ok: true });
  });

  // công ty
  app.get('/companies', (c) => c.json(repo.listCompanies(db, query(c))));
  app.post('/companies', async (c) => c.json(repo.createCompany(db, await body(c)), 201));
  app.get('/companies/:id', (c) => c.json(repo.companyDetail(db, id(c))));
  app.patch('/companies/:id', async (c) => c.json(repo.updateCompany(db, id(c), await body(c))));
  app.delete('/companies/:id', (c) => {
    repo.setDeleted(db, 'crm_companies', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/companies/:id/restore', (c) => {
    repo.setDeleted(db, 'crm_companies', id(c), false);
    return c.json(repo.getCompanyRow(db, id(c)));
  });

  // cơ hội
  app.get('/deals', (c) => c.json(repo.listDeals(db, query(c))));
  app.post('/deals', async (c) => c.json(repo.createDeal(db, await body(c)), 201));
  app.get('/deals/:id', (c) => c.json(repo.getDeal(db, id(c))));
  app.patch('/deals/:id', async (c) => c.json(repo.updateDeal(db, id(c), await body(c))));
  app.delete('/deals/:id', (c) => {
    repo.setDeleted(db, 'crm_deals', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/deals/:id/restore', (c) => {
    repo.setDeleted(db, 'crm_deals', id(c), false);
    return c.json(repo.getDeal(db, id(c)));
  });

  // hợp đồng + đợt thanh toán
  app.get('/contracts', (c) => c.json(repo.listContracts(db, query(c))));
  app.post('/contracts', async (c) => c.json(repo.createContract(db, await body(c)), 201));
  app.get('/contracts/:id', (c) => c.json(repo.getContract(db, id(c))));
  app.patch('/contracts/:id', async (c) => c.json(repo.updateContract(db, id(c), await body(c))));
  app.delete('/contracts/:id', (c) => {
    repo.setDeleted(db, 'crm_contracts', id(c), true);
    return c.json({ ok: true });
  });
  app.post('/contracts/:id/restore', (c) => {
    repo.setDeleted(db, 'crm_contracts', id(c), false);
    return c.json(repo.getContract(db, id(c)));
  });
  app.post('/payments/:id/pay', async (c) => c.json(repo.payPayment(db, id(c), await optBody(c), false)));
  app.post('/payments/:id/unpay', (c) => c.json(repo.payPayment(db, id(c), {}, true)));

  // hoạt động
  app.get('/activities', (c) => c.json(repo.listActivities(db, query(c))));
  app.post('/activities', async (c) => c.json(repo.createActivity(db, await body(c)), 201));
  app.patch('/activities/:id', async (c) => c.json(repo.updateActivity(db, id(c), await body(c))));
  app.delete('/activities/:id', (c) => {
    repo.deleteActivity(db, id(c));
    return c.json({ ok: true });
  });

  // việc cần làm
  app.get('/tasks', (c) => c.json(repo.listTasks(db, query(c))));
  app.post('/tasks', async (c) => c.json(repo.createTask(db, await body(c)), 201));
  app.patch('/tasks/:id', async (c) => c.json(repo.updateTask(db, id(c), await body(c))));
  app.delete('/tasks/:id', (c) => {
    repo.deleteTask(db, id(c));
    return c.json({ ok: true });
  });

  // xuất / nhập
  app.get('/export/:file', (c) => {
    const m = /^(\w+)\.csv$/.exec(c.req.param('file'));
    const kind = m?.[1] ?? '';
    if (!(EXPORT_KINDS as readonly string[]).includes(kind)) throw new CrmError('Loại xuất không hợp lệ.', 404);
    return new Response(exportCsv(db, kind), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="crm-${kind}.csv"` },
    });
  });
  app.post('/import/10x', async (c) => {
    const b = await body(c);
    return c.json(import10x(db, typeof b.dir === 'string' ? b.dir : ''));
  });
  app.post('/import/:kind', async (c) => {
    const b = await body(c);
    return c.json(importRows(db, c.req.param('kind'), b.rows as Record<string, unknown>[], b.mode === 'update' ? 'update' : 'skip'));
  });

  return app;
}
