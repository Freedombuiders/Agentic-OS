// /api/spa — lát cắt Đội ngũ & phân quyền (03-api-spec.md mục 7).
// GET|POST /staff · GET|PATCH /staff/:id · DELETE /staff/:id/google · GET /staff/:id/commissions · POST /staff/:id/commissions/pay
// GET|POST /roles · PATCH /roles/:id · GET /permissions · GET|PUT /roles/:id/permissions
// Mọi dữ liệu spa đi qua `stores.team` (SQLite cũ hoặc Postgres). Tạo/sửa nhân viên có mật khẩu: team/login.ts.
import { Hono } from 'hono';
import type { Context } from 'hono';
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
import { SpaIdempotencyError } from '../db/idempotency.js';
import { pgError, PG_FK_VIOLATION, PG_UNIQUE_VIOLATION } from '../db/pg.js';
import type { SpaStores } from '../stores.js';
import { resolveSpaActor } from './actor.js';
import { createStaffWithLogin, updateStaffWithLogin } from './login.js';
import { SpaTeamError } from './repo.js';

const ipOf = (c: Context): string | undefined => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || undefined;

export function spaTeamRoutes(ctx: ServerContext, stores: SpaStores): Hono {
  const app = new Hono();
  const team = stores.team;

  /**
   * Id nhân viên để ghi nhật ký. Đọc theo đúng hợp đồng actor ở team/actor.ts:
   * `staffId` là tên chính, `id` giữ cho mã cũ. Chưa mount middleware thì tự suy từ phiên AIOS.
   */
  const actorId = async (c: Context): Promise<string> => {
    const actor = c.get('actor') as { staffId?: string; id?: string } | undefined;
    if (actor?.staffId || actor?.id) return (actor.staffId ?? actor.id)!;
    return (await resolveSpaActor(ctx.db, team, c))?.staffId ?? 'system';
  };

  app.onError((err, c) => {
    if (err instanceof SpaTeamError) {
      return c.json({ error: { code: err.code, message: err.message, field: err.field } }, err.status);
    }
    if (err instanceof SpaIdempotencyError) return c.json({ error: { code: err.code, message: err.message } }, err.status);
    const pe = pgError(err);
    if (pe?.code === PG_UNIQUE_VIOLATION) return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng.' } }, 409);
    if (pe?.code === PG_FK_VIOLATION) return c.json({ error: { code: 'conflict', message: 'Dữ liệu liên quan không còn hoặc đang được dùng.' } }, 409);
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

  app.get('/staff', requirePerm('staff.list'), async (c) => {
    const q = parseQuery(c, SpaStaffListQuerySchema);
    return c.json(await team.listStaff(q));
  });

  app.post('/staff', requirePerm('staff.create'), async (c) => {
    const input = await parse(c, SpaStaffInputSchema);
    return c.json(await createStaffWithLogin(ctx, stores, input, await actorId(c), ipOf(c)), 201);
  });

  app.get('/staff/:id', requirePerm('staff.list'), async (c) => c.json(await team.getStaff(pathParam(c))));

  app.patch('/staff/:id', requirePerm('staff.edit'), async (c) => {
    const patch = await parse(c, SpaStaffPatchSchema);
    return c.json(await updateStaffWithLogin(ctx, stores, pathParam(c), patch as Record<string, unknown>, await actorId(c), ipOf(c)));
  });

  /** Huỷ liên kết Google: xoá tài khoản Better Auth của nhân viên, đăng xuất mọi phiên, ghi audit. */
  app.delete('/staff/:id/google', requirePerm('staff.edit'), async (c) => {
    const id = pathParam(c);
    if (!(await team.unlinkGoogle(id, await actorId(c), ipOf(c)))) {
      return c.json({ error: { code: 'not_found', message: 'Nhân viên này chưa liên kết tài khoản Google.' } }, 404);
    }
    return c.json({ ok: true });
  });

  app.get('/staff/:id/commissions', requirePerm('staff.commission.view'), async (c) => {
    const q = parseQuery(c, SpaStaffCommissionQuerySchema);
    return c.json(await team.staffCommissions(pathParam(c), q));
  });

  // Chốt trả hoa hồng: quyền nhạy cảm, ghi nhật ký cả lúc mở màn lẫn lúc ghi. Lệnh chạm tiền → nhận Idempotency-Key.
  app.post('/staff/:id/commissions/pay', requirePerm('staff.salary.pay'), async (c) => {
    const id = pathParam(c);
    const input = await parse(c, SpaCommissionPayInputSchema);
    const actor = await actorId(c);
    const key = c.req.header('Idempotency-Key')?.trim();
    const { body } = await stores.idempotency.run(
      key ? { scope: `staff.commission.pay:${id}`, key, actorId: actor, payload: input } : null,
      async () => {
        await team.auditSensitiveUse('staff.salary.pay', 'spa_staff', id, actor, { ids: input.commission_ids }, ipOf(c));
        return team.payCommissions(id, input, actor, ipOf(c));
      },
    );
    return c.json(body);
  });

  // ---------- nhóm quyền ----------

  app.get('/roles', requirePerm('role.view'), async (c) => c.json({ items: await team.listRoles() }));

  app.post('/roles', requirePerm('role.grant'), async (c) => {
    const input = await parse(c, SpaRoleInputSchema);
    return c.json(await team.createRole(input as { name: string; kind: string; status?: string; sort?: number }, await actorId(c), ipOf(c)), 201);
  });

  app.patch('/roles/:id', requirePerm('role.grant'), async (c) => {
    const patch = await parse(c, SpaRolePatchSchema);
    return c.json(await team.updateRole(pathParam(c), patch as Record<string, unknown>, await actorId(c), ipOf(c)));
  });

  // Dạng thứ hai của PATCH /roles cho client gửi id trong thân (hợp đồng API ghi "GET/POST/PATCH /roles").
  app.patch('/roles', requirePerm('role.grant'), async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const id = typeof body?.id === 'string' ? body.id : '';
    if (!id) throw new SpaTeamError('Thiếu id nhóm quyền.', 400, 'missing_id', 'id');
    const r = SpaRolePatchSchema.safeParse(body);
    if (!r.success) throw new SpaTeamError(r.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.', 422, 'invalid');
    return c.json(await team.updateRole(id, r.data as Record<string, unknown>, await actorId(c), ipOf(c)));
  });

  // Toàn bộ cây quyền theo nhóm + ma trận đang áp dụng.
  app.get('/permissions', requirePerm('role.view'), async (c) => c.json(await team.permissionTree()));

  app.get('/roles/:id/permissions', requirePerm('role.view'), async (c) => {
    const id = pathParam(c);
    return c.json({ role_id: id, keys: await team.rolePermissions(id) });
  });

  app.put('/roles/:id/permissions', requirePerm('role.grant'), async (c) => {
    const input = await parse(c, SpaRolePermissionsInputSchema);
    return c.json(await team.setRolePermissions(pathParam(c), input.keys, await actorId(c), ipOf(c)));
  });

  return app;
}
