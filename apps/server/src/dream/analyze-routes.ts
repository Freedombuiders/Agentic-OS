import { Hono } from 'hono';
import { DREAM_ANALYSIS_STATUSES, type DreamAnalysisStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { DreamError } from './service.js';
import { getAnalysisQueue } from './analyze.js';

/** Mount tại /api/dream (cùng chỗ với dreamRoutes). */
export function analyzeRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const q = () => getAnalysisQueue(ctx);
  const id = (c: { req: { param: (k: string) => string } }, k = 'id') => decodeURIComponent(c.req.param(k));

  r.onError((e, c) => {
    if (e instanceof DreamError) return c.json({ error: e.message }, e.status);
    ctx.log(`dream analyze: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.post('/videos/:id/analyze', async (c) => {
    const force = c.req.query('force') === '1' || c.req.query('force') === 'true';
    return c.json({ analysis: await q().enqueue(id(c), 'manual', force) });
  });
  r.get('/videos/:id/export-llm', async (c) => c.json({ markdown: await q().exportForLlm(id(c)) }));
  r.get('/analyses', async (c) => {
    const want = (c.req.query('status') ?? '').split(',').map((s) => s.trim());
    const statuses = want.filter((s): s is DreamAnalysisStatus => (DREAM_ANALYSIS_STATUSES as readonly string[]).includes(s));
    return c.json({ analyses: await q().list(statuses.length ? statuses : [...DREAM_ANALYSIS_STATUSES]) });
  });
  r.get('/analyses/:videoId', async (c) => c.json({ analysis: await q().get(id(c, 'videoId')) }));
  r.delete('/analyses/:videoId', async (c) => {
    await q().remove(id(c, 'videoId'));
    return c.json({ ok: true });
  });
  return r;
}
