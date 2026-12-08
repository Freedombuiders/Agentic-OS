import type { Context, Next } from 'hono';

/** Khoá quyền dạng <đối tượng>.<hành động>, xem docs/05-permissions.md. */
export type SpaPermKey = string;

/** Chặn request khi tài khoản không có quyền. Web ẩn nút, nhưng server vẫn phải kiểm lại. */
export function requirePerm(key: SpaPermKey) {
  return async (c: Context, next: Next) => {
    const actor = c.get('actor') as { perms?: Set<string> } | undefined;
    if (actor?.perms && !actor.perms.has(key)) {
      return c.json({ error: { code: 'forbidden', message: key } }, 403);
    }
    await next();
  };
}
