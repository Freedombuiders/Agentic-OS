import { Hono } from 'hono';
import { mktCommentApproveSchema, mktCommentTestSchema, mktPatchCommentSettingsSchema, type MktCommentStatus } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { MarketingError } from '../util.js';
import { getCommentsService } from './service.js';

const GROUPS: Record<string, MktCommentStatus[]> = {
  drafts: ['draft', 'failed'],
  review: ['needs_review'],
  log: ['sent', 'skipped', 'discarded', 'failed', 'draft', 'needs_review', 'sending'],
};

/** Mount tại /api/marketing/comments (xem app.ts). */
export function commentsRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getCommentsService(ctx);
  const json = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);

  r.onError((e, c) => {
    if (e instanceof MarketingError) return c.json({ error: e.message }, e.status);
    ctx.log(`comments: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/settings', (c) => c.json({ settings: svc().listSettings() }));
  r.patch('/settings/:channelId', async (c) => {
    const b = mktPatchCommentSettingsSchema.safeParse(await json(c));
    if (!b.success) throw new MarketingError(b.error.issues[0]?.message ?? 'Cài đặt không hợp lệ.');
    return c.json({ settings: svc().patchSettings(decodeURIComponent(c.req.param('channelId')), b.data) });
  });
  r.post('/test', async (c) => {
    const b = mktCommentTestSchema.safeParse(await json(c));
    if (!b.success) throw new MarketingError('Dữ liệu thử không hợp lệ.');
    return c.json({ result: svc().test(b.data.channelId, b.data.text, b.data.authorName, b.data.rules) });
  });
  r.get('/items', (c) => {
    const g = GROUPS[c.req.query('group') ?? 'drafts'];
    if (!g) throw new MarketingError('Nhóm không hợp lệ.');
    return c.json({ items: svc().list(g) });
  });
  // Duyệt = chủ chủ động bấm gửi (có thể sửa nội dung).
  r.post('/items/:id/approve', async (c) => {
    const b = mktCommentApproveSchema.safeParse((await json(c)) ?? {});
    if (!b.success) throw new MarketingError(b.error.issues[0]?.message ?? 'Nội dung không hợp lệ.');
    return c.json({ item: await svc().deliver(decodeURIComponent(c.req.param('id')), b.data.text) });
  });
  r.post('/items/:id/discard', (c) => {
    svc().discard(decodeURIComponent(c.req.param('id')));
    return c.json({ ok: true });
  });
  r.post('/poll', (c) => {
    void svc().poll();
    return c.json({ ok: true }, 202);
  });
  return r;
}
