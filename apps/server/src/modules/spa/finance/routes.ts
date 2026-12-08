// Lenxy SMP — API thu chi & báo cáo. Xem docs/lenxy-smp/03-api-spec.md mục 8.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { SpaCashEntryInput } from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { requirePerm } from '../perm.js';
import * as repo from './repo.js';
import { SpaFinanceError } from './repo.js';

interface SpaActor {
  staffId?: string;
  perms?: Set<string>;
}

// Nhân viên lấy từ actor do spaActorMiddleware dựng. Không nhận header: header giả được.
const actorId = (c: Context): string | null => (c.get('actor') as SpaActor | undefined)?.staffId ?? null;
const clientIp = (c: Context): string | undefined => c.req.header('x-forwarded-for') ?? undefined;
const int = (v: string | undefined, dflt: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : dflt;
};

export function spaFinanceRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaFinanceError) return c.json({ error: { code: 'finance', message: err.message } }, err.status);
    throw err; // để onError chung của /api/spa xử lý
  });

  // ---------- thu chi ----------

  app.get('/cash', requirePerm('cash.list'), (c) => {
    const q = c.req.query();
    return c.json(
      repo.listCash(db, {
        from: q.from,
        to: q.to,
        kind: q.kind === 'thu' || q.kind === 'chi' ? q.kind : undefined,
        method: q.method || undefined,
        category_id: q.category_id || undefined,
        q: q.q || undefined,
        limit: int(q.limit, 100),
        offset: int(q.offset, 0),
      }),
    );
  });

  app.post('/cash', requirePerm('cash.create'), async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new SpaFinanceError('Dữ liệu gửi lên không hợp lệ.');
    const parsed = SpaCashEntryInput.safeParse(body);
    if (!parsed.success) throw new SpaFinanceError(parsed.error.issues[0]?.message ?? 'Dữ liệu phiếu không hợp lệ.');
    return c.json(repo.createCash(db, parsed.data, actorId(c), clientIp(c)), 201);
  });

  // ---------- báo cáo ----------

  const range = (c: Context): [string | undefined, string | undefined] => [c.req.query('from'), c.req.query('to')];

  app.get('/reports/revenue', requirePerm('report.revenue'), (c) => c.json(repo.revenueReport(db, ...range(c))));
  app.get('/reports/debt', requirePerm('report.debt'), (c) => c.json(repo.debtReport(db, ...range(c))));
  app.get('/reports/service', requirePerm('report.service'), (c) => c.json(repo.serviceReport(db, ...range(c))));
  app.get('/reports/product', requirePerm('report.product'), (c) => c.json(repo.productReport(db, ...range(c))));
  app.get('/reports/commission', requirePerm('report.commission'), (c) =>
    c.json(repo.commissionReport(db, ...range(c), c.req.query('staff_id') || undefined)),
  );
  app.get('/reports/customer', requirePerm('report.customer'), (c) => c.json(repo.customerReport(db, ...range(c))));
  app.get('/reports/cards', requirePerm('report.card'), (c) => c.json(repo.cardReport(db, ...range(c))));

  return app;
}
