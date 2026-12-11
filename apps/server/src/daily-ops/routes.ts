// API màn Daily Ops (mount tại /api/daily-ops). Chỉ quản trị gọi được (auth/policy.ts): dữ liệu nhân sự và token bot.
import { Hono, type Context } from 'hono';
import {
  dopsCalSettingsSchema,
  dopsDateQuerySchema,
  dopsEventCreateSchema,
  dopsGoogleAuthSchema,
  dopsGoogleClientSchema,
  dopsPrepCreateSchema,
  dopsPrepPatchSchema,
  dopsRangeQuerySchema,
  dopsResendSchema,
  dopsResolveSchema,
  dopsSendNowSchema,
  dopsSettingsSchema,
  dopsStaffCreateSchema,
  dopsStaffPatchSchema,
  dopsTokenSchema,
  dopsWeekQuerySchema,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { overview, week } from './report.js';
import { dailyOps } from './service.js';
import { publicStaff } from './store.js';
import { addDays, localToIso, workDate } from './time.js';

const actorOf = (c: Context): string => {
  const p = (c.get as (k: string) => unknown)('principal') as { name?: string | null; email?: string | null } | undefined;
  return p?.name || p?.email || 'Quản trị';
};

export function dailyOpsRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => dailyOps(ctx);
  const today = () => workDate(new Date(), svc().store.settings().tz);
  const bad = (c: Context, msg: string) => c.json({ error: msg }, 400);

  r.get('/overview', (c) => {
    const q = dopsDateQuerySchema.safeParse(c.req.query());
    if (!q.success) return bad(c, 'Ngày không hợp lệ.');
    return c.json(overview(svc().store, q.data.date ?? today()));
  });

  r.get('/week', (c) => {
    const q = dopsWeekQuerySchema.safeParse(c.req.query());
    if (!q.success) return bad(c, 'Ngày không hợp lệ.');
    return c.json(week(svc().store, q.data.start, today()));
  });

  r.get('/blockers', (c) => {
    const st = c.req.query('status');
    return c.json(svc().store.listBlockers({ status: st === 'open' || st === 'resolved' ? st : undefined }));
  });

  r.post('/blockers/:id/resolve', async (c) => {
    const p = dopsResolveSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return bad(c, 'Ghi chú quá dài.');
    const b = await svc().resolveFromWeb(Number(c.req.param('id')), p.data.note, actorOf(c));
    return b ? c.json(b) : c.json({ error: 'Không thấy điểm nghẽn.' }, 404);
  });

  r.get('/staff', (c) => c.json(svc().store.listStaff().map(publicStaff)));

  r.post('/staff', async (c) => {
    const p = dopsStaffCreateSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
    try {
      return c.json(publicStaff(svc().store.createStaff(p.data, actorOf(c))));
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });

  r.patch('/staff/:id', async (c) => {
    const p = dopsStaffPatchSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
    try {
      return c.json(publicStaff(svc().store.patchStaff(c.req.param('id'), p.data, actorOf(c))));
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });

  r.post('/staff/:id/link-code', (c) => {
    if (!svc().store.getStaff(c.req.param('id'))) return c.json({ error: 'Không thấy người này.' }, 404);
    return c.json(publicStaff(svc().store.newLinkCode(c.req.param('id'), actorOf(c))));
  });

  r.post('/staff/:id/unlink', (c) => {
    if (!svc().store.getStaff(c.req.param('id'))) return c.json({ error: 'Không thấy người này.' }, 404);
    return c.json(publicStaff(svc().store.unlink(c.req.param('id'), actorOf(c))));
  });

  r.get('/day/:staffId/:date', (c) => {
    const d = svc().store.getDay(c.req.param('staffId'), c.req.param('date'));
    return c.json(d);
  });

  r.get('/settings', (c) => c.json(svc().store.settings()));
  r.put('/settings', async (c) => {
    const p = dopsSettingsSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Cài đặt không hợp lệ.');
    const s = svc().store.saveSettings(p.data, actorOf(c));
    svc().restartPolling();
    return c.json(s);
  });

  r.get('/telegram', (c) => c.json(svc().status()));
  r.put('/telegram', async (c) => {
    const p = dopsTokenSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Token không hợp lệ.');
    try {
      return c.json(await svc().setToken(p.data.token, actorOf(c)));
    } catch (e) {
      return bad(c, `Telegram không nhận token này: ${(e as Error).message}`);
    }
  });
  r.delete('/telegram', (c) => c.json(svc().clearToken(actorOf(c))));
  r.post('/telegram/test', async (c) => c.json(await svc().testToken()));

  r.post('/send-now', async (c) => {
    const p = dopsSendNowSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, 'Chọn loại báo cáo.');
    try {
      const n = await svc().sendReport(p.data.kind, today());
      return c.json({ sent: n });
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });

  // ---------------- lịch chung ----------------
  const cal = () => svc().calendar;

  r.get('/calendar/events', (c) => {
    const q = dopsRangeQuerySchema.safeParse(c.req.query());
    if (!q.success) return bad(c, 'Ngày không hợp lệ.');
    const tz = svc().store.settings().tz;
    const from = q.data.from ?? today();
    const to = q.data.to ?? addDays(from, 30);
    return c.json(cal().withDelivery(cal().cal.between(localToIso(from, 0, tz), localToIso(addDays(to, 1), 0, tz), { includeCancelled: c.req.query('cancelled') === '1' })));
  });

  r.get('/calendar/events/:id/log', (c) => {
    const id = Number(c.req.param('id'));
    if (!cal().cal.getEvent(id)) return c.json({ error: 'Không thấy lịch.' }, 404);
    return c.json(cal().cal.sendLog(id));
  });

  r.post('/calendar/events/:id/resend', async (c) => {
    const p = dopsResendSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
    try {
      return c.json(await cal().resend(Number(c.req.param('id')), p.data, actorOf(c)));
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });

  r.post('/calendar/events', async (c) => {
    const p = dopsEventCreateSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Lịch không hợp lệ.');
    return c.json(await cal().createFromForm(p.data, actorOf(c)));
  });

  r.delete('/calendar/events/:id', async (c) => {
    const e = await cal().cancel(Number(c.req.param('id')), null, actorOf(c));
    return e ? c.json(e) : c.json({ error: 'Không thấy lịch.' }, 404);
  });

  r.post('/calendar/events/:id/prep', async (c) => {
    const p = dopsPrepCreateSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, 'Nhập việc chuẩn bị.');
    if (!cal().cal.getEvent(Number(c.req.param('id')))) return c.json({ error: 'Không thấy lịch.' }, 404);
    return c.json(cal().addPrep(Number(c.req.param('id')), p.data.label, p.data.ownerId));
  });

  r.patch('/calendar/prep/:id', async (c) => {
    const p = dopsPrepPatchSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, 'Dữ liệu không hợp lệ.');
    const x = cal().setPrepDone(Number(c.req.param('id')), p.data.done);
    return x ? c.json(x) : c.json({ error: 'Không thấy việc.' }, 404);
  });

  r.delete('/calendar/prep/:id', (c) => {
    const x = cal().cal.getPrep(Number(c.req.param('id')));
    if (!x) return c.json({ error: 'Không thấy việc.' }, 404);
    cal().cal.deletePrep(x.id);
    cal().touch(x.eventId);
    return c.json({ ok: true });
  });

  r.get('/calendar/settings', (c) => c.json(cal().cal.settings()));
  r.put('/calendar/settings', async (c) => {
    const p = dopsCalSettingsSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Cài đặt không hợp lệ.');
    svc().store.audit(actorOf(c), 'calendar.settings', '');
    return c.json(cal().cal.saveSettings(p.data));
  });

  r.get('/google', (c) => c.json(cal().status()));
  r.put('/google/client', async (c) => {
    const p = dopsGoogleClientSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success) return bad(c, p.error.issues[0]?.message ?? 'Client không hợp lệ.');
    try {
      svc().store.audit(actorOf(c), 'google.client', p.data.clientId);
      return c.json(cal().saveClient(p.data.clientId, p.data.clientSecret));
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });
  r.post('/google/auth', async (c) => {
    const p = dopsGoogleAuthSchema.safeParse(await c.req.json().catch(() => null));
    if (!p.success || !/^https?:$/.test(new URL(p.data.origin).protocol)) return bad(c, 'Địa chỉ trang không hợp lệ.');
    try {
      return c.json(cal().beginAuth(new URL(p.data.origin).origin));
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });
  // Google chuyển trình duyệt về đây sau khi đăng nhập: đổi mã lấy token rồi quay lại màn Cài đặt.
  r.get('/google/callback', async (c) => {
    const back = (q: string) => c.redirect(`/daily-ops?tab=settings&google=${q}`);
    const err = c.req.query('error');
    if (err) return back(encodeURIComponent(err));
    try {
      await cal().finishAuth(c.req.query('state') ?? '', c.req.query('code') ?? '');
      svc().store.audit(actorOf(c), 'google.connect', cal().status().email ?? '');
      return back('ok');
    } catch (e) {
      ctx.log(`daily-ops: nối Google lỗi: ${(e as Error).message}`);
      return back(encodeURIComponent((e as Error).message.slice(0, 200)));
    }
  });
  r.delete('/google', (c) => {
    svc().store.audit(actorOf(c), 'google.disconnect', '');
    return c.json(cal().disconnect());
  });
  r.post('/google/sync', async (c) => {
    try {
      return c.json(await cal().sync());
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });
  r.post('/google/share', async (c) => {
    try {
      return c.json(await cal().shareWithTeam());
    } catch (e) {
      return bad(c, (e as Error).message);
    }
  });

  return r;
}
