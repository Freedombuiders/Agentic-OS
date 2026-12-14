import { Hono } from 'hono';
import {
  createIdeaRequestSchema, createScriptRequestSchema, dreamPersonaSchema, generateHooksRequestSchema, patchIdeaRequestSchema,
  patchScriptRequestSchema, ruleInputSchema, saveHookRequestSchema, writeScriptRequestSchema,
} from '@aios/shared';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import * as lib from './library.js';
import * as sc from './library-scripts.js';
import { DreamError } from './service.js';

export interface LibraryRouteOpts {
  /** Đưa một video vào hàng đợi phân tích; trả false nếu không đưa được. */
  enqueue?: (videoId: string) => Promise<boolean>;
  deps?: Partial<lib.LibraryDeps>;
}

/** Mount tại /api/dream (cùng routes.ts). */
export function libraryRoutes(ctx: ServerContext, opts: LibraryRouteOpts = {}): Hono {
  const r = new Hono();
  const deps = lib.defaultLibraryDeps(opts.deps);
  const body = async <T>(c: { req: { json: () => Promise<unknown> } }, schema: z.ZodType<T>, msg: string): Promise<T> => {
    const p = schema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) throw new DreamError(msg);
    return p.data;
  };
  const num = (v: string): number => {
    const n = Number(v);
    if (!Number.isInteger(n)) throw new DreamError('Mã không hợp lệ.', 404);
    return n;
  };

  r.onError((e, c) => {
    if (e instanceof DreamError) return c.json({ error: e.message }, e.status);
    ctx.log(`dream: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  // ---- kho hook ----
  r.get('/hooks', async (c) => c.json({ hooks: await lib.listHooks(ctx, c.req.query('q') ?? '') }));
  r.post('/hooks', async (c) => c.json({ hook: await lib.saveHook(ctx, await body(c, saveHookRequestSchema, 'Nhập loại và công thức hook.')) }, 201));
  r.post('/hooks/from-video', async (c) => {
    const b = await body(c, z.object({ videoId: z.string().min(1) }), 'Thiếu video.');
    return c.json({ hook: await lib.saveHookFromVideo(ctx, b.videoId) });
  });
  r.delete('/hooks/:id', async (c) => {
    await lib.deleteHook(ctx, num(c.req.param('id')));
    return c.json({ ok: true });
  });

  // ---- ý tưởng ----
  r.get('/ideas', async (c) => {
    const st = z.enum(['inbox', 'shortlist', 'discarded']).catch('inbox').parse(c.req.query('status'));
    const sort = z.enum(['ratio', 'views', 'newest']).catch('ratio').parse(c.req.query('sort'));
    return c.json(await lib.listIdeas(ctx, st, sort));
  });
  r.post('/ideas', async (c) => {
    const b = await body(c, createIdeaRequestSchema, 'Thông tin ý tưởng không hợp lệ.');
    if (b.videoId) {
      if (!await ctx.db.prepare('SELECT 1 FROM dream_videos WHERE id=?').get(b.videoId)) throw new DreamError('Không tìm thấy video này.', 404);
      const idea = await lib.createIdeaFromAnalysis(ctx, b.videoId, 'manual') ?? await lib.createIdeaFromVideoTitle(ctx, b.videoId, b.summary ?? '');
      return c.json({ idea }, 201);
    }
    return c.json({ idea: await lib.createManualIdea(ctx, b.title ?? '', b.summary ?? '') }, 201);
  });
  r.post('/ideas/discard-inbox', async (c) => c.json({ discarded: await lib.discardInbox(ctx) }));
  r.patch('/ideas/:id', async (c) => c.json({ idea: await lib.patchIdea(ctx, num(c.req.param('id')), await body(c, patchIdeaRequestSchema, 'Thông tin cập nhật không hợp lệ.')) }));
  r.delete('/ideas/:id', async (c) => {
    await lib.deleteIdea(ctx, num(c.req.param('id')));
    return c.json({ ok: true });
  });
  r.post('/ideas/:id/angles', async (c) => c.json({ idea: await lib.regenerateAngles(ctx, num(c.req.param('id')), deps) }));

  // ---- quy tắc ----
  r.get('/rules', async (c) => c.json({ rules: await lib.listRules(ctx, deps.now) }));
  r.post('/rules', async (c) => c.json({ rule: await lib.createRule(ctx, await body(c, ruleInputSchema, 'Quy tắc chưa hợp lệ. Kiểm tra tên và các ngưỡng.')) }, 201));
  r.post('/rules/run', async (c) => {
    if (!opts.enqueue) throw new DreamError('Chưa nối hàng đợi phân tích.');
    return c.json({ queued: await lib.runRules(ctx, opts.enqueue, deps.now) });
  });
  r.put('/rules/:id', async (c) => c.json({ rule: await lib.updateRule(ctx, num(c.req.param('id')), await body(c, ruleInputSchema, 'Quy tắc chưa hợp lệ. Kiểm tra tên và các ngưỡng.')) }));
  r.delete('/rules/:id', async (c) => {
    await lib.deleteRule(ctx, num(c.req.param('id')));
    return c.json({ ok: true });
  });

  // ---- kịch bản ----
  r.get('/scripts', async (c) => c.json({ scripts: await sc.listScripts(ctx) }));
  r.post('/scripts', async (c) => c.json({ script: await sc.createScript(ctx, await body(c, createScriptRequestSchema, 'Thông tin kịch bản không hợp lệ.')) }, 201));
  r.get('/scripts/:id', async (c) => {
    const s = await sc.getScript(ctx, num(c.req.param('id')));
    if (!s) throw new DreamError('Không tìm thấy kịch bản.', 404);
    return c.json({ script: s });
  });
  r.patch('/scripts/:id', async (c) => c.json({ script: await sc.patchScript(ctx, num(c.req.param('id')), await body(c, patchScriptRequestSchema, 'Thông tin cập nhật không hợp lệ.')) }));
  r.delete('/scripts/:id', async (c) => {
    await sc.deleteScript(ctx, num(c.req.param('id')));
    return c.json({ ok: true });
  });
  r.post('/scripts/:id/research', async (c) => c.json({ script: await sc.draftResearch(ctx, num(c.req.param('id')), deps) }));
  r.post('/scripts/:id/hooks', async (c) =>
    c.json({ script: await sc.generateHooks(ctx, num(c.req.param('id')), await body(c, generateHooksRequestSchema, 'Số hook không hợp lệ (1 đến 12).'), deps) }));
  r.post('/scripts/:id/write', async (c) =>
    c.json({ script: await sc.writeScript(ctx, num(c.req.param('id')), await body(c, writeScriptRequestSchema, 'Yêu cầu sửa quá dài.'), deps) }));

  // ---- giọng của tôi ----
  r.get('/persona', (c) => c.json({ persona: lib.getPersona(ctx) }));
  r.put('/persona', async (c) => c.json({ persona: lib.savePersona(ctx, await body(c, dreamPersonaSchema, 'Giọng của tôi chưa hợp lệ (độ dài 10 đến 1800 giây).')) }));

  return r;
}
