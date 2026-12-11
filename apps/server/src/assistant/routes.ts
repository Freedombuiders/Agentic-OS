// [BW] AI Chat bên phải. Mount tại /api/assistant. Mở cho mọi người đã đăng nhập (kể cả bằng mã); đổi bot mặc định chỉ quản trị.
import { Hono, type Context } from 'hono';
import { assistantSendSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { principalRef, type AuthVars } from '../auth/types.js';
import {
  AssistantError, deleteAssistantThread, listAssistantBots, listAssistantThreads, readAssistantThread, sendAssistantMessage, setDefaultAssistantBot,
  type AssistantDeps, type AssistantUser,
} from './service.js';

const ID = /^ac_[a-f0-9]{12}$/;

export function assistantRoutes(ctx: ServerContext, deps: AssistantDeps = {}): Hono<{ Variables: AuthVars }> {
  const r = new Hono<{ Variables: AuthVars }>();

  const userOf = (c: Context<{ Variables: AuthVars }>): AssistantUser => {
    const p = c.get('principal');
    return { ref: principalRef(p), name: p?.name ?? null, role: p?.role ?? 'admin', owner: !p || p.kind === 'owner' };
  };
  const threadId = (c: Context) => {
    const id = c.req.param('id') ?? '';
    if (!ID.test(id)) throw new AssistantError('Sai mã cuộc chat.', 400);
    return id;
  };

  r.onError((e, c) => {
    if (e instanceof AssistantError) return c.json({ error: e.message }, e.status);
    ctx.log(`assistant: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/bots', async (c) => c.json(await listAssistantBots(ctx, deps)));

  r.put('/default-bot', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { botId?: unknown } | null;
    if (typeof body?.botId !== 'string' || !/^[\w-]{1,128}$/.test(body.botId)) throw new AssistantError('Cần botId.');
    setDefaultAssistantBot(ctx, body.botId);
    return c.json(await listAssistantBots(ctx, deps));
  });

  r.get('/threads', (c) => c.json({ threads: listAssistantThreads(ctx, userOf(c)) }));

  r.get('/threads/:id', async (c) => c.json(await readAssistantThread(ctx, userOf(c), threadId(c), deps)));

  r.delete('/threads/:id', (c) => {
    deleteAssistantThread(ctx, userOf(c), threadId(c));
    return c.json({ ok: true });
  });

  r.post('/send', async (c) => {
    const parsed = assistantSendSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw new AssistantError('Tin nhắn không hợp lệ.');
    return c.json({ thread: await sendAssistantMessage(ctx, userOf(c), parsed.data, deps) });
  });

  return r;
}
