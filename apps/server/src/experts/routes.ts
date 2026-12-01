import { Hono } from 'hono';
import { expertAccountStatusRequestSchema, expertPersonInputSchema, expertPostsModeSchema, expertSettingsPatchSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { addPerson, PeopleError, removePerson, setAccountStatus, updatePerson } from './people.js';
import { ExpertsError, getExpertsService } from './service.js';

/** Mount tại /api/experts (xem app.ts). Mọi route ghi là của chủ; bot không có thao tác nào ở đây. */
export function expertsRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getExpertsService(ctx);
  const json = async (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);

  r.onError((e, c) => {
    if (e instanceof ExpertsError || e instanceof PeopleError) return c.json({ error: e.message }, e.status);
    ctx.log(`experts: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/overview', (c) => c.json(svc().overview()));

  r.get('/settings', (c) => c.json({ settings: svc().getSettings() }));
  r.put('/settings', async (c) => {
    const body = expertSettingsPatchSchema.safeParse(await json(c));
    if (!body.success) throw new ExpertsError(body.error.issues[0]?.message ?? 'Cài đặt không hợp lệ.');
    svc().saveSettings(body.data);
    return c.json(svc().overview());
  });

  r.get('/people', (c) => c.json({ people: svc().people() }));
  r.post('/people', async (c) => {
    const body = expertPersonInputSchema.safeParse(await json(c));
    if (!body.success) throw new PeopleError(body.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
    addPerson(ctx, body.data);
    return c.json({ people: svc().people() }, 201);
  });
  r.put('/people/:id', async (c) => {
    const body = expertPersonInputSchema.safeParse(await json(c));
    if (!body.success) throw new PeopleError(body.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
    updatePerson(ctx, c.req.param('id'), body.data);
    return c.json({ people: svc().people() });
  });
  r.delete('/people/:id', (c) => {
    removePerson(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });
  r.post('/accounts/:id/status', async (c) => {
    const body = expertAccountStatusRequestSchema.safeParse(await json(c));
    if (!body.success) throw new PeopleError('Trạng thái là active hoặc paused.');
    setAccountStatus(ctx, c.req.param('id'), body.data.status);
    return c.json({ people: svc().people() });
  });

  r.get('/posts', (c) => {
    const mode = expertPostsModeSchema.safeParse(c.req.query('mode'));
    return c.json({ posts: svc().posts(mode.success ? mode.data : 'outliers') });
  });
  r.post('/posts/:id/dream', async (c) => c.json(await svc().sendToDream(c.req.param('id'))));

  r.get('/reports', (c) => c.json({ reports: svc().reports() }));
  r.get('/reports/:day', (c) => {
    const rep = svc().report(c.req.param('day'));
    if (!rep) return c.json({ error: 'Chưa có báo cáo ngày này.' }, 404);
    return c.json({ report: rep });
  });
  r.post('/reports/:day/rerun', (c) => {
    svc().rerunReport(c.req.param('day'));
    return c.json({ started: true }, 202);
  });

  r.get('/runs', (c) => c.json({ runs: svc().runs() }));
  r.post('/scan/run', (c) => {
    const res = svc().startJob('manual');
    return c.json(res, res.started ? 202 : 409);
  });

  return r;
}
