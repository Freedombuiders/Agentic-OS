import { Hono } from 'hono';
import { ZgMemberFilterSchema, ZgScanCreateSchema, ZgToCrmSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { OutreachError } from './errors.js';
import { linkPreview, joinLink, leaveGroup, listFriends, listGroups, listSentRequests, syncFriends, syncGroups, undoRequest } from './directory.js';
import { cancelScan, createScan, getScan, listScans } from './scan.js';
import { addToCrm, exportCsv, listMembers } from './members.js';

/** Mount tại /api/zalo-outreach (xem app.ts). */
export function outreachDirectoryRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const mgr = () => getZaloManager(ctx);
  const bad = (m = 'Dữ liệu không hợp lệ.') => new OutreachError(400, m);
  const body = async (c: { req: { json(): Promise<unknown> } }) => (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown, m: string) => { if (typeof v !== 'string' || !v.trim()) throw bad(m); return v.trim(); };

  r.onError((e, c) => {
    if (e instanceof OutreachError) return c.json({ error: e.message }, e.status);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/groups', async (c) => c.json({ groups: await listGroups(ctx, str(c.req.query('accountId'), 'Thiếu nick Zalo.')) }));
  r.post('/groups/sync', async (c) => c.json({ ok: true, count: await syncGroups(ctx, mgr(), str((await body(c)).accountId, 'Thiếu nick Zalo.')) }));
  r.get('/groups/link-preview', async (c) => c.json(await linkPreview(ctx, mgr(), str(c.req.query('accountId'), 'Thiếu nick Zalo.'), str(c.req.query('link'), 'Dán link nhóm Zalo.'))));
  r.post('/groups/join', async (c) => {
    const b = await body(c);
    await joinLink(ctx, mgr(), str(b.accountId, 'Thiếu nick Zalo.'), str(b.link, 'Dán link nhóm Zalo.'));
    return c.json({ ok: true });
  });
  r.post('/groups/leave', async (c) => {
    const b = await body(c);
    await leaveGroup(ctx, mgr(), str(b.accountId, 'Thiếu nick Zalo.'), str(b.groupId, 'Thiếu nhóm.'));
    return c.json({ ok: true });
  });

  r.get('/friends', async (c) => c.json({ friends: await listFriends(ctx, str(c.req.query('accountId'), 'Thiếu nick Zalo.'), c.req.query('q')) }));
  r.post('/friends/sync', async (c) => c.json({ ok: true, count: await syncFriends(ctx, mgr(), str((await body(c)).accountId, 'Thiếu nick Zalo.')) }));
  r.get('/friends/sent-requests', async (c) => c.json({ requests: await listSentRequests(ctx, mgr(), str(c.req.query('accountId'), 'Thiếu nick Zalo.')) }));
  r.post('/friends/undo-request', async (c) => {
    const b = await body(c);
    await undoRequest(ctx, mgr(), str(b.accountId, 'Thiếu nick Zalo.'), str(b.uid, 'Thiếu người dùng.'));
    return c.json({ ok: true });
  });

  r.post('/scans', async (c) => {
    const p = ZgScanCreateSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) throw bad(p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
    return c.json({ scan: await createScan(ctx, mgr(), p.data) }, 201);
  });
  r.get('/scans', async (c) => c.json({ scans: await listScans(ctx, str(c.req.query('accountId'), 'Thiếu nick Zalo.')) }));
  r.get('/scans/:id', async (c) => {
    const s = await getScan(ctx, Number(c.req.param('id')));
    if (!s) throw new OutreachError(404, 'Không tìm thấy lượt quét.');
    return c.json(s);
  });
  r.post('/scans/:id/cancel', async (c) => c.json({ ok: true, scan: await cancelScan(ctx, Number(c.req.param('id'))) }));

  const filter = (c: { req: { query(): Record<string, string> } }) => {
    const p = ZgMemberFilterSchema.safeParse(c.req.query());
    if (!p.success) throw bad(p.error.issues[0]?.message ?? 'Bộ lọc không hợp lệ.');
    return p.data;
  };
  r.get('/members', async (c) => c.json(await listMembers(ctx, filter(c))));
  r.get('/members/export.csv', async (c) => c.body(await exportCsv(ctx, filter(c)), 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="thanh-vien-zalo.csv"',
  }));
  r.post('/members/to-crm', async (c) => {
    const p = ZgToCrmSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!p.success) throw bad(p.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
    return c.json(await addToCrm(ctx, p.data));
  });

  return r;
}
