// /api/mcp (MCP cho GenBot, cần khoá Bearer), /api/mcp-link (trạng thái kết nối GenBot) và /api/content (Kho nội dung cho giao diện).
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { contentCreateSchema, contentListQuerySchema, contentUpdateSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { ContentError, createContent, deleteContent, getContent, listContent, updateContent } from './content.js';
import { enrichContent, enrichPendingContents, scheduleContentEnrich } from './enrich.js';
import { ensureRegistered, linkStatus, type LinkDeps } from './genbot-link.js';
import { contentLearnings } from './learnings.js';
import { refKinds, searchRefs } from '../refs/registry.js';
import { TOOLS } from './tools.js';
import { handleBody, INSTRUCTIONS, type ToolSet } from './protocol.js';
import { K_AUTO, mcpToken, setSetting } from './settings.js';
import { contentTaxonomy } from './taxonomy.js';

const LOOPBACK_HOST = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

function originOk(origin: string | undefined): boolean {
  if (!origin) return true;
  try {
    return LOOPBACK_HOST.test(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function tokenOk(ctx: ServerContext, header: string | undefined): boolean {
  const m = /^Bearer\s+(.+)$/i.exec(header ?? '');
  if (!m) return false;
  const a = Buffer.from(m[1]!.trim());
  const b = Buffer.from(mcpToken(ctx));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// GenBot resolves relative URLs against its loopback MCP server, unreachable from remote browsers.
// Only its authenticated dropdown session receives embedded images. Keep model context text-only.
const mentionTools: ToolSet = {
  name: 'aios', instructions: INSTRUCTIONS, hub: false,
  tools: TOOLS.filter(t => t.name === 'ref_search').map(t => ({
    ...t, run: async (ctx, args: { q?: string; kinds?: string[] }) => ({
      items: await searchRefs(ctx, args.q, args.kinds, 300, true), kinds: refKinds(),
    }),
  })),
};

/** Mount tại /api/mcp. */
export function mcpRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.post('/', async (c) => {
    if (!originOk(c.req.header('origin'))) return c.json({ error: 'Origin không được phép.' }, 403);
    if (!tokenOk(ctx, c.req.header('authorization'))) return c.json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized' } }, 401);
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
    }
    const request = body as { method?: string; params?: { clientInfo?: { name?: string } } } | null;
    const init = request?.method === 'initialize' && request.params?.clientInfo?.name === 'genbot-mentions';
    if (init) c.header('Mcp-Session-Id', 'mentions-' + crypto.randomUUID());
    const mentions = init || c.req.header('Mcp-Session-Id')?.startsWith('mentions-');
    const out = await handleBody(ctx, body, mentions ? mentionTools : undefined);
    if (out === undefined) return c.body(null, 202);
    return c.json(out);
  });
  r.on(['GET', 'DELETE'], '/', (c) => c.json({ error: 'Chỉ hỗ trợ POST (MCP Streamable HTTP, không giữ phiên).' }, 405));
  return r;
}

/** Mount tại /api/mcp-link. */
export function mcpLinkRoutes(ctx: ServerContext, deps: LinkDeps = {}): Hono {
  const r = new Hono();
  r.get('/', (c) => c.json({ status: linkStatus(ctx, deps) }));
  r.post('/', async (c) => c.json({ status: await ensureRegistered(ctx, deps) }));
  r.put('/', async (c) => {
    const b = z.object({ autoRegister: z.boolean() }).safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'Cần autoRegister (true/false).' }, 400);
    setSetting(ctx, K_AUTO, b.data.autoRegister ? '1' : '0');
    return c.json({ status: b.data.autoRegister ? await ensureRegistered(ctx, deps) : linkStatus(ctx, deps) });
  });
  return r;
}

/** Mount tại /api/content. Mọi thay đổi ở đây là của chủ. */
export function contentRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof ContentError) return c.json({ error: e.message }, e.status);
    if (e instanceof z.ZodError) return c.json({ error: e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    ctx.log(`content: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  const json = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);

  r.get('/', async (c) => c.json({ items: await listContent(ctx, contentListQuerySchema.parse(c.req.query())) }));
  r.get('/taxonomy', async (c) => c.json({ taxonomy: await contentTaxonomy(ctx) }));
  r.get('/learnings', async (c) => {
    const q = z.object({ days: z.coerce.number().int().min(7).max(365).optional(), moc: z.string().max(10).optional() }).parse(c.req.query());
    const { topContents: _t, note, ...learnings } = await contentLearnings(ctx, q);
    return c.json({ learnings, note });
  });
  r.post('/', async (c) => {
    const saved = await createContent(ctx, contentCreateSchema.parse(await json(c)), 'owner');
    await scheduleContentEnrich(ctx, saved.item.id);
    return c.json({ item: saved.item }, 201);
  });
  r.post('/analyze-missing', async (c) => {
    const res = await enrichPendingContents(ctx);
    return c.json(res);
  });
  r.post('/:id/analyze', async (c) => {
    const res = await enrichContent(ctx, c.req.param('id'), { force: true });
    if (res.error && !res.updated) return c.json({ error: res.error, item: res.item }, 502);
    return c.json({ item: res.item, updated: res.updated, filled: res.filled });
  });
  r.get('/:id', async (c) => c.json({ item: await getContent(ctx, c.req.param('id')) }));
  r.patch('/:id', async (c) => c.json({ item: (await updateContent(ctx, c.req.param('id'), contentUpdateSchema.parse(await json(c)), { replaceIntent: true })).item }));
  r.delete('/:id', async (c) => {
    await deleteContent(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });
  return r;
}
