// Lenxy SMP — API kho. Xem docs/lenxy-smp/03-api-spec.md mục 6.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { SpaStockDocInput } from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { requirePerm } from '../perm.js';
import * as repo from './repo.js';
import { SpaStockError } from './repo.js';
import { pathParam } from '../http.js';

/** Thông tin người đăng nhập do lớp auth của module gắn vào request. */
interface SpaActor {
  staffId?: string;
  perms?: Set<string>;
}

// Nhân viên lấy từ actor do spaActorMiddleware dựng. Không nhận header: header giả được.
const actorId = (c: Context): string | null => (c.get('actor') as SpaActor | undefined)?.staffId ?? null;
const clientIp = (c: Context): string | undefined => c.req.header('x-forwarded-for') ?? undefined;
const bool = (v: string | undefined): boolean => v === '1' || v === 'true';
const int = (v: string | undefined, dflt: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : dflt;
};

async function jsonBody(c: Context): Promise<Record<string, unknown>> {
  const b = await c.req.json().catch(() => null);
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new SpaStockError('Dữ liệu gửi lên không hợp lệ.');
  return b as Record<string, unknown>;
}

export function spaStockRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaStockError) return c.json({ error: { code: 'stock', message: err.message } }, err.status);
    throw err; // để onError chung của /api/spa xử lý
  });

  // Tồn kho + dải tổng quan + danh sách kho (màn kho chỉ cần một lần gọi).
  app.get('/stock', requirePerm('stock.list'), (c) => {
    const q = c.req.query();
    return c.json(
      repo.listStock(db, {
        warehouse_id: q.warehouse_id || undefined,
        negative_only: bool(q.negative_only),
        q: q.q || undefined,
        limit: int(q.limit, 200),
        offset: int(q.offset, 0),
      }),
    );
  });

  // Phiếu gần đây, để màn kho biết phiếu nào còn nháp chờ ghi sổ.
  app.get('/stock/docs', requirePerm('stock.list'), (c) => {
    const q = c.req.query();
    return c.json(
      repo.listDocs(db, { warehouse_id: q.warehouse_id || undefined, status: q.status || undefined, kind: q.kind || undefined, limit: int(q.limit, 50) }),
    );
  });

  app.get('/stock/docs/:id', requirePerm('stock.list'), (c) => c.json(repo.getDoc(db, pathParam(c))));

  app.post('/stock/docs', requirePerm('stock.doc.create'), async (c) => {
    const parsed = SpaStockDocInput.safeParse(await jsonBody(c));
    if (!parsed.success) throw new SpaStockError(parsed.error.issues[0]?.message ?? 'Dữ liệu phiếu không hợp lệ.');
    return c.json(repo.createDoc(db, parsed.data, actorId(c), clientIp(c)), 201);
  });

  app.post('/stock/docs/:id/post', requirePerm('stock.doc.post'), (c) => c.json(repo.postDoc(db, pathParam(c), actorId(c), clientIp(c))));

  app.post('/stock/docs/:id/void', requirePerm('stock.doc.void'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const reason = b && typeof b === 'object' && 'reason' in b ? String((b as { reason: unknown }).reason ?? '') || null : null;
    return c.json(repo.voidDoc(db, pathParam(c), reason, actorId(c), clientIp(c)));
  });

  app.get('/stock/moves', requirePerm('stock.move.view'), (c) => {
    const q = c.req.query();
    return c.json(
      repo.listMoves(db, {
        product_id: q.product_id || undefined,
        warehouse_id: q.warehouse_id || undefined,
        from: q.from || undefined,
        to: q.to || undefined,
        limit: int(q.limit, 200),
        offset: int(q.offset, 0),
      }),
    );
  });

  return app;
}
