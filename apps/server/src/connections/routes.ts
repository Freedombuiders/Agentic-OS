import { Hono } from 'hono';
import { connectionCreateSchema, connectionUpdateSchema, emailAddressSchema, probeInputSchema } from '@aios/shared';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import { ConnectionsError, getConnectionsService } from './service.js';

const signinSchema = z.object({ redirectBase: z.string().trim().max(200).optional() });
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

/** Không có Origin (curl, server gọi) hoặc origin loopback. */
function sameMachineOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  try {
    return /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(new URL(origin).hostname);
  } catch {
    return false;
  }
}

/** Mount tại /api/connections (xem app.ts). */
export function connectionsRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getConnectionsService(ctx);
  const json = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);
  const bad = (e: z.ZodError) => new ConnectionsError(e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');

  // Chống trang web lạ trong trình duyệt gửi lệnh tới 127.0.0.1 (CSRF): API này tạo được kết nối stdio = chạy lệnh trên máy.
  // Mọi lệnh ghi phải là JSON (request "đơn giản" text/plain không qua được) và không đến từ origin ngoài máy.
  r.use('*', async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS') return next();
    if (!sameMachineOrigin(c.req.header('origin')) || c.req.header('sec-fetch-site') === 'cross-site') {
      return c.json({ error: 'Origin không được phép.' }, 403);
    }
    if (c.req.method !== 'DELETE' && !/^application\/json\b/i.test(c.req.header('content-type') ?? '')) {
      return c.json({ error: 'Cần Content-Type: application/json.' }, 415);
    }
    return next();
  });

  r.onError((e, c) => {
    if (e instanceof ConnectionsError) return c.json({ error: e.message }, e.status);
    ctx.log(`connections: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/catalog', (c) => c.json({ connectors: svc().catalog() }));
  r.get('/', (c) => c.json(svc().overview()));
  r.post('/probe', async (c) => {
    const b = probeInputSchema.safeParse(await json(c));
    if (!b.success) throw bad(b.error);
    return c.json(await svc().probe(b.data.url, b.data.key));
  });
  r.post('/', async (c) => {
    const b = connectionCreateSchema.safeParse(await json(c));
    if (!b.success) throw bad(b.error);
    return c.json(await svc().create(b.data));
  });

  r.get('/oauth/callback', async (c) => {
    const q = c.req.query();
    const res = await svc().finishOAuth(q.state ?? '', q.code ?? '', q.error ? `${q.error}${q.error_description ? `: ${q.error_description}` : ''}` : undefined);
    const msg = res.ok ? 'Đã kết nối xong. Cửa sổ này sẽ tự đóng.' : `Chưa kết nối được. ${res.message}`;
    const data = JSON.stringify({ type: 'aios-connection', id: res.id, ok: res.ok }).replace(/</g, '\\u003c');
    return c.html(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kết nối</title><style>:root{color-scheme:light dark}body{font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100vh;padding:16px;text-align:center}</style></head><body><main><p>${esc(msg)}</p><p><a href="/connections">Về Kết nối</a></p></main><script>(function(){try{window.opener&&window.opener.postMessage(${data},'*')}catch(e){}setTimeout(function(){try{window.close()}catch(e){}},900)})()</script></body></html>`);
  });

  r.patch('/:id', async (c) => {
    const b = connectionUpdateSchema.safeParse(await json(c));
    if (!b.success) throw bad(b.error);
    return c.json({ connection: await svc().update(c.req.param('id'), b.data) });
  });
  r.delete('/:id', async (c) => { await svc().remove(c.req.param('id')); return c.json({ ok: true }); });
  r.post('/:id/test', async (c) => c.json(await svc().test(c.req.param('id'))));
  r.post('/:id/test-email', async (c) => {
    const b = z.strictObject({ to: emailAddressSchema, requestId: z.uuid() }).safeParse(await json(c));
    if (!b.success) throw new ConnectionsError('Cần một địa chỉ nhận hợp lệ và mã gửi thử.');
    return c.json(await svc().sendEmail(c.req.param('id'), {
      ...b.data, subject: 'AIOS · Email kiểm tra', text: 'Đây là email kiểm tra kết nối do quản trị viên gửi từ AIOS.',
    }, 'owner'));
  });
  r.post('/:id/signin', async (c) => {
    const b = signinSchema.safeParse((await json(c)) ?? {});
    if (!b.success) throw bad(b.error);
    return c.json(await svc().beginSignIn(c.req.param('id'), b.data.redirectBase));
  });
  r.get('/:id/tools', (c) => c.json({ tools: svc().tools(c.req.param('id')) }));
  r.get('/:id/calls', (c) => c.json({ calls: svc().calls(c.req.param('id')) }));
  return r;
}
