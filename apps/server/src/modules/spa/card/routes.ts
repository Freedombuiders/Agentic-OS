// Lenxy SMP — /api/spa: gói liệu trình, thẻ liệu trình và thẻ trả trước.
// Mọi endpoint ghi đều đi qua repo (transaction + audit), route chỉ lo đọc body và kiểm quyền.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import {
  SpaCardExtendInput,
  SpaCardListQuery,
  SpaCardRevokeInput,
  SpaCardUseInput,
  SpaCardVoidInput,
  SpaPackageInput,
  SpaPackagePatch,
  SpaPrepaidCardInput,
  SpaPrepaidValueInput,
} from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { requirePerm } from '../perm.js';
import * as repo from './repo.js';
import { SpaCardError } from './repo.js';
import { pathParam } from '../http.js';

export { issueCardsForOrder, spendPrepaid } from './repo.js';

export function spaCardRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaCardError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    if (err instanceof z.ZodError) {
      const first = err.issues[0];
      return c.json(
        { error: { code: 'bad_request', message: first?.message ?? 'Dữ liệu không hợp lệ.', field: first?.path.join('.') } },
        400,
      );
    }
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    ctx.log(`[spa/card] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  /** Body JSON, luôn là object. */
  const body = async (c: Context): Promise<unknown> => {
    const b = await c.req.json().catch(() => null);
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new SpaCardError('Dữ liệu gửi lên không hợp lệ.', 400);
    return b;
  };
  /** Nhân viên thực hiện. requirePerm đã bảo đảm actor tồn tại trước khi handler chạy. */
  const actor = (c: Context): string => {
    const a = c.get('actor') as { staffId?: string; id?: string } | undefined;
    return repo.resolveActor(db, a?.staffId ?? a?.id ?? null);
  };

  // ---------------- Gói liệu trình ----------------

  app.get('/packages', requirePerm('package.list'), (c) =>
    c.json(repo.listPackages(db, { q: c.req.query('q'), status: c.req.query('status') })),
  );

  app.post('/packages', requirePerm('package.create'), async (c) =>
    c.json(repo.createPackage(db, SpaPackageInput.parse(await body(c)), actor(c)), 201),
  );

  app.get('/packages/:id', requirePerm('package.list'), (c) => c.json(repo.getPackage(db, pathParam(c))));

  app.patch('/packages/:id', requirePerm('package.edit'), async (c) =>
    c.json(repo.updatePackage(db, pathParam(c), SpaPackagePatch.parse(await body(c)), actor(c))),
  );

  // ---------------- Thẻ liệu trình ----------------

  app.get('/cards', requirePerm('card.list'), (c) => c.json(repo.listCards(db, SpaCardListQuery.parse(c.req.query()))));

  // Đặt TRƯỚC /cards/:id, nếu không "unused-value" sẽ bị nuốt thành mã thẻ.
  app.get('/cards/unused-value', requirePerm('report.card'), (c) => c.json(repo.unusedValue(db)));

  /** Phát hành thẻ cho một đơn đã bán gói. Gọi lại không sinh thẻ trùng. */
  app.post('/cards/issue', requirePerm('card.issue'), async (c) => {
    const b = z.object({ order_id: z.string().min(1, 'Thiếu mã đơn hàng.') }).parse(await body(c));
    return c.json({ cards: repo.issueCardsForOrder(db, b.order_id, actor(c)) }, 201);
  });

  app.get('/cards/:id', requirePerm('card.view'), (c) => c.json(repo.cardDetail(db, pathParam(c))));

  app.post('/cards/:id/use', requirePerm('card.session.use'), async (c) =>
    c.json(repo.useCard(db, pathParam(c), SpaCardUseInput.parse(await body(c)), actor(c))),
  );

  app.post('/cards/:id/usages/:usageId/void', requirePerm('card.session.void'), async (c) => {
    const b = SpaCardVoidInput.parse(await body(c));
    return c.json(repo.voidUsage(db, pathParam(c), pathParam(c, 'usageId'), b.reason, actor(c)));
  });

  app.post('/cards/:id/extend', requirePerm('card.extend'), async (c) => {
    const b = SpaCardExtendInput.parse(await body(c));
    return c.json(repo.extendCard(db, pathParam(c), b.expires_at, b.reason ?? null, actor(c)));
  });

  app.post('/cards/:id/revoke', requirePerm('card.revoke'), async (c) => {
    const b = SpaCardRevokeInput.parse(await body(c));
    return c.json(repo.revokeCard(db, pathParam(c), b.reason, actor(c)));
  });

  // ---------------- Thẻ trả trước (ví khách) ----------------

  app.get('/prepaid-values', requirePerm('prepaid.list'), (c) => c.json({ items: repo.listPrepaidValues(db) }));

  app.post('/prepaid-values', requirePerm('prepaid.value.create'), async (c) =>
    c.json(repo.createPrepaidValue(db, SpaPrepaidValueInput.parse(await body(c)), actor(c)), 201),
  );

  app.patch('/prepaid-values/:id', requirePerm('prepaid.value.edit'), async (c) =>
    c.json(repo.updatePrepaidValue(db, pathParam(c), SpaPrepaidValueInput.partial().parse(await body(c)), actor(c))),
  );

  app.get('/prepaid-cards', requirePerm('prepaid.list'), (c) =>
    c.json({ items: repo.listPrepaidCards(db, { customer_id: c.req.query('customer_id'), status: c.req.query('status') }) }),
  );

  app.post('/prepaid-cards', requirePerm('prepaid.sell'), async (c) =>
    c.json(repo.sellPrepaidCard(db, SpaPrepaidCardInput.parse(await body(c)), actor(c)), 201),
  );

  app.get('/prepaid-cards/:id/txns', requirePerm('prepaid.view'), (c) =>
    c.json({ items: repo.prepaidTxns(db, pathParam(c)) }),
  );

  /** Dùng ví trả tiền cho đơn: sinh một giao dịch ví ÂM, số dư không bao giờ âm. */
  app.post('/prepaid-cards/:id/spend', requirePerm('prepaid.sell'), async (c) => {
    const b = z
      .object({ amount: z.number().int().positive('Số tiền dùng ví phải lớn hơn 0.'), order_id: z.string().nullish() })
      .parse(await body(c));
    return c.json(repo.spendPrepaid(db, pathParam(c), b.amount, b.order_id ?? null, actor(c)));
  });

  return app;
}
