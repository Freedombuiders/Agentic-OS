// Tiện ích HTTP dùng chung cho module spa.
// Lý do tồn tại: apps/server bật `noUncheckedIndexedAccess`, nên `c.req.param('id')`
// luôn có kiểu `string | undefined`. Truyền thẳng vào repo sẽ không biên dịch được.
// Thay vì mỗi lát cắt tự khai một helper riêng (đã xảy ra: `pid`, `pathId`),
// mọi lát cắt dùng chung hàm này để hành vi khi thiếu tham số là như nhau.
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';

/** Lấy tham số đường dẫn, chắc chắn là string. Thiếu -> 404 thay vì ném undefined xuống tầng DB. */
export function pathParam(c: Context, name = 'id'): string {
  const v = c.req.param(name);
  if (!v) {
    throw new HTTPException(404, {
      message: JSON.stringify({ error: { code: 'not_found', message: `Thiếu tham số đường dẫn: ${name}` } }),
    });
  }
  return v;
}
