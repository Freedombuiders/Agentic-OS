import { syncSePay } from './sepay-sync.js';
// /api/spa — lát cắt bán hàng: đơn hàng, phiếu thu, hoàn tiền, hoa hồng.
// Toàn bộ phép tính tiền nằm ở money.ts/repo.ts (bản pg ở pg.ts gọi lại đúng các hàm đó); file này chỉ lo HTTP:
// phân quyền, Idempotency-Key, đổi lỗi nghiệp vụ thành mã HTTP. Dữ liệu đi qua `stores.orders`.
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { ServerContext } from '../../../context.js';
import { SpaIdempotencyError, type IdemRequest } from '../db/idempotency.js';
import { pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION } from '../db/pg.js';
import { requirePerm } from '../perm.js';
import type { SpaStores } from '../stores.js';
import { SpaOrderError } from './money.js';
import type { SpaActor } from './repo.js';
import { pathParam } from '../http.js';

type Json = Record<string, unknown>;

export function spaOrderRoutes(ctx: ServerContext, stores: SpaStores): Hono {
  const app = new Hono();
  const orders = stores.orders;
  const pay = stores.sepay;

  app.onError((err, c) => {
    if (err instanceof SpaOrderError)
      return c.json({ error: { ...err.details, code: err.code, message: err.message, field: err.field } }, err.status);
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    const pe = pgError(err);
    if (pe?.code === PG_UNIQUE_VIOLATION) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    if (pe?.code === PG_FK_VIOLATION)
      return c.json({ error: { code: 'invalid_reference', message: 'Dữ liệu tham chiếu (khách, nhân viên, mặt hàng…) không tồn tại.' } }, 422);
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    if (/FOREIGN KEY constraint/i.test(msg))
      return c.json({ error: { code: 'invalid_reference', message: 'Dữ liệu tham chiếu (khách, nhân viên, mặt hàng…) không tồn tại.' } }, 422);
    ctx.log(`[spa.order] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  const body = async (c: Context): Promise<Json> => {
    const b = await c.req.json().catch(() => null);
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new SpaOrderError('bad_request', 'Dữ liệu gửi lên không hợp lệ.', 400);
    return b as Json;
  };
  const optBody = async (c: Context): Promise<Json> => {
    const b = await c.req.json().catch(() => ({}));
    return b && typeof b === 'object' && !Array.isArray(b) ? (b as Json) : {};
  };

  /** Quyền phụ (kiểm trong thân hàm). Fail-closed: không có danh sách quyền thì KHÔNG có quyền. */
  const hasPerm = (c: Context, key: string): boolean => {
    const actor = c.get('actor') as { perms?: Set<string> } | undefined;
    return actor?.perms?.has(key) ?? false;
  };

  /**
   * Nhân viên đang thao tác. spa_order.created_by và spa_payment.created_by là NOT NULL
   * nên phải giải ra một id có thật (và đang hoạt động) trong spa_staff.
   * Chỉ lấy từ actor do spaActorMiddleware dựng. Các nhánh cũ (header X-Spa-Staff-Id,
   * email principal, nhân viên active đầu tiên) đã bỏ: header giả được, nên ai cũng ghi sổ
   * dưới tên người khác. requirePerm chặn 401 trước khi handler chạy.
   */
  const actorOf = async (c: Context): Promise<SpaActor> => {
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    const id = (c.get('actor') as { staffId?: string } | undefined)?.staffId;
    const staffId = id && typeof id === 'string' ? await orders.activeStaffId(id) : null;
    if (staffId) return { staffId, ip };
    throw new SpaOrderError('no_actor', 'Chưa xác định được nhân viên thực hiện.', 401);
  };

  /**
   * Idempotency-Key tuỳ chọn (db/idempotency.ts): trùng key + cùng người + cùng nội dung trong 24h thì trả lại
   * nguyên kết quả cũ, không chạy lại lệnh ghi. Scope là operation chuẩn hoá + id (vd order.pay:<id>), không theo
   * URL, nên alias /api/spa và /api/v1/spa cùng một lệnh dùng chung khoá. Trên Postgres, giữ chỗ khoá + nghiệp vụ +
   * kết quả nằm trong CÙNG một transaction.
   */
  const idem = <T>(c: Context, actor: SpaActor, scope: string, payload: unknown, run: () => Promise<T>) => {
    const key = c.req.header('Idempotency-Key')?.trim();
    const req: IdemRequest | null = key ? { scope, key, actorId: actor.staffId, payload } : null;
    return stores.idempotency.run(req, run);
  };

  // ------------------------------------------------------------- đọc

  app.get('/orders', requirePerm('order.list'), async (c) => c.json(await orders.listOrders(c.req.query())));

  /**
   * Ảnh chụp nhanh một khách cho màn POS: công nợ hiện có và lần gặp gần nhất.
   * Thẻ còn buổi do lát cắt thẻ phục vụ ở /api/spa/cards; chỗ này chỉ trả phần tiền
   * mà lát cắt bán hàng tự biết.
   */
  app.get('/orders/customer-snapshot', requirePerm('order.list'), async (c) => {
    const id = c.req.query('customer_id');
    if (!id) throw new SpaOrderError('bad_request', 'Thiếu customer_id.', 400, 'customer_id');
    return c.json(await orders.customerSnapshot(id));
  });

  app.get('/orders/:id', requirePerm('order.view'), async (c) => c.json(await orders.getOrder(pathParam(c))));

  app.get('/orders/:id/print', requirePerm('order.print'), async (c) => c.html(await orders.printOrder(pathParam(c))));

  app.get('/orders/:id/audit', requirePerm('order.view'), async (c) => c.json({ items: await orders.orderAudit(pathParam(c)) }));

  app.get('/orders/:id/commissions', requirePerm('order.commission.view'), async (c) =>
    c.json({ items: await orders.listCommissions(pathParam(c)) }),
  );

  // ------------------------------------------------------------- ghi

  app.post('/sepay/sync', requirePerm('system.settings'), async c => c.json(await syncSePay(pay, true)));
  app.get('/sepay/settings', requirePerm('system.settings'), async c => c.json(await pay.settings()));
  app.put('/sepay/settings', requirePerm('system.settings'), async c =>
    c.json(await pay.save(await body(c), (await actorOf(c)).staffId)));
  app.get('/sepay/status', requirePerm('order.pay'), async c => c.json({ enabled: await pay.enabled() }));
  app.post('/orders/:id/sepay', requirePerm('order.pay'), requirePerm('order.view'), async c =>
    c.json(await pay.issue(pathParam(c), (await body(c)).amount, (await actorOf(c)).staffId)));
  app.get('/orders/:id/sepay/:ref', requirePerm('order.pay'), requirePerm('order.view'), async c =>
    c.json(await pay.status(pathParam(c), pathParam(c, 'ref'))));
  app.post('/orders', requirePerm('order.create'), async (c) => {
    const b = await body(c);
    const actor = await actorOf(c);
    const out = await idem(c, actor, 'order.create', b, () => orders.createOrder(b, actor));
    return c.json(out.body, out.replay ? 200 : 201);
  });

  app.patch('/orders/:id', requirePerm('order.edit'), async (c) => {
    const b = await body(c);
    const actor = await actorOf(c);
    const id = pathParam(c);
    return c.json((await idem(c, actor, `order.update:${id}`, b, () => orders.updateOrder(id, b, actor))).body);
  });

  app.post('/orders/:id/payments', requirePerm('order.pay'), async (c) => {
    const b = await body(c);
    const actor = await actorOf(c);
    const id = pathParam(c);
    return c.json((await idem(c, actor, `order.pay:${id}`, b, () => orders.addPayment(id, b, actor))).body, 201);
  });

  app.delete('/orders/:id/payments/:paymentId', requirePerm('order.payment.delete'), async (c) => {
    const b = await optBody(c);
    const actor = await actorOf(c);
    const id = pathParam(c);
    const pid = pathParam(c, 'paymentId');
    const reason = String(b.reason ?? c.req.query('reason') ?? '');
    return c.json(
      (await idem(c, actor, `order.reverse:${pid}`, { order_id: id, reason }, () => orders.reversePayment(id, pid, reason, actor))).body,
    );
  });

  /**
   * Hoàn tiền. Khoản hoàn > SPA_REFUND_APPROVAL_THRESHOLD cần thêm quyền order.refund.approve (người thao tác tự duyệt,
   * audit ghi approved_by); thiếu → 403 refund_approval_required kèm `threshold`. Mục 6.3.
   */
  app.post('/orders/:id/refund', requirePerm('order.refund'), async (c) => {
    const b = await body(c);
    const actor = await actorOf(c);
    const id = pathParam(c);
    const canApprove = hasPerm(c, 'order.refund.approve');
    return c.json((await idem(c, actor, `order.refund:${id}`, b, () => orders.refundOrder(id, b, actor, canApprove))).body);
  });

  app.post('/orders/:id/cancel', requirePerm('order.cancel'), async (c) => {
    const b = await optBody(c);
    const actor = await actorOf(c);
    const id = pathParam(c);
    const reason = String(b.reason ?? '');
    return c.json((await idem(c, actor, `order.cancel:${id}`, { reason }, () => orders.cancelOrder(id, reason, actor))).body);
  });

  app.patch('/orders/:id/commissions', requirePerm('order.commission.edit'), async (c) => {
    const b = await body(c);
    const actor = await actorOf(c);
    const id = pathParam(c);
    const items = Array.isArray(b.items) ? (b.items as Json[]) : [];
    const canEditPaid = hasPerm(c, 'order.commission.edit_paid');
    const out = await idem(c, actor, `order.commissions:${id}`, { items, canEditPaid }, () =>
      orders.updateCommissions(id, items, actor, canEditPaid),
    );
    return c.json({ items: out.body });
  });

  return app;
}
