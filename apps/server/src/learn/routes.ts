import { Hono } from 'hono';
import { z } from 'zod';
import { BrainError } from '../brain/errors.js';
import type { ServerContext } from '../context.js';
import { LESSON_STATES } from './lesson-rules.js';
import { LessonError, newLessonSchema } from './playbook.js';
import { scoreDraftSchema } from './score-draft.js';
import { getLearnService, learnConfigSchema } from './service.js';

const OWNER = { kind: 'owner' } as const;
const codes = { forbidden: 403, bad_request: 400, not_found: 404, conflict: 409 } as const;

/** Mount tại /api/learn (xem app.ts). Mọi đổi trạng thái ở đây là của chủ (owner). */
export function learnRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getLearnService(ctx);
  const body = <T extends z.ZodTypeAny>(schema: T, v: unknown, msg: string): z.infer<T> => {
    const p = schema.safeParse(v);
    if (!p.success) throw new LessonError('bad_request', p.error.issues[0]?.message ?? msg);
    return p.data;
  };
  const json = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);

  r.onError((e, c) => {
    if (e instanceof LessonError) return c.json({ error: e.message }, codes[e.code]);
    if (e instanceof BrainError) return c.json({ error: e.message }, e.status);
    ctx.log(`learn: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/status', async (c) => c.json(await svc().status()));
  r.put('/config', async (c) => c.json(await svc().setConfig(body(learnConfigSchema, await json(c), 'Cài đặt không hợp lệ.'))));
  r.post('/sync', async (c) => c.json({ result: await svc().sync(), status: await svc().status() }));

  r.get('/content-lab', async (c) => {
    const days = Number(c.req.query('days'));
    return c.json(await svc().contentLab({ days: Number.isFinite(days) && days > 0 ? Math.min(days, 365) : undefined, moc: c.req.query('moc') }));
  });

  r.get('/playbook', async (c) => c.json({ lessons: await svc().playbook.list(), counts: await svc().playbook.counts() }));
  r.post('/playbook', async (c) => c.json({ lesson: await svc().playbook.create(body(newLessonSchema, await json(c), 'Bài học không hợp lệ.'), OWNER) }, 201));
  r.post('/playbook/transition', async (c) => {
    const b = body(z.object({ path: z.string().min(1), to: z.enum(LESSON_STATES) }), await json(c), 'Thiếu bài học hoặc trạng thái.');
    return c.json(await svc().playbook.transition(b.path, b.to, OWNER));
  });
  r.post('/playbook/confirm', async (c) => {
    const b = body(z.object({ path: z.string().min(1) }), await json(c), 'Thiếu bài học.');
    return c.json({ lesson: await svc().playbook.confirmVerified(b.path, OWNER) });
  });
  r.post('/playbook/evaluate', async (c) => c.json(await svc().playbook.evaluate()));

  r.get('/pending', async (c) => c.json({ proposals: await svc().playbook.proposals() }));
  r.post('/pending/suggest', async (c) => c.json(await svc().suggest()));
  r.post('/pending/:id/accept', async (c) => c.json({ proposal: await svc().playbook.accept(Number(c.req.param('id')), OWNER) }));
  r.post('/pending/:id/dismiss', async (c) => c.json({ proposal: await svc().playbook.dismiss(Number(c.req.param('id')), OWNER) }));

  r.get('/weekly', async (c) => c.json({ weeks: await svc().weekly.list() }));
  r.post('/weekly/run', async (c) => c.json({ result: await svc().weekly.catchUp() }));
  r.get('/weekly/:year/:week', async (c) => {
    const w = await svc().weekly.get(Number(c.req.param('year')), Number(c.req.param('week')));
    if (!w) throw new LessonError('not_found', 'Chưa có tổng kết của tuần này.');
    return c.json({ week: w });
  });
  r.post('/weekly/:year/:week/approve', async (c) => {
    const b = body(z.object({ lines: z.array(z.number().int()) }), await json(c), 'Chọn ít nhất một việc.');
    return c.json(await svc().weekly.approve(Number(c.req.param('year')), Number(c.req.param('week')), b.lines, OWNER));
  });

  r.post('/score-draft', async (c) => c.json(await svc().scorer.score(body(scoreDraftSchema, await json(c), 'Bản nháp không hợp lệ.'))));

  return r;
}

