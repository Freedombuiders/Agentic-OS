// /api/passcodes: quản trị tạo/sửa/xoá mã đăng nhập. Chỉ quản trị (luật trong policy.ts). Không bao giờ trả lại mã đã lưu.
import { Hono } from 'hono';
import type { AuthInstance } from './index.js';
import {
  checkCode,
  codeTaken,
  deletePasscode,
  getPasscode,
  insertPasscode,
  listPasscodes,
  NAME_MAX,
  normalizeCode,
  toView,
  updatePasscode,
} from './passcode.js';
import type { Role } from './types.js';
import { corePgOf } from '../pg/core.js';
import { pgError, PG_UNIQUE_VIOLATION } from '../modules/spa/db/pg.js';

const ROLES: Role[] = ['admin', 'member'];
type Bad = { error: string; code: 'weak' | 'duplicate' | 'bad_request' | 'unavailable' };

export function passcodeAdminRoutes(auth: AuthInstance): Hono {
  const r = new Hono();
  const { db, now } = auth;
  const pc = auth.passcode;

  const name = (raw: unknown): string | Bad => {
    const v = typeof raw === 'string' ? raw.trim() : '';
    if (!v) return { error: 'Hãy nhập tên người dùng mã.', code: 'bad_request' };
    if (v.length > NAME_MAX) return { error: `Tên dài tối đa ${NAME_MAX} ký tự.`, code: 'bad_request' };
    return v;
  };
  const role = (raw: unknown): Role | Bad => (ROLES.includes(raw as Role) ? (raw as Role) : { error: 'Vai trò không hợp lệ.', code: 'bad_request' });
  const codeHash = async (raw: unknown, exceptId?: number): Promise<string | Bad> => {
    const code = normalizeCode(raw);
    const weak = checkCode(code);
    if (weak) return { error: weak, code: 'weak' };
    const h = pc.hash(code);
    if (await codeTaken(await corePgOf(db), h, exceptId)) return { error: 'Mã này đã có người dùng. Chọn mã khác.', code: 'duplicate' };
    return h;
  };
  const isBad = (v: unknown): v is Bad => typeof v === 'object' && v !== null && 'code' in v;
  const id = (raw: string): number | null => (/^\d{1,12}$/.test(raw) ? Number(raw) : null);
  const unavailable = (): Bad => ({ error: pc.reason ?? 'Đăng nhập bằng mã đang tắt.', code: 'unavailable' });

  /** Hai người cùng đặt một mã đúng lúc: ràng buộc UNIQUE chặn người sau, báo như trùng mã. */
  const duplicate = (e: unknown): Bad | null =>
    pgError(e)?.code === PG_UNIQUE_VIOLATION ? { error: 'Mã này đã có người dùng. Chọn mã khác.', code: 'duplicate' } : null;

  r.get('/', async (c) => {
    const t = now();
    const pg = await corePgOf(db);
    const items = await Promise.all((await listPasscodes(pg)).map((row) => toView(pg, row, t)));
    return c.json({ available: pc.available, reason: pc.reason, items });
  });

  r.post('/', async (c) => {
    if (!pc.available) return c.json(unavailable(), 400);
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const n = name(body?.name);
    if (isBad(n)) return c.json(n, 400);
    const ro = role(body?.role ?? 'member');
    if (isBad(ro)) return c.json(ro, 400);
    const h = await codeHash(body?.code);
    if (isBad(h)) return c.json(h, 400);
    const t = now();
    const pg = await corePgOf(db);
    try {
      return c.json({ item: await toView(pg, await insertPasscode(pg, { name: n, role: ro, codeHash: h }, t), t) }, 201);
    } catch (e) {
      const d = duplicate(e);
      if (d) return c.json(d, 400);
      throw e;
    }
  });

  r.patch('/:id', async (c) => {
    const pid = id(c.req.param('id'));
    const pg = await corePgOf(db);
    if (pid === null || !(await getPasscode(pg, pid))) return c.json({ error: 'Không tìm thấy mã.', code: 'not_found' }, 404);
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return c.json({ error: 'Thiếu dữ liệu.', code: 'bad_request' }, 400);
    const patch: { name?: string; role?: Role; enabled?: boolean; codeHash?: string } = {};
    if (body.name !== undefined) {
      const n = name(body.name);
      if (isBad(n)) return c.json(n, 400);
      patch.name = n;
    }
    if (body.role !== undefined) {
      const ro = role(body.role);
      if (isBad(ro)) return c.json(ro, 400);
      patch.role = ro;
    }
    if (body.enabled !== undefined) {
      if (typeof body.enabled !== 'boolean') return c.json({ error: 'enabled phải là true/false.', code: 'bad_request' }, 400);
      if (body.enabled && !pc.available) return c.json(unavailable(), 400);
      patch.enabled = body.enabled;
    }
    if (body.code !== undefined) {
      if (!pc.available) return c.json(unavailable(), 400);
      const h = await codeHash(body.code, pid);
      if (isBad(h)) return c.json(h, 400);
      patch.codeHash = h;
    }
    const t = now();
    try {
      const row = await updatePasscode(pg, pid, patch, t);
      if (!row) return c.json({ error: 'Không tìm thấy mã.', code: 'not_found' }, 404);
      return c.json({ item: await toView(pg, row, t) });
    } catch (e) {
      const d = duplicate(e);
      if (d) return c.json(d, 400);
      throw e;
    }
  });

  r.delete('/:id', async (c) => {
    const pid = id(c.req.param('id'));
    if (pid === null || !(await deletePasscode(await corePgOf(db), pid))) return c.json({ error: 'Không tìm thấy mã.', code: 'not_found' }, 404);
    return c.json({ ok: true });
  });

  return r;
}
