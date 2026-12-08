// Lenxy SMP — API kho. Xem docs/lenxy-smp/03-api-spec.md mục 6.
// Dữ liệu đi qua stores.stock (SQLite cũ hoặc Postgres), route chỉ lo đọc body, kiểm quyền, Idempotency-Key.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { SpaStockDocInput } from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { requirePerm } from '../perm.js';
import { SpaStockError } from './repo.js';
import { pathParam } from '../http.js';
import { SpaIdempotencyError, type IdemRequest } from '../db/idempotency.js';
import { pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION } from '../db/pg.js';
import type { SpaStores } from '../stores.js';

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

/** Idempotency-Key (tuỳ chọn) → yêu cầu giữ chỗ. scope theo lệnh + id, không theo URL. */
function idemReq(c: Context, scope: string, payload: unknown): IdemRequest | null {
  const key = c.req.header('Idempotency-Key')?.trim();
  return key ? { scope, key, actorId: actorId(c) ?? 'anonymous', payload } : null;
}

export function spaStockRoutes(ctx: ServerContext, stores: SpaStores): Hono {
  const app = new Hono();
  const s = stores.stock;

  app.onError((err, c) => {
    if (err instanceof SpaStockError) return c.json({ error: { code: 'stock', message: err.message } }, err.status);
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    const pe = pgError(err);
    if (pe?.code === PG_UNIQUE_VIOLATION) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    if (pe?.code === PG_FK_VIOLATION) {
      return c.json({ error: { code: 'stock', message: 'Kho, sản phẩm hoặc nhân viên không tồn tại.' } }, 422);
    }
    throw err; // để onError chung của /api/spa xử lý
  });

  /** Chạy lệnh ghi kho qua idempotency; replay trả nguyên kết quả cũ kèm header Idempotency-Replayed. */
  const idem = async <T>(c: Context, req: IdemRequest | null, run: () => Promise<T>): Promise<T> => {
    const out = await stores.idempotency.run(req, run);
    if (out.replay) c.header('Idempotency-Replayed', 'true');
    return out.body;
  };

  // Tồn kho + dải tổng quan + danh sách kho (màn kho chỉ cần một lần gọi).
  app.get('/stock', requirePerm('stock.list'), async (c) => {
    const q = c.req.query();
    const r = await s.listStock({
      warehouse_id: q.warehouse_id || undefined,
      negative_only: bool(q.negative_only),
      q: q.q || undefined,
      limit: int(q.limit, 200),
      offset: int(q.offset, 0),
    });
    // Ảnh bìa sản phẩm để màn kho nhìn ra hàng nhanh hơn đọc mã.
    const covers = await stores.images.coverMap('product', [...new Set(r.items.map((i) => i.product_id))]);
    return c.json({ ...r, items: r.items.map((i) => ({ ...i, cover_url: covers[i.product_id]?.url ?? null })) });
  });

  // Phiếu gần đây, để màn kho biết phiếu nào còn nháp chờ ghi sổ.
  app.get('/stock/docs', requirePerm('stock.list'), async (c) => {
    const q = c.req.query();
    return c.json(
      await s.listDocs({ warehouse_id: q.warehouse_id || undefined, status: q.status || undefined, kind: q.kind || undefined, limit: int(q.limit, 50) }),
    );
  });

  app.get('/stock/docs/:id', requirePerm('stock.list'), async (c) => c.json(await s.getDoc(pathParam(c))));

  app.post('/stock/docs', requirePerm('stock.doc.create'), async (c) => {
    const parsed = SpaStockDocInput.safeParse(await jsonBody(c));
    if (!parsed.success) throw new SpaStockError(parsed.error.issues[0]?.message ?? 'Dữ liệu phiếu không hợp lệ.');
    const input = parsed.data;
    // Tạo kèm post: true là lệnh ghi kho → nhận Idempotency-Key như post/void.
    const doc = await idem(c, idemReq(c, 'stock.create', input), () => s.createDoc(input, actorId(c), clientIp(c)));
    return c.json(doc, 201);
  });

  app.post('/stock/docs/:id/post', requirePerm('stock.doc.post'), async (c) => {
    const id = pathParam(c);
    return c.json(await idem(c, idemReq(c, `stock.post:${id}`, {}), () => s.postDoc(id, actorId(c), clientIp(c))));
  });

  app.post('/stock/docs/:id/void', requirePerm('stock.doc.void'), async (c) => {
    const id = pathParam(c);
    const b = await c.req.json().catch(() => ({}));
    const reason = b && typeof b === 'object' && 'reason' in b ? String((b as { reason: unknown }).reason ?? '') || null : null;
    return c.json(await idem(c, idemReq(c, `stock.void:${id}`, { reason }), () => s.voidDoc(id, reason, actorId(c), clientIp(c))));
  });

  app.get('/stock/moves', requirePerm('stock.move.view'), async (c) => {
    const q = c.req.query();
    return c.json(
      await s.listMoves({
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
