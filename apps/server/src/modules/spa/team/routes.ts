// /api/spa — lát cắt Đội ngũ & phân quyền (03-api-spec.md mục 7).
// GET|POST /staff · GET|PATCH /staff/:id · GET /staff/:id/commissions · POST /staff/:id/commissions/pay
// GET|POST /roles · PATCH /roles/:id · GET /permissions · GET|PUT /roles/:id/permissions
import { Hono } from 'hono';
import type { Context } from 'hono';
import type Database from 'better-sqlite3';
import {
  SpaCommissionPayInputSchema,
  SpaRoleInputSchema,
  SpaRolePatchSchema,
  SpaRolePermissionsInputSchema,
  SpaStaffCommissionQuerySchema,
  SpaStaffInputSchema,
  SpaStaffListQuerySchema,
  SpaStaffPatchSchema,
} from '@aios/shared';
import type { ZodType } from 'zod';
import type { ServerContext } from '../../../context.js';
import { pathParam } from '../http.js';
import { requirePerm } from '../perm.js';
import { resolveSpaActor } from './actor.js';
import * as repo from './repo.js';
import { SpaTeamError } from './repo.js';

/**
 * Id nhân viên để ghi nhật ký. Đọc theo đúng hợp đồng actor ở team/actor.ts:
 * `staffId` là tên chính, `id` giữ cho mã cũ. Chưa mount middleware thì tự suy từ phiên AIOS.
 */
function actorId(c: Context, db: Database.Database): string {
  const actor = c.get('actor') as { staffId?: string; id?: string } | undefined;
  if (actor?.staffId || actor?.id) return (actor.staffId ?? actor.id)!;
  return resolveSpaActor(db, c)?.staffId ?? 'system';
}

const ipOf = (c: Context): string | undefined => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || undefined;

export function spaTeamRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;

  app.onError((err, c) => {
    if (err instanceof SpaTeamError) {
      return c.json({ error: { code: err.code, message: err.message, field: err.field } }, err.status);
    }
    const msg = err instanceof Error ? err.message : '';
    if (/UNIQUE constraint/i.test(msg)) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    ctx.log(`[spa/team] lỗi: ${msg || 'không rõ'}`);
    return c.json({ error: { code: 'server', message: 'Lỗi máy chủ.' } }, 500);
  });

  /** Đọc thân JSON rồi kiểm bằng zod; lỗi đầu tiên trả về kèm tên ô để web tô đỏ đúng chỗ. */
  const parse = async <T>(c: Context, schema: ZodType<T>): Promise<T> => {
    const raw = await c.req.json().catch(() => null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new SpaTeamError('Dữ liệu gửi lên không hợp lệ.', 400, 'bad_body');
    const r = schema.safeParse(raw);
    if (!r.success) {
      const issue = r.error.issues[0];
      throw new SpaTeamError(issue?.message ?? 'Dữ liệu không hợp lệ.', 422, 'invalid', issue?.path.join('.') || undefined);
    }
    return r.data;
  };

  const parseQuery = <T>(c: Context, schema: ZodType<T>): T => {
    const r = schema.safeParse(c.req.query());
    if (!r.success) {
      const issue = r.error.issues[0];
      throw new SpaTeamError(issue?.message ?? 'Bộ lọc không hợp lệ.', 422, 'invalid', issue?.path.join('.') || undefined);
    }
    return r.data;
  };

  // ---------- nhân viên ----------

  app.get('/staff', requirePerm('staff.list'), (c) => {
    const q = parseQuery(c, SpaStaffListQuerySchema);
    return c.json(repo.listStaff(db, q));
  });

  app.post('/staff', requirePerm('staff.create'), async (c) => {
    const input = await parse(c, SpaStaffInputSchema);
    return c.json(repo.createStaff(db, input, actorId(c, db), ipOf(c)), 201);
  });

  app.get('/staff/:id', requirePerm('staff.list'), (c) => c.json(repo.getStaff(db, pathParam(c))));

  app.patch('/staff/:id', requirePerm('staff.edit'), async (c) => {
    const patch = await parse(c, SpaStaffPatchSchema);
    return c.json(repo.updateStaff(db, pathParam(c), patch as Record<string, unknown>, actorId(c, db), ipOf(c)));
  });

  app.get('/staff/:id/commissions', requirePerm('staff.commission.view'), (c) => {
    const q = parseQuery(c, SpaStaffCommissionQuerySchema);
    return c.json(repo.staffCommissions(db, pathParam(c), q));
  });

  // Chốt trả hoa hồng: quyền nhạy cảm, ghi nhật ký cả lúc mở màn lẫn lúc ghi.
  app.post('/staff/:id/commissions/pay', requirePerm('staff.salary.pay'), async (c) => {
    const id = pathParam(c);
    const input = await parse(c, SpaCommissionPayInputSchema);
    const actor = actorId(c, db);
    repo.auditSensitiveUse(db, 'staff.salary.pay', 'spa_staff', id, actor, { ids: input.commission_ids }, ipOf(c));
    return c.json(repo.payCommissions(db, id, input, actor, ipOf(c)));
  });

  // ---------- nhóm quyền ----------

  app.get('/roles', requirePerm('role.view'), (c) => c.json({ items: repo.listRoles(db) }));

  app.post('/roles', requirePerm('role.grant'), async (c) => {
    const input = await parse(c, SpaRoleInputSchema);
    return c.json(repo.createRole(db, input as { name: string; kind: string; status?: string; sort?: number }, actorId(c, db), ipOf(c)), 201);
  });

  app.patch('/roles/:id', requirePerm('role.grant'), async (c) => {
    const patch = await parse(c, SpaRolePatchSchema);
    return c.json(repo.updateRole(db, pathParam(c), patch as Record<string, unknown>, actorId(c, db), ipOf(c)));
  });

  // Dạng thứ hai của PATCH /roles cho client gửi id trong thân (hợp đồng API ghi "GET/POST/PATCH /roles").
  app.patch('/roles', requirePerm('role.grant'), async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const id = typeof body?.id === 'string' ? body.id : '';
    if (!id) throw new SpaTeamError('Thiếu id nhóm quyền.', 400, 'missing_id', 'id');
    const r = SpaRolePatchSchema.safeParse(body);
    if (!r.success) throw new SpaTeamError(r.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.', 422, 'invalid');
    return c.json(repo.updateRole(db, id, r.data as Record<string, unknown>, actorId(c, db), ipOf(c)));
  });

  // Toàn bộ cây quyền theo nhóm + ma trận đang áp dụng.
  app.get('/permissions', requirePerm('role.view'), (c) => c.json(repo.permissionTree(db)));

  app.get('/roles/:id/permissions', requirePerm('role.view'), (c) => {
    const id = pathParam(c);
    return c.json({ role_id: id, keys: repo.rolePermissions(db, id) });
  });

  app.put('/roles/:id/permissions', requirePerm('role.grant'), async (c) => {
    const input = await parse(c, SpaRolePermissionsInputSchema);
    return c.json(repo.setRolePermissions(db, pathParam(c), input.keys, actorId(c, db), ipOf(c)));
  });

  return app;
}
