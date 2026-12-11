// Lenxy SMP — API thu chi & báo cáo. Xem docs/lenxy-smp/03-api-spec.md mục 8.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { SpaCashEntryInput } from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { SpaIdempotencyError } from '../db/idempotency.js';
import { pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION } from '../db/pg.js';
import { requirePerm } from '../perm.js';
import type { SpaStores } from '../stores.js';
import { SpaFinanceError } from './repo.js';
import { marketingReport } from '../marketing.js';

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

// Dữ liệu spa đi qua `stores.finance`; ctx.db (SQLite chính của AIOS) chỉ dùng cho số quảng cáo/bài đăng.
export function spaFinanceRoutes(ctx: ServerContext, stores: SpaStores): Hono {
  const app = new Hono();
  const fin = stores.finance;

  app.onError((err, c) => {
    if (err instanceof SpaFinanceError) return c.json({ error: { code: 'finance', message: err.message } }, err.status);
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    const pe = pgError(err);
    if (pe?.code === PG_UNIQUE_VIOLATION) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    if (pe?.code === PG_FK_VIOLATION)
      return c.json({ error: { code: 'invalid_reference', message: 'Dữ liệu tham chiếu (loại thu chi, chi nhánh, phiếu thu…) không tồn tại.' } }, 422);
    throw err; // để onError chung của /api/spa xử lý
  });

  // ---------- thu chi ----------

  app.get('/cash', requirePerm('cash.list'), async (c) => {
    const q = c.req.query();
    return c.json(
      await fin.listCash({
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
    // Idempotency-Key tuỳ chọn (scope cash.create): bấm lưu hai lần không ra hai phiếu quỹ.
    const key = c.req.header('Idempotency-Key')?.trim();
    const actor = actorId(c);
    const out = await stores.idempotency.run(
      key ? { scope: 'cash.create', key, actorId: actor ?? 'anonymous', payload: parsed.data } : null,
      () => fin.createCash(parsed.data, actor, clientIp(c)),
    );
    return c.json(out.body, out.replay ? 200 : 201);
  });

  // ---------- báo cáo ----------

  const range = (c: Context): [string | undefined, string | undefined] => [c.req.query('from'), c.req.query('to')];

  app.get('/reports/revenue', requirePerm('report.revenue'), async (c) => c.json(await fin.revenueReport(...range(c))));
  app.get('/reports/debt', requirePerm('report.debt'), async (c) => c.json(await fin.debtReport(...range(c))));
  app.get('/reports/service', requirePerm('report.service'), async (c) => c.json(await fin.serviceReport(...range(c))));
  app.get('/reports/product', requirePerm('report.product'), async (c) => c.json(await fin.productReport(...range(c))));
  app.get('/reports/commission', requirePerm('report.commission'), async (c) =>
    c.json(await fin.commissionReport(...range(c), c.req.query('staff_id') || undefined)),
  );
  app.get('/reports/customer', requirePerm('report.customer'), async (c) => c.json(await fin.customerReport(...range(c))));
  app.get('/reports/sources', requirePerm('report.customer'), async (c) => c.json(await fin.sourceReport(...range(c))));
  // Sale & marketing: quảng cáo + bài đăng đọc từ DB chính của AIOS, khách theo nguồn từ store spa.
  app.get('/reports/marketing', requirePerm('report.customer'), async (c) => c.json(await marketingReport(ctx.db, await fin.sourceReport(...range(c)))));
  app.get('/reports/cards', requirePerm('report.card'), async (c) => c.json(await fin.cardReport(...range(c))));

  return app;
}
