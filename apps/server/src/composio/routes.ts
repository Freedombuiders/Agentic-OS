import { Hono } from 'hono';
import { composioConnectSchema, composioSaveKeySchema, composioTrySchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { ComposioServiceError, getComposioService } from './service.js';

/** Mount tại /api/composio (xem app.ts). */
export function composioRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getComposioService(ctx);
  const json = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);

  r.onError((e, c) => {
    if (e instanceof ComposioServiceError) return c.json({ error: e.message }, e.status);
    ctx.log(`composio: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/connection', (c) => c.json({ connection: svc().getConnection() }));
  r.put('/connection', async (c) => {
    const b = composioSaveKeySchema.safeParse(await json(c));
    if (!b.success) throw new ComposioServiceError(b.error.issues[0]?.message ?? 'Dán API key Composio.');
    return c.json({ connection: await svc().saveKey(b.data.apiKey) });
  });
  r.delete('/connection', (c) => c.json({ connection: svc().deleteKey() }));
  r.get('/accounts', async (c) => c.json({ accounts: await svc().accounts() }));
  r.post('/try', async (c) => {
    const b = composioTrySchema.safeParse(await json(c));
    if (!b.success) throw new ComposioServiceError('Thiếu slug hoặc tài khoản kết nối.');
    return c.json(await svc().tryTool(b.data.slug, b.data.connectedAccountId, b.data.arguments));
  });
  r.post('/connect', async (c) => {
    const b = composioConnectSchema.safeParse(await json(c));
    if (!b.success) throw new ComposioServiceError('Thiếu nền tảng cần nối.');
    return c.json(await svc().startConnect(b.data.toolkit, new URL(c.req.url).origin));
  });
  r.get('/connect/:id', async (c) => c.json(await svc().connectStatus(c.req.param('id'))));
  r.delete('/accounts/:id', async (c) => { await svc().disconnect(c.req.param('id')); return c.json({ ok: true }); });
  r.get('/callback', (c) => {
    const ok = c.req.query('status') === 'success';
    const id = c.req.query('connected_account_id') ?? '';
    const msg = ok ? 'Đã nối xong, có thể đóng cửa sổ này.' : `Chưa nối được${c.req.query('error') ? `: ${c.req.query('error')!.slice(0, 200)}` : '.'} Thử lại trong app.`;
    const data = JSON.stringify({ type: 'composio-connected', status: ok ? 'success' : 'failed', id: id.slice(0, 100) }).replace(/</g, '\\u003c');
    return c.html(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Composio</title><style>:root{color-scheme:light dark}body{font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100vh;padding:16px;text-align:center}</style></head><body><main><p>${esc(msg)}</p><p><a href="/settings">Về Cài đặt</a></p></main><script>(function(){try{window.opener&&window.opener.postMessage(${data},location.origin)}catch(e){}try{window.close()}catch(e){}})()</script></body></html>`);
  });
  return r;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
