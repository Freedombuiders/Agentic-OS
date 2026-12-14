// Lenxy SMP — catalog: dịch vụ, sản phẩm, danh mục, nhãn hiệu. Hợp đồng ở docs/lenxy-smp/03-api-spec.md mục 6.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import {
  SPA_CATALOG_IMAGE_BYTES,
  SPA_CATALOG_IMAGE_MAX,
  SpaCatalogImageOrder,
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
import { SpaIdempotencyError } from '../db/idempotency.js';
import { pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION } from '../db/pg.js';
import { requirePerm } from '../perm.js';
import type { SpaStores } from '../stores.js';
import { SpaCatalogError, type SpaTermKind } from './repo.js';
import type { SpaCover, SpaStoredImage } from './images.js';
import { readImageFile, removeImageFile, saveImage } from './media.js';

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

export function spaCatalogRoutes(ctx: ServerContext, stores: Pick<SpaStores, 'catalog' | 'images'>): Hono {
  const app = new Hono();
  const catalog = stores.catalog;
  const images = stores.images;

  /** Gắn ảnh bìa + số ảnh vào sản phẩm/dịch vụ trả về (một truy vấn cho cả trang). */
  const withCovers = async <T extends { id: string }>(kind: 'product' | 'service', items: T[]) => {
    const m: Record<string, SpaCover> = await images.coverMap(kind, items.map((i) => i.id));
    return items.map((i) => ({ ...i, cover_url: m[i.id]?.url ?? null, image_count: m[i.id]?.count ?? 0 }));
  };
  const withCover = async <T extends { id: string }>(kind: 'product' | 'service', item: T) => (await withCovers(kind, [item]))[0]!;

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
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    const msg = err instanceof Error ? err.message : '';
    const pe = pgError(err);
    if (/UNIQUE constraint/i.test(msg) || pe?.code === PG_UNIQUE_VIOLATION) {
      return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    }
    // FK ở Postgres: tham chiếu không tồn tại khi ghi, hoặc còn mục đang dùng khi xoá.
    if (pe?.code === PG_FK_VIOLATION) return c.json({ error: { code: 'conflict', message: 'Dữ liệu đang được tham chiếu hoặc không tồn tại.' } }, 409);
    if (/CHECK constraint/i.test(msg) || pe?.code === '23514' || pe?.code === '22P02' || pe?.code === '22003') return c.json({ error: { code: 'invalid', message: 'Giá trị không hợp lệ.' } }, 422);
    ctx.log(`[spa/catalog] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  // ---------- dịch vụ ----------

  app.get('/services', requirePerm('service.list'), async (c) => {
    const r = await catalog.listServices(parseQuery(c, SpaServiceQuery));
    return c.json({ ...r, items: await withCovers('service', r.items) });
  });

  app.post('/services', requirePerm('service.create'), async (c) =>
    c.json(await catalog.createService(await parseBody(c, SpaServiceInput), actorId(c), clientIp(c)), 201),
  );

  app.get('/services/:id', requirePerm('service.list'), async (c) => c.json(await withCover('service', await catalog.getService(pathId(c)))));

  app.patch('/services/:id', requirePerm('service.edit'), async (c) =>
    c.json(await catalog.updateService(pathId(c), await parseBody(c, SpaServicePatch), actorId(c), clientIp(c))),
  );

  // Định mức vật tư tiêu hao cho 1 lần làm dịch vụ.
  app.get('/services/:id/consumables', requirePerm('service.list'), async (c) =>
    c.json({ items: await catalog.listConsumables(pathId(c)) }),
  );

  app.put('/services/:id/consumables', requirePerm('service.consumable.edit'), async (c) => {
    const body = await parseBody(c, SpaServiceConsumablePut);
    return c.json({ items: await catalog.putConsumables(pathId(c), body.items, actorId(c), clientIp(c)) });
  });

  // Hoa hồng 4 vai trò cho một dịch vụ.
  app.get('/services/:id/commission', requirePerm('service.list'), async (c) =>
    c.json({ items: await catalog.listCommission('service', pathId(c)) }),
  );

  app.put('/services/:id/commission', requirePerm('service.commission.edit'), async (c) => {
    const body = await parseBody(c, SpaCommissionPut);
    return c.json({ items: await catalog.putCommission('service', pathId(c), body.rules, actorId(c), clientIp(c)) });
  });

  // ---------- sản phẩm ----------

  // Danh sách sản phẩm KHÔNG bao giờ kèm giá nhập: xem repo.toProduct().
  app.get('/products', requirePerm('product.list'), async (c) => {
    const r = await catalog.listProducts(parseQuery(c, SpaProductQuery));
    return c.json({ ...r, items: await withCovers('product', r.items) });
  });

  app.post('/products', requirePerm('product.create'), async (c) =>
    c.json(await catalog.createProduct(await parseBody(c, SpaProductInput), actorId(c), clientIp(c)), 201),
  );

  app.get('/products/:id', requirePerm('product.list'), async (c) => c.json(await withCover('product', await catalog.getProduct(pathId(c)))));

  app.patch('/products/:id', requirePerm('product.edit'), async (c) =>
    c.json(await catalog.updateProduct(pathId(c), await parseBody(c, SpaProductPatch), actorId(c), clientIp(c))),
  );

  // Giá nhập tách riêng vì là dữ liệu nhạy cảm; không có quyền thì requirePerm trả 403 và web hiện ****.
  app.get('/products/:id/cost', requirePerm('product.cost.view'), async (c) => c.json(await catalog.productCost(pathId(c))));

  // Hoa hồng của sản phẩm dùng chung bảng cấu hình với dịch vụ.
  app.get('/products/:id/commission', requirePerm('product.list'), async (c) =>
    c.json({ items: await catalog.listCommission('product', pathId(c)) }),
  );

  app.put('/products/:id/commission', requirePerm('service.commission.edit'), async (c) => {
    const body = await parseBody(c, SpaCommissionPut);
    return c.json({ items: await catalog.putCommission('product', pathId(c), body.rules, actorId(c), clientIp(c)) });
  });

  // ---------- ảnh minh hoạ ----------
  // Một hoặc nhiều ảnh cho mỗi sản phẩm/dịch vụ; ảnh đầu tiên là ảnh bìa. Tải lên dạng multipart, trường `files`.

  const kinds = [
    { kind: 'product' as const, base: '/products', view: 'product.list', edit: 'product.edit' },
    { kind: 'service' as const, base: '/services', view: 'service.list', edit: 'service.edit' },
  ];
  for (const { kind, base, view, edit } of kinds) {
    app.get(`${base}/:id/images`, requirePerm(view), async (c) => c.json({ items: await images.listImages(kind, pathId(c)) }));

    app.post(`${base}/:id/images`, requirePerm(edit), async (c) => {
      const id = pathId(c);
      const form = await c.req.parseBody({ all: true }).catch(() => null);
      const raw = form?.files ?? form?.['files[]'];
      const files = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((f): f is File => typeof f !== 'string');
      if (!files.length) throw new SpaCatalogError('invalid', 'Chưa chọn ảnh nào.', 400);
      if (files.length > SPA_CATALOG_IMAGE_MAX) throw new SpaCatalogError('invalid', `Mỗi lần tải tối đa ${SPA_CATALOG_IMAGE_MAX} ảnh.`, 400);
      const big = files.find((f) => f.size > SPA_CATALOG_IMAGE_BYTES);
      if (big) throw new SpaCatalogError('invalid', `Ảnh "${big.name}" lớn hơn ${SPA_CATALOG_IMAGE_BYTES / 1024 / 1024} MB.`, 400);
      const saved: SpaStoredImage[] = [];
      try {
        for (const f of files) {
          const s = saveImage(ctx.dataDir, new Uint8Array(await f.arrayBuffer()));
          if (!s) throw new SpaCatalogError('invalid', `"${f.name}" không phải ảnh JPG, PNG, WebP hoặc GIF.`, 400);
          saved.push(s);
        }
        return c.json({ items: await images.addImages(kind, id, saved, actorId(c), clientIp(c)) }, 201);
      } catch (e) {
        // Ghi DB hỏng (quá số ảnh, mục không tồn tại…) thì bỏ file vừa ghi, không để file mồ côi.
        for (const s of saved) removeImageFile(ctx.dataDir, s.file);
        throw e;
      }
    });

    app.delete(`${base}/:id/images/:imageId`, requirePerm(edit), async (c) => {
      const out = await images.deleteImage(kind, pathId(c), c.req.param('imageId') ?? '', actorId(c), clientIp(c));
      removeImageFile(ctx.dataDir, out.file);
      return c.json({ items: out.items });
    });

    app.put(`${base}/:id/images/order`, requirePerm(edit), async (c) => {
      const body = await parseBody(c, SpaCatalogImageOrder);
      return c.json({ items: await images.reorderImages(kind, pathId(c), body.ids, actorId(c), clientIp(c)) });
    });
  }

  // File ảnh: cần đăng nhập và quyền xem sản phẩm hoặc dịch vụ. Tên file là uuid nên cache lâu được.
  app.get('/media/:file', async (c: Context) => {
    const perms = (c.get('actor') as { perms?: Set<string> } | undefined)?.perms;
    if (!perms?.has('product.list') && !perms?.has('service.list'))
      return c.json({ error: { code: 'forbidden', message: 'Thiếu quyền xem sản phẩm/dịch vụ.' } }, perms ? 403 : 401);
    const f = readImageFile(ctx.dataDir, c.req.param('file') ?? '');
    if (!f) return c.json({ error: { code: 'not_found', message: 'Không có ảnh.' } }, 404);
    return new Response(Buffer.from(f.bytes), { headers: { 'content-type': f.mime, 'cache-control': 'private, max-age=31536000, immutable' } });
  });

  // ---------- danh mục & nhãn hiệu ----------

  // Ba bảng tra cứu cùng hình dạng nên gắn route bằng một vòng lặp, đường dẫn theo đúng API spec.
  const terms: { path: string; kind: SpaTermKind }[] = [
    { path: '/categories/service', kind: 'service' },
    { path: '/categories/product', kind: 'product' },
    { path: '/brands', kind: 'brand' },
  ];
  for (const { path, kind } of terms) {
    app.get(path, requirePerm('category.view'), async (c) => c.json({ items: await catalog.listTerms(kind) }));
    app.post(path, requirePerm('category.create'), async (c) =>
      c.json(await catalog.createTerm(kind, await parseBody(c, SpaCatalogTermInput), actorId(c), clientIp(c)), 201),
    );
    app.patch(`${path}/:id`, requirePerm('category.edit'), async (c) =>
      c.json(await catalog.updateTerm(kind, pathId(c), await parseBody(c, SpaCatalogTermPatch), actorId(c), clientIp(c))),
    );
    // Còn mục đang dùng thì 409 kèm used_count để web nói rõ phải gỡ bao nhiêu mục trước.
    app.delete(`${path}/:id`, requirePerm('category.delete'), async (c) =>
      c.json(await catalog.deleteTerm(kind, pathId(c), actorId(c), clientIp(c))),
    );
  }

  return app;
}
