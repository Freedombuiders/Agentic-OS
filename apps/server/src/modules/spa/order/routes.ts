// /api/spa — lát cắt bán hàng: đơn hàng, phiếu thu, hoàn tiền, hoa hồng.
// Toàn bộ phép tính tiền nằm ở money.ts/repo.ts; file này chỉ lo HTTP:
// phân quyền, Idempotency-Key, đổi lỗi nghiệp vụ thành mã HTTP.
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { ServerContext } from '../../../context.js';
import { requirePerm } from '../perm.js';
import { SpaOrderError } from './money.js';
import { tableExists } from './cards.js';
import * as repo from './repo.js';
import { pathParam } from '../http.js';

type Json = Record<string, unknown>;

export function spaOrderRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaOrderError)
      return c.json({ error: { code: err.code, message: err.message, field: err.field } }, err.status);
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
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
   * nên phải giải ra một id có thật trong spa_staff.
   * Chỉ lấy từ actor do spaActorMiddleware dựng. Các nhánh cũ (header X-Spa-Staff-Id,
   * email principal, nhân viên active đầu tiên) đã bỏ: header giả được, nên ai cũng ghi sổ
   * dưới tên người khác. requirePerm chặn 401 trước khi handler chạy.
   */
  const actorOf = (c: Context): repo.SpaActor => {
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    const pick = (id: unknown): string | null => {
      if (!id || typeof id !== 'string') return null;
      const r = db.prepare("SELECT id FROM spa_staff WHERE id = ? AND status = 'active'").get(id) as { id: string } | undefined;
      return r?.id ?? null;
    };
    const fromCtx = pick((c.get('actor') as { staffId?: string } | undefined)?.staffId);
    if (fromCtx) return { staffId: fromCtx, ip };
    throw new SpaOrderError('no_actor', 'Chưa xác định được nhân viên thực hiện.', 401);
  };

  /**
   * Idempotency-Key tuỳ chọn: trùng key trong 24h thì trả lại nguyên kết quả cũ,
   * không chạy lại lệnh ghi. Khoá gồm cả method + đường dẫn để cùng một key
   * dùng cho hai endpoint khác nhau không đụng nhau.
   */
  const idem = <T>(c: Context, run: () => T): { body: T; replay: boolean } => {
    const key = c.req.header('Idempotency-Key');
    if (!key || !tableExists(db, 'spa_idempotency')) return { body: run(), replay: false };
    const scope = `${c.req.method} ${c.req.path}`;
    const hit = db
      .prepare("SELECT response_json FROM spa_idempotency WHERE key = ? AND scope = ? AND created_at >= datetime('now', '-24 hours')")
      .get(key, scope) as { response_json: string } | undefined;
    if (hit) return { body: JSON.parse(hit.response_json) as T, replay: true };
    const out = run();
    db.prepare('INSERT OR REPLACE INTO spa_idempotency (key, scope, status, response_json) VALUES (?, ?, ?, ?)').run(
      key,
      scope,
      200,
      JSON.stringify(out),
    );
    return { body: out, replay: false };
  };

  // ------------------------------------------------------------- đọc

  app.get('/orders', requirePerm('order.list'), (c) => c.json(repo.listOrders(db, c.req.query())));

  /**
   * Ảnh chụp nhanh một khách cho màn POS: công nợ hiện có và lần gặp gần nhất.
   * Thẻ còn buổi do lát cắt thẻ phục vụ ở /api/spa/cards; chỗ này chỉ trả phần tiền
   * mà lát cắt bán hàng tự biết.
   */
  app.get('/orders/customer-snapshot', requirePerm('order.list'), (c) => {
    const id = c.req.query('customer_id');
    if (!id) throw new SpaOrderError('bad_request', 'Thiếu customer_id.', 400, 'customer_id');
    const agg = db
      .prepare(
        `SELECT COUNT(*) AS orders, COALESCE(SUM(debt), 0) AS debt, MAX(ordered_at) AS last_at,
                COALESCE(SUM(total), 0) AS spend
           FROM spa_order WHERE customer_id = ? AND status <> 'huy'`,
      )
      .get(id) as { orders: number; debt: number; last_at: string | null; spend: number };
    return c.json({ customer_id: id, ...agg });
  });

  app.get('/orders/:id', requirePerm('order.view'), (c) => c.json(repo.getOrder(db, pathParam(c))));

  app.get('/orders/:id/print', requirePerm('order.print'), (c) =>
    c.html(repo.printOrder(db, pathParam(c))),
  );

  app.get('/orders/:id/audit', requirePerm('order.view'), (c) => c.json({ items: repo.orderAudit(db, pathParam(c)) }));

  app.get('/orders/:id/commissions', requirePerm('order.commission.view'), (c) =>
    c.json({ items: repo.listCommissions(db, pathParam(c)) }),
  );

  // ------------------------------------------------------------- ghi

  app.post('/orders', requirePerm('order.create'), async (c) => {
    const b = await body(c);
    const actor = actorOf(c);
    const out = idem(c, () => repo.createOrder(db, b, actor));
    return c.json(out.body, out.replay ? 200 : 201);
  });

  app.patch('/orders/:id', requirePerm('order.edit'), async (c) => {
    const b = await body(c);
    const actor = actorOf(c);
    const id = pathParam(c);
    return c.json(idem(c, () => repo.updateOrder(db, id, b, actor)).body);
  });

  app.post('/orders/:id/payments', requirePerm('order.pay'), async (c) => {
    const b = await body(c);
    const actor = actorOf(c);
    const id = pathParam(c);
    return c.json(idem(c, () => repo.addPayment(db, id, b, actor)).body, 201);
  });

  app.delete('/orders/:id/payments/:paymentId', requirePerm('order.payment.delete'), async (c) => {
    const b = await optBody(c);
    const actor = actorOf(c);
    const id = pathParam(c);
    const pid = pathParam(c, 'paymentId');
    const reason = String(b.reason ?? c.req.query('reason') ?? '');
    return c.json(idem(c, () => repo.reversePayment(db, id, pid, reason, actor)).body);
  });

  app.post('/orders/:id/refund', requirePerm('order.refund'), async (c) => {
    const b = await body(c);
    const actor = actorOf(c);
    const id = pathParam(c);
    return c.json(idem(c, () => repo.refundOrder(db, id, b, actor)).body);
  });

  app.post('/orders/:id/cancel', requirePerm('order.cancel'), async (c) => {
    const b = await optBody(c);
    const actor = actorOf(c);
    const id = pathParam(c);
    return c.json(idem(c, () => repo.cancelOrder(db, id, String(b.reason ?? ''), actor)).body);
  });

  app.patch('/orders/:id/commissions', requirePerm('order.commission.edit'), async (c) => {
    const b = await body(c);
    const actor = actorOf(c);
    const id = pathParam(c);
    const items = Array.isArray(b.items) ? (b.items as Json[]) : [];
    const canEditPaid = hasPerm(c, 'order.commission.edit_paid');
    return c.json({ items: idem(c, () => repo.updateCommissions(db, id, items, actor, canEditPaid)).body });
  });

  return app;
}
