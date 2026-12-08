// Lenxy SMP — /api/spa/customers*. Hợp đồng ở docs/lenxy-smp/03-api-spec.md mục 1.
// Mẫu bám theo apps/server/src/crm/routes.ts: route mỏng, mọi truy vấn nằm ở repo.ts.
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
import { audit } from '../audit.js';
import { requirePerm } from '../perm.js';
import * as repo from './repo.js';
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
  const id = pid(c);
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

export function spaCustomerRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaError) {
      return c.json({ error: { code: err.code, message: err.message, field: err.field, ...(err.extra ?? {}) } }, err.status);
    }
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint failed: spa_customer\.phone/i.test(msg)) {
      return c.json({ error: { code: 'duplicate_phone', message: 'Số điện thoại đã có trong hệ thống.', field: 'phone' } }, 409);
    }
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    ctx.log(`[spa/customer] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  // --- danh mục phục vụ bộ lọc và form (đi cùng quyền xem danh sách) ---
  app.get('/customer-meta', requirePerm('customer.list'), (c) =>
    c.json({
      groups: repo.listGroups(db),
      sources: repo.listSources(db),
      tags: repo.listAllTags(db),
      staff: repo.listStaffBrief(db),
      revisit_days: repo.SPA_REVISIT_DAYS,
    }),
  );

  // --- danh sách ---
  app.get('/customers', requirePerm('customer.list'), (c) => {
    const p = parse(SpaCustomerListQuerySchema, c.req.query());
    return c.json(repo.listCustomers(db, p));
  });

  // Đặt trước /customers/:id để "check-phone" không bị bắt làm id.
  app.get('/customers/check-phone', requirePerm('customer.create'), (c) =>
    c.json(repo.checkPhone(db, c.req.query('phone') ?? '', c.req.query('exclude_id') || undefined)),
  );

  // --- gộp hồ sơ trùng ---
  app.post('/customers/merge', requirePerm('customer.merge'), async (c) => {
    const b = parse(SpaCustomerMergeInputSchema, await body(c));
    const before = { keep: repo.getCustomer(db, b.keep_id), merged: repo.getCustomer(db, b.merge_id) };
    const res = repo.mergeCustomers(db, b.keep_id, b.merge_id);
    audit(db, { entity: 'spa_customer', entityId: b.keep_id, action: 'merge', before, after: res, actorId: actorId(c), ip: ip(c) });
    return c.json(res);
  });

  // --- tạo mới ---
  app.post('/customers', requirePerm('customer.create'), async (c) => {
    const input = parse(SpaCustomerInputSchema, await body(c));
    const created = repo.createCustomer(db, input);
    audit(db, { entity: 'spa_customer', entityId: created.id, action: 'create', after: created, actorId: actorId(c), ip: ip(c) });
    return c.json(created, 201);
  });

  // --- một hồ sơ ---
  app.get('/customers/:id', requirePerm('customer.view'), (c) => c.json(repo.getCustomer(db, pid(c))));

  app.get('/customers/:id/overview', requirePerm('customer.view'), (c) => c.json(repo.customerOverview(db, pid(c))));

  app.get('/customers/:id/timeline', requirePerm('customer.view'), (c) =>
    c.json(repo.customerTimeline(db, pid(c), { page: Number(c.req.query('page')) || 1, size: Number(c.req.query('size')) || 30 })),
  );

  app.patch('/customers/:id', requirePerm('customer.edit'), async (c) => {
    const id = pid(c);
    const input = parse(SpaCustomerPatchSchema, await body(c));
    const before = repo.getCustomer(db, id);
    const after = repo.updateCustomer(db, id, input);
    audit(db, { entity: 'spa_customer', entityId: id, action: 'update', before, after, actorId: actorId(c), ip: ip(c) });
    return c.json(after);
  });

  // --- hồ sơ y tế: quyền đọc và quyền ghi tách riêng ---
  app.get('/customers/:id/medical', requirePerm('customer.medical.view'), (c) => c.json(repo.getMedical(db, pid(c))));

  app.put('/customers/:id/medical', requirePerm('customer.medical.edit'), async (c) => {
    const id = pid(c);
    const input = parse(SpaMedicalRecordInputSchema, await body(c));
    const before = repo.getMedical(db, id);
    const after = repo.saveMedical(db, id, input);
    audit(db, { entity: 'spa_medical_record', entityId: id, action: 'update', before, after, actorId: actorId(c), ip: ip(c) });
    return c.json(after);
  });

  // --- ảnh trước/sau (hành trình điều trị) ---
  app.get('/customers/:id/photos', requirePerm('customer.view'), (c) => c.json(repo.listPhotos(db, pid(c))));

  app.post('/customers/:id/photos', requirePerm('customer.edit'), async (c) => {
    const id = pid(c);
    const input = parse(SpaPhotoInputSchema, await body(c));
    const photo = repo.addPhoto(db, id, input, actorStaffId(c));
    audit(db, { entity: 'spa_photo', entityId: photo.id, action: 'create', after: photo, actorId: actorId(c), ip: ip(c) });
    return c.json(photo, 201);
  });

  return app;
}
