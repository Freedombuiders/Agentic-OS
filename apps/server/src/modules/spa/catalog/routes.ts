// Lenxy SMP — catalog: dịch vụ, sản phẩm, danh mục, nhãn hiệu. Hợp đồng ở docs/lenxy-smp/03-api-spec.md mục 6.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import {
  SpaCatalogTermInput,
  SpaCatalogTermPatch,
  SpaCommissionPut,
  SpaProductInput,
  SpaProductPatch,
  SpaProductQuery,
  SpaServiceConsumablePut,
  SpaServiceInput,
  SpaServicePatch,
  SpaServiceQuery,
} from '@aios/shared';
import type { ServerContext } from '../../../context.js';
import { requirePerm } from '../perm.js';
import * as repo from './repo.js';
import { SpaCatalogError, type SpaTermKind } from './repo.js';

/** Người đang thao tác, lấy từ middleware xác thực của AIOS. Chưa gắn thì ghi nhật ký dưới tên hệ thống. */
function actorId(c: Context): string {
  const actor = c.get('actor') as { id?: string } | undefined;
  return actor?.id ?? 'system';
}
const clientIp = (c: Context): string | undefined =>
  c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || undefined;

/** Mã trên đường dẫn. Hono trả undefined khi thiếu nên chặn sớm cho thông báo rõ ràng. */
function pathId(c: Context): string {
  const id = c.req.param('id');
  if (!id) throw new SpaCatalogError('not_found', 'Thiếu mã trên đường dẫn.', 404);
  return id;
}

/** Đọc JSON body và kiểm bằng zod; sai thì 422 kèm tên trường để web tô đúng ô nhập. */
async function parseBody<T extends z.ZodTypeAny>(c: Context, schema: T): Promise<z.infer<T>> {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new SpaCatalogError('invalid', issue?.message ?? 'Dữ liệu gửi lên không hợp lệ.', 400, {
      field: issue?.path.join('.') || undefined,
      status422: true,
    });
  }
  return r.data;
}

function parseQuery<T extends z.ZodTypeAny>(c: Context, schema: T): z.infer<T> {
  const r = schema.safeParse(c.req.query());
  if (!r.success) throw new SpaCatalogError('invalid', 'Tham số lọc không hợp lệ.', 400);
  return r.data;
}

export function spaCatalogRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaCatalogError) {
      const status = err.extra?.status422 ? 422 : err.status;
      const field = err.extra?.field as string | undefined;
      const used = err.extra?.used_count as number | undefined;
      return c.json(
        { error: { code: err.code, message: err.message, ...(field ? { field } : {}), ...(used != null ? { used_count: used } : {}) } },
        status as 400 | 404 | 409 | 422,
      );
    }
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    if (/CHECK constraint/i.test(msg)) return c.json({ error: { code: 'invalid', message: 'Giá trị không hợp lệ.' } }, 422);
    ctx.log(`[spa/catalog] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  // ---------- dịch vụ ----------

  app.get('/services', requirePerm('service.list'), (c) => c.json(repo.listServices(db, parseQuery(c, SpaServiceQuery))));

  app.post('/services', requirePerm('service.create'), async (c) =>
    c.json(repo.createService(db, await parseBody(c, SpaServiceInput), actorId(c), clientIp(c)), 201),
  );

  app.get('/services/:id', requirePerm('service.list'), (c) => c.json(repo.getService(db, pathId(c))));

  app.patch('/services/:id', requirePerm('service.edit'), async (c) =>
    c.json(repo.updateService(db, pathId(c), await parseBody(c, SpaServicePatch), actorId(c), clientIp(c))),
  );

  // Định mức vật tư tiêu hao cho 1 lần làm dịch vụ.
  app.get('/services/:id/consumables', requirePerm('service.list'), (c) =>
    c.json({ items: repo.listConsumables(db, pathId(c)) }),
  );

  app.put('/services/:id/consumables', requirePerm('service.consumable.edit'), async (c) => {
    const body = await parseBody(c, SpaServiceConsumablePut);
    return c.json({ items: repo.putConsumables(db, pathId(c), body.items, actorId(c), clientIp(c)) });
  });

  // Hoa hồng 4 vai trò cho một dịch vụ.
  app.get('/services/:id/commission', requirePerm('service.list'), (c) =>
    c.json({ items: repo.listCommission(db, 'service', pathId(c)) }),
  );

  app.put('/services/:id/commission', requirePerm('service.commission.edit'), async (c) => {
    const body = await parseBody(c, SpaCommissionPut);
    return c.json({ items: repo.putCommission(db, 'service', pathId(c), body.rules, actorId(c), clientIp(c)) });
  });

  // ---------- sản phẩm ----------

  // Danh sách sản phẩm KHÔNG bao giờ kèm giá nhập: xem repo.toProduct().
  app.get('/products', requirePerm('product.list'), (c) => c.json(repo.listProducts(db, parseQuery(c, SpaProductQuery))));

  app.post('/products', requirePerm('product.create'), async (c) =>
    c.json(repo.createProduct(db, await parseBody(c, SpaProductInput), actorId(c), clientIp(c)), 201),
  );

  app.get('/products/:id', requirePerm('product.list'), (c) => c.json(repo.getProduct(db, pathId(c))));

  app.patch('/products/:id', requirePerm('product.edit'), async (c) =>
    c.json(repo.updateProduct(db, pathId(c), await parseBody(c, SpaProductPatch), actorId(c), clientIp(c))),
  );

  // Giá nhập tách riêng vì là dữ liệu nhạy cảm; không có quyền thì requirePerm trả 403 và web hiện ****.
  app.get('/products/:id/cost', requirePerm('product.cost.view'), (c) => c.json(repo.productCost(db, pathId(c))));

  // Hoa hồng của sản phẩm dùng chung bảng cấu hình với dịch vụ.
  app.get('/products/:id/commission', requirePerm('product.list'), (c) =>
    c.json({ items: repo.listCommission(db, 'product', pathId(c)) }),
  );

  app.put('/products/:id/commission', requirePerm('service.commission.edit'), async (c) => {
    const body = await parseBody(c, SpaCommissionPut);
    return c.json({ items: repo.putCommission(db, 'product', pathId(c), body.rules, actorId(c), clientIp(c)) });
  });

  // ---------- danh mục & nhãn hiệu ----------

  // Ba bảng tra cứu cùng hình dạng nên gắn route bằng một vòng lặp, đường dẫn theo đúng API spec.
  const terms: { path: string; kind: SpaTermKind }[] = [
    { path: '/categories/service', kind: 'service' },
    { path: '/categories/product', kind: 'product' },
    { path: '/brands', kind: 'brand' },
  ];
  for (const { path, kind } of terms) {
    app.get(path, requirePerm('category.view'), (c) => c.json({ items: repo.listTerms(db, kind) }));
    app.post(path, requirePerm('category.create'), async (c) =>
      c.json(repo.createTerm(db, kind, await parseBody(c, SpaCatalogTermInput), actorId(c), clientIp(c)), 201),
    );
    app.patch(`${path}/:id`, requirePerm('category.edit'), async (c) =>
      c.json(repo.updateTerm(db, kind, pathId(c), await parseBody(c, SpaCatalogTermPatch), actorId(c), clientIp(c))),
    );
    // Còn mục đang dùng thì 409 kèm used_count để web nói rõ phải gỡ bao nhiêu mục trước.
    app.delete(`${path}/:id`, requirePerm('category.delete'), (c) =>
      c.json(repo.deleteTerm(db, kind, pathId(c), actorId(c), clientIp(c))),
    );
  }

  return app;
}
