// Lenxy SMP — /api/spa/customers*. Hợp đồng ở docs/lenxy-smp/03-api-spec.md mục 1.
// Route mỏng: mọi truy cập dữ liệu đi qua stores.customers (SQLite cũ hoặc Postgres, xem customer/store.ts).
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import type { ServerContext } from '../../../context.js';
import {
  SpaCustomerInputSchema,
  SpaCustomerListQuerySchema,
  SpaCustomerMergeInputSchema,
  SpaCustomerPatchSchema,
  SpaMedicalRecordInputSchema,
  SpaPhotoInputSchema,
} from '@aios/shared';
import { SpaIdempotencyError } from '../db/idempotency.js';
import { pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION } from '../db/pg.js';
import { requirePerm } from '../perm.js';
import type { SpaStores } from '../stores.js';
import { SpaError } from './repo.js';

/** Nhân viên đang thao tác. Auth của AIOS gắn vào c.get('actor'); chưa có thì ghi 'system'. */
function actorId(c: Context): string {
  const a = c.get('actor') as { id?: string; staffId?: string } | undefined;
  return a?.staffId ?? a?.id ?? 'system';
}
/** id nhân viên thật (dùng cho cột created_by có khoá ngoại), null khi chưa đăng nhập. */
function actorStaffId(c: Context): string | null {
  const a = c.get('actor') as { staffId?: string } | undefined;
  return a?.staffId ?? null;
}
const ip = (c: Context): string | undefined =>
  c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? c.req.header('x-real-ip') ?? undefined;

/** Mã khách trên URL. Hono trả string | undefined nên chặn sớm bằng 404. */
function pid(c: Context): string {
  const id = c.req.param('id');
  if (!id) throw new SpaError('not_found', 'Thiếu mã khách hàng.', 404);
  return id;
}

/** Thân JSON của request; sai khuôn thì 400 đúng khuôn lỗi chung. */
async function body(c: Context): Promise<Record<string, unknown>> {
  const b = await c.req.json().catch(() => null);
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new SpaError('invalid', 'Dữ liệu gửi lên không hợp lệ.', 400);
  return b as Record<string, unknown>;
}

/** Lỗi zod → 422 kèm tên ô sai, để web tô đỏ đúng ô. */
function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (!r.success) {
    const first = r.error.issues[0];
    const field = first?.path?.map((x) => String(x)).join('.');
    throw new SpaError('invalid', first?.message ?? 'Dữ liệu không hợp lệ.', 422, field || undefined);
  }
  return r.data as z.output<S>;
}

export function spaCustomerRoutes(ctx: ServerContext, stores: Pick<SpaStores, 'customers'>): Hono {
  const app = new Hono();
  const customers = stores.customers;
  const who = (c: Context) => ({ actorId: actorId(c), ip: ip(c) });

  app.onError((err, c) => {
    if (err instanceof SpaError) {
      return c.json({ error: { code: err.code, message: err.message, field: err.field, ...(err.extra ?? {}) } }, err.status);
    }
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    const msg = err instanceof Error ? err.message : '';
    const pe = pgError(err);
    if (/UNIQUE constraint failed: spa_customer\.phone/i.test(msg) || (pe?.code === PG_UNIQUE_VIOLATION && pe.constraint === 'spa_customer_phone_uq')) {
      return c.json({ error: { code: 'duplicate_phone', message: 'Số điện thoại đã có trong hệ thống.', field: 'phone' } }, 409);
    }
    if (/UNIQUE constraint/i.test(msg) || pe?.code === PG_UNIQUE_VIOLATION) {
      return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    }
    if (pe?.code === PG_FK_VIOLATION) return c.json({ error: { code: 'invalid', message: 'Dữ liệu tham chiếu không tồn tại.' } }, 422);
    ctx.log(`[spa/customer] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  // --- danh mục phục vụ bộ lọc và form (đi cùng quyền xem danh sách) ---
  app.get('/customer-meta', requirePerm('customer.list'), async (c) => c.json(await customers.customerMeta()));

  // --- danh sách ---
  app.get('/customers', requirePerm('customer.list'), async (c) => {
    const p = parse(SpaCustomerListQuerySchema, c.req.query());
    return c.json(await customers.listCustomers(p));
  });

  // Đặt trước /customers/:id để "check-phone" không bị bắt làm id.
  app.get('/customers/check-phone', requirePerm('customer.create'), async (c) =>
    c.json(await customers.checkPhone(c.req.query('phone') ?? '', c.req.query('exclude_id') || undefined)),
  );

  // --- gộp hồ sơ trùng (audit "merge" cùng transaction) ---
  app.post('/customers/merge', requirePerm('customer.merge'), async (c) => {
    const b = parse(SpaCustomerMergeInputSchema, await body(c));
    return c.json(await customers.mergeCustomers(b.keep_id, b.merge_id, who(c)));
  });

  // --- tạo mới (audit "create" cùng transaction) ---
  app.post('/customers', requirePerm('customer.create'), async (c) => {
    const input = parse(SpaCustomerInputSchema, await body(c));
    return c.json(await customers.createCustomer(input, who(c)), 201);
  });

  // --- một hồ sơ ---
  app.get('/customers/:id', requirePerm('customer.view'), async (c) => c.json(await customers.getCustomer(pid(c))));

  app.get('/customers/:id/overview', requirePerm('customer.view'), async (c) => c.json(await customers.customerOverview(pid(c))));

  app.get('/customers/:id/timeline', requirePerm('customer.view'), async (c) =>
    c.json(await customers.customerTimeline(pid(c), { page: Number(c.req.query('page')) || 1, size: Number(c.req.query('size')) || 30 })),
  );

  app.patch('/customers/:id', requirePerm('customer.edit'), async (c) => {
    const id = pid(c);
    const input = parse(SpaCustomerPatchSchema, await body(c));
    return c.json(await customers.updateCustomer(id, input, who(c)));
  });

  // --- hồ sơ y tế: quyền đọc và quyền ghi tách riêng ---
  app.get('/customers/:id/medical', requirePerm('customer.medical.view'), async (c) => c.json(await customers.getMedical(pid(c))));

  app.put('/customers/:id/medical', requirePerm('customer.medical.edit'), async (c) => {
    const id = pid(c);
    const input = parse(SpaMedicalRecordInputSchema, await body(c));
    return c.json(await customers.saveMedical(id, input, who(c)));
  });

  // --- ảnh trước/sau (hành trình điều trị) ---
  app.get('/customers/:id/photos', requirePerm('customer.view'), async (c) => c.json(await customers.listPhotos(pid(c))));

  app.post('/customers/:id/photos', requirePerm('customer.edit'), async (c) => {
    const id = pid(c);
    const input = parse(SpaPhotoInputSchema, await body(c));
    return c.json(await customers.addPhoto(id, input, actorStaffId(c), who(c)), 201);
  });

  return app;
}
