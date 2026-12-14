// /api/ke-toan: Phòng Kế toán (tổng quan, dòng tiền, rủi ro, công nợ, sổ thu chi, nhập sao kê, nháp nhắc nợ, đội bot).
import { Hono } from 'hono';
import type { Context } from 'hono';
import { ZodError } from 'zod';
import { ktAskSchema, ktImportCommitSchema, ktReminderInputSchema, ktTransactionQuerySchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError } from '../agent-tasks/service.js';
import { forecast, overview, risks } from './finance.js';
import { commitImport, deleteImport, listImports, MAX_IMPORT_BYTES, openUpload, previewImport } from './importer.js';
import { createRecurring, createTransaction, deleteRecurring, deleteTransaction, listRecurring, listTransactions, patchRecurring, patchTransaction } from './ledger.js';
import { createReminder, discardReminder, listReminders, payables, receivables, sendReminderToCare } from './receivables.js';
import { getSettings, saveSettings } from './settings.js';
import { askRole, listTeam } from './team.js';
import { KtError } from './util.js';

export function keToanRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof KtError) return c.json({ error: err.message }, err.status);
    if (err instanceof AgentTaskError) return c.json({ error: err.message }, err.status);
    if (err instanceof ZodError) return c.json({ error: err.issues[0]?.message ?? 'Dữ liệu gửi lên không hợp lệ.' }, 400);
    const msg = err instanceof Error ? err.message : '';
    ctx.log(`[ke-toan] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const b = await c.req.json().catch(() => null);
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new KtError('Dữ liệu gửi lên không hợp lệ.');
    return b as Record<string, unknown>;
  };
  const id = (c: Context): number => {
    const n = Number(c.req.param('id'));
    if (!Number.isInteger(n) || n <= 0) throw new KtError('Mã không hợp lệ.', 404);
    return n;
  };

  // cài đặt
  app.get('/settings', async (c) => c.json(await getSettings(db)));
  app.put('/settings', async (c) => c.json(await saveSettings(db, await body(c))));

  // tổng quan
  app.get('/overview', async (c) => {
    const month = c.req.query('month');
    if (month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new KtError('Tháng dạng YYYY-MM.');
    return c.json(await overview(db, month));
  });
  app.get('/forecast', async (c) => c.json(await forecast(db)));
  app.get('/risks', async (c) => c.json(await risks(db)));

  // công nợ
  app.get('/receivables', async (c) => c.json(await receivables(db)));
  app.get('/payables', async (c) => {
    const days = c.req.query('days') === undefined ? 30 : Number(c.req.query('days'));
    if (!Number.isFinite(days) || days < 1) throw new KtError('Số ngày không hợp lệ.');
    return c.json(await payables(db, days));
  });

  // sổ thu chi
  app.get('/transactions', async (c) => c.json(await listTransactions(db, ktTransactionQuerySchema.parse(c.req.query()))));
  app.post('/transactions', async (c) => c.json(await createTransaction(db, await body(c)), 201));
  app.patch('/transactions/:id', async (c) => c.json(await patchTransaction(db, id(c), await body(c))));
  app.delete('/transactions/:id', async (c) => {
    await deleteTransaction(db, id(c));
    return c.json({ ok: true });
  });

  // khoản định kỳ
  app.get('/recurring', async (c) => c.json(await listRecurring(db)));
  app.post('/recurring', async (c) => c.json(await createRecurring(db, await body(c)), 201));
  app.patch('/recurring/:id', async (c) => c.json(await patchRecurring(db, id(c), await body(c))));
  app.delete('/recurring/:id', async (c) => {
    await deleteRecurring(db, id(c));
    return c.json({ ok: true });
  });

  // nhập file
  app.post('/imports/preview', async (c) => {
    const q = c.req.query();
    const headerRow = q.headerRow === undefined || q.headerRow === '' ? undefined : Number(q.headerRow);
    if (headerRow !== undefined && (!Number.isInteger(headerRow) || headerRow < 0)) throw new KtError('Hàng tiêu đề không hợp lệ.');
    const opts = { sheet: q.sheet || undefined, headerRow };
    const ct = c.req.header('content-type') ?? '';
    let token = q.token ?? '';
    if (ct.includes('multipart/form-data')) {
      const form = await c.req.parseBody();
      const f = form.file;
      if (f && typeof f !== 'string') {
        if (f.size > MAX_IMPORT_BYTES) throw new KtError('File quá lớn (tối đa 10 MB).');
        token = await openUpload(ctx.dataDir, f.name || 'file', Buffer.from(await f.arrayBuffer()));
      } else if (!token) throw new KtError('Chọn file .xlsx hoặc .csv để tải lên (trường "file").');
    } else if (!token) throw new KtError('Chọn file .xlsx hoặc .csv để tải lên (trường "file").');
    return c.json(await previewImport(ctx.dataDir, token, opts));
  });
  app.post('/imports/commit', async (c) => c.json(await commitImport(db, ctx.dataDir, ktImportCommitSchema.parse(await body(c)))));
  app.get('/imports', async (c) => c.json(await listImports(db)));
  app.delete('/imports/:id', async (c) => {
    await deleteImport(db, ctx.dataDir, id(c));
    return c.json({ ok: true });
  });

  // nháp nhắc nợ
  app.get('/reminders', async (c) => {
    const st = c.req.query('status');
    if (st !== undefined && !['nhap', 'da-chuyen', 'bo-qua'].includes(st)) throw new KtError('Trạng thái không hợp lệ.');
    return c.json(await listReminders(db, st));
  });
  app.post('/reminders', async (c) => c.json(await createReminder(db, ktReminderInputSchema.parse(await body(c)), 'chu'), 201));
  app.post('/reminders/:id/send-to-care', async (c) => c.json(await sendReminderToCare(ctx, id(c))));
  app.post('/reminders/:id/discard', async (c) => c.json(await discardReminder(db, id(c))));

  // đội bot
  app.get('/team', async (c) => c.json(await listTeam(ctx)));
  app.post('/ask', async (c) => c.json(await askRole(ctx, ktAskSchema.parse(await body(c))), 201));

  return app;
}
