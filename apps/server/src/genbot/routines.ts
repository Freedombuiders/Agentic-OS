// Lịch chạy (routines) của GenBot hiện ở AIOS › /routines: đọc, tạo, sửa, bật/tắt, chạy ngay, xoá, huỷ lượt đang chạy.
// AIOS chỉ chuyển tiếp tới API local của GenBot (cùng máy); GenBot tự kiểm tra dữ liệu và giữ lịch.
import { Hono } from 'hono';
import { GenbotLinkError, call, fetchBots, resolveUi, type GenbotDeps } from './bots.js';

const ID = /^[\w-]{1,128}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const clip = (v: unknown, n: number) => (typeof v === 'string' && v.length > n ? `${v.slice(0, n)}…` : v);
/** Trường được phép gửi sang GenBot khi tạo/sửa (không cho đổi target, nhóm, đính kèm từ AIOS). */
const FIELDS = ['name', 'prompt', 'botId', 'schedule', 'enabled', 'durationMinutes', 'timeoutMinutes', 'overlap', 'runOnStartup', 'sameConversation', 'continuity'] as const;

function pickBody(raw: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!isObj(raw)) return out;
  for (const k of FIELDS) if (k in raw) out[k] = raw[k];
  return out;
}

const errorOf = (data: unknown, status: number) =>
  isObj(data) && typeof data.error === 'string' ? data.error : `GenBot trả lỗi ${status}.`;

export function genbotRoutinesRoutes(deps: GenbotDeps = {}): Hono {
  const r = new Hono();
  type C = { json: (b: unknown, s?: number) => Response };
  const fail = (c: C, e: unknown) =>
    e instanceof GenbotLinkError ? c.json({ error: e.message, code: e.code }, e.status) : c.json({ error: 'Lỗi không rõ khi gọi GenBot.', code: 'GENBOT_ERROR' }, 500);
  const pass = async (c: C, path: string, init?: RequestInit) => {
    try {
      const ui = await resolveUi(deps);
      const { status, data } = await call(deps, `${ui}${path}`, init);
      if (status < 200 || status >= 300) return c.json({ error: errorOf(data, status) }, (status >= 400 && status < 600 ? status : 502) as 400);
      return c.json(data ?? { ok: true });
    } catch (e) {
      return fail(c, e);
    }
  };

  // Danh sách lịch + lượt chạy 30 ngày gần đây + tên bot. Bỏ bớt chữ dài để trang nhẹ.
  r.get('/routines', async (c) => {
    try {
      const ui = await resolveUi(deps);
      const days = Math.min(90, Math.max(1, Number(c.req.query('days')) || 30));
      const [list, bots] = await Promise.all([call(deps, `${ui}/api/routines?from=${Date.now() - days * 864e5}`), fetchBots(deps, ui).catch(() => [])]);
      if (list.status < 200 || list.status >= 300 || !isObj(list.data)) return c.json({ error: errorOf(list.data, list.status) }, 502);
      const routines = Array.isArray(list.data.routines) ? list.data.routines.filter(isObj) : [];
      const runs = (Array.isArray(list.data.runs) ? list.data.runs.filter(isObj) : [])
        .map((x): Record<string, unknown> => ({ ...x, prompt: clip(x.prompt, 400), output: clip(x.output, 50_000), attachments: undefined }))
        .sort((a, b) => Number(b.scheduledFor ?? b.createdAt ?? 0) - Number(a.scheduledFor ?? a.createdAt ?? 0));
      return c.json({
        routines: routines.map((x) => ({ ...x, attachments: undefined })),
        runs,
        runLimits: list.data.runLimits ?? null,
        bots: bots.map((b) => ({ id: b.id, name: b.name, color: b.color, avatarUrl: b.avatarUrl })),
        genbotUrl: ui,
      });
    } catch (e) {
      return fail(c, e);
    }
  });
  r.post('/routines', async (c) => pass(c, '/api/routines', { method: 'POST', body: JSON.stringify(pickBody(await c.req.json().catch(() => null))) }));
  r.patch('/routines/:id', async (c) => {
    const id = c.req.param('id');
    if (!ID.test(id)) return c.json({ error: 'Mã lịch không hợp lệ.' }, 400);
    return pass(c, `/api/routines/${id}`, { method: 'PATCH', body: JSON.stringify(pickBody(await c.req.json().catch(() => null))) });
  });
  r.delete('/routines/:id', async (c) => {
    const id = c.req.param('id');
    if (!ID.test(id)) return c.json({ error: 'Mã lịch không hợp lệ.' }, 400);
    return pass(c, `/api/routines/${id}`, { method: 'DELETE' });
  });
  r.post('/routines/:id/run', async (c) => {
    const id = c.req.param('id');
    if (!ID.test(id)) return c.json({ error: 'Mã lịch không hợp lệ.' }, 400);
    return pass(c, `/api/routines/${id}/run`, { method: 'POST' });
  });
  r.post('/routine-runs/:id/cancel', async (c) => {
    const id = c.req.param('id');
    if (!ID.test(id)) return c.json({ error: 'Mã lượt chạy không hợp lệ.' }, 400);
    return pass(c, `/api/routine-runs/${id}/cancel`, { method: 'POST' });
  });
  return r;
}
