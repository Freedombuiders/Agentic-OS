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
  const codeHash = (raw: unknown, exceptId?: number): string | Bad => {
    const code = normalizeCode(raw);
    const weak = checkCode(code);
    if (weak) return { error: weak, code: 'weak' };
    const h = pc.hash(code);
    if (codeTaken(db, h, exceptId)) return { error: 'Mã này đã có người dùng. Chọn mã khác.', code: 'duplicate' };
    return h;
  };
  const isBad = (v: unknown): v is Bad => typeof v === 'object' && v !== null && 'code' in v;
  const id = (raw: string): number | null => (/^\d{1,12}$/.test(raw) ? Number(raw) : null);
  const unavailable = (): Bad => ({ error: pc.reason ?? 'Đăng nhập bằng mã đang tắt.', code: 'unavailable' });

  r.get('/', (c) => {
    const t = now();
    return c.json({ available: pc.available, reason: pc.reason, items: listPasscodes(db).map((row) => toView(db, row, t)) });
  });

  r.post('/', async (c) => {
    if (!pc.available) return c.json(unavailable(), 400);
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const n = name(body?.name);
    if (isBad(n)) return c.json(n, 400);
    const ro = role(body?.role ?? 'member');
    if (isBad(ro)) return c.json(ro, 400);
    const h = codeHash(body?.code);
    if (isBad(h)) return c.json(h, 400);
    const t = now();
    return c.json({ item: toView(db, insertPasscode(db, { name: n, role: ro, codeHash: h }, t), t) }, 201);
  });

  r.patch('/:id', async (c) => {
    const pid = id(c.req.param('id'));
    if (pid === null || !getPasscode(db, pid)) return c.json({ error: 'Không tìm thấy mã.', code: 'not_found' }, 404);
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
      const h = codeHash(body.code, pid);
      if (isBad(h)) return c.json(h, 400);
      patch.codeHash = h;
    }
    const t = now();
    return c.json({ item: toView(db, updatePasscode(db, pid, patch, t)!, t) });
  });

  r.delete('/:id', (c) => {
    const pid = id(c.req.param('id'));
    if (pid === null || !deletePasscode(db, pid)) return c.json({ error: 'Không tìm thấy mã.', code: 'not_found' }, 404);
    return c.json({ ok: true });
  });

  return r;
}
