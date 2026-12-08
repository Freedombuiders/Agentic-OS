import type { Context, Next } from 'hono';

/** Khoá quyền dạng <đối tượng>.<hành động>, xem docs/05-permissions.md. */
export type SpaPermKey = string;

interface ActorLike {
  staffId?: string;
  perms?: Set<string>;
}

/**
 * Chặn request khi tài khoản không có quyền. Web ẩn nút, nhưng server vẫn phải kiểm lại.
 *
 * FAIL-CLOSED: không dựng được actor -> 401, không bao giờ cho đi tiếp.
 * Bản đầu của hàm này cho qua khi `actor` chưa có, để các lát cắt chạy song song còn thử được.
 * Hệ quả: toàn bộ /api/spa mở toang. Nay spaActorMiddleware đã mount ở routes.ts nên
 * không còn lý do để nới. Middleware cố ý KHÔNG set actor khi không dựng được, để chỗ này quyết.
 */
export function requirePerm(key: SpaPermKey) {
  return async (c: Context, next: Next) => {
    const actor = c.get('actor') as ActorLike | undefined;

    if (!actor?.staffId) {
      return c.json(
        {
          error: {
            code: 'unauthorized',
            message:
              'Chưa xác định được nhân viên thực hiện. Đăng nhập lại; nếu đang chạy máy lẻ, đặt AIOS_SPA_ACTOR_STAFF trong .env.',
          },
        },
        401,
      );
    }
    if (!actor.perms?.has(key)) {
      return c.json({ error: { code: 'forbidden', message: `Thiếu quyền: ${key}` } }, 403);
    }
    await next();
  };
}
