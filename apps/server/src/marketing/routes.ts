import { Hono } from 'hono';
import {
  mktAdOpCreateSchema, mktAdOpDecisionSchema, mktAdsOverviewQuerySchema, mktPatchAdAccountSchema, mktPatchAdAgentSchema, mktPatchChannelSchema, mktPostsQuerySchema, mktRecommendationActionSchema,
  mktSaveConnectionSchema, mktSyncPartSchema,
} from '@aios/shared';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import { getMarketingService, MarketingError } from './service.js';

const syncBody = z.object({ parts: z.array(mktSyncPartSchema).optional() });
const daysQ = z.coerce.number().int().refine((n) => [7, 14, 30].includes(n)).default(7);

/** Mount tại /api/marketing (xem app.ts). */
export function marketingRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const svc = () => getMarketingService(ctx);
  const json = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);

  r.onError((e, c) => {
    if (e instanceof MarketingError) return c.json({ error: e.message }, e.status);
    ctx.log(`marketing: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/connection', (c) => c.json({ connection: svc().getConnection() }));
  r.put('/connection', async (c) => {
    const b = mktSaveConnectionSchema.safeParse(await json(c));
    if (!b.success) throw new MarketingError(b.error.issues[0]?.message ?? 'Dán token Rocket AI.');
    return c.json({ connection: await svc().saveConnection(b.data.token, b.data.url) });
  });
  r.delete('/connection', (c) => c.json({ connection: svc().deleteConnection() }));

  r.get('/sync', async (c) => c.json({ status: await svc().syncStatus() }));
  r.post('/sync', async (c) => {
    const b = syncBody.safeParse((await json(c)) ?? {});
    if (!b.success) throw new MarketingError('Phần đồng bộ không hợp lệ.');
    return c.json({ status: await svc().startSync(b.data.parts) }, 202);
  });

  r.get('/channels', async (c) => c.json({ channels: await svc().listChannels() }));
  r.patch('/channels/:id', async (c) => {
    const b = mktPatchChannelSchema.safeParse(await json(c));
    if (!b.success) throw new MarketingError('Dữ liệu kênh không hợp lệ.');
    return c.json({ channel: await svc().patchChannel(decodeURIComponent(c.req.param('id')), b.data) });
  });

  r.get('/social/overview', async (c) => {
    const d = Number(c.req.query('days'));
    return c.json({ overview: await svc().socialOverview([7, 30, 90].includes(d) ? d : 30, { channelId: c.req.query('channelId') || undefined, platform: c.req.query('platform') || undefined }) });
  });
  r.get('/posts', async (c) => {
    const q = mktPostsQuerySchema.safeParse(c.req.query());
    if (!q.success) throw new MarketingError('Bộ lọc bài đăng không hợp lệ.');
    return c.json({ posts: await svc().listPosts(q.data) });
  });

  r.get('/ads/accounts', async (c) => c.json({ accounts: await svc().ads.listAccounts(), sources: { rocket: svc().connected(), composio: svc().ads.composioSync.available() } }));
  r.patch('/ads/accounts/:id/agent', async (c) => {
    const b = mktPatchAdAgentSchema.safeParse(await json(c));
    if (!b.success) throw new MarketingError('Cấu hình agent không hợp lệ (giới hạn mỗi lần 1–100%, trần ngân sách phải lớn hơn 0).');
    const id = decodeURIComponent(c.req.param('id'));
    await svc().actions.patchAgent(id, b.data);
    return c.json({ account: await svc().ads.fullAccount(id) });
  });
  r.get('/ads/actions', async (c) => {
    const st = z.enum(['pending', 'applied', 'failed', 'rejected']).safeParse(c.req.query('status'));
    return c.json({ actions: await svc().actions.list({ accountId: c.req.query('accountId') || undefined, status: st.success ? st.data : undefined }) });
  });
  r.post('/ads/actions', async (c) => {
    const accountId = c.req.query('accountId');
    if (!accountId) throw new MarketingError('Chọn tài khoản quảng cáo.');
    const b = mktAdOpCreateSchema.safeParse(await json(c));
    if (!b.success) throw new MarketingError(b.error.issues[0]?.message ?? 'Thao tác không hợp lệ.');
    return c.json({ action: await svc().actions.create(accountId, b.data) });
  });
  r.post('/ads/actions/:id/decision', async (c) => {
    const id = Number(c.req.param('id'));
    const b = mktAdOpDecisionSchema.safeParse(await json(c));
    if (!b.success || !Number.isInteger(id)) throw new MarketingError('Chọn duyệt hoặc từ chối.');
    return c.json({ action: await svc().actions.decide(id, b.data.decision) });
  });
  r.post('/ads/agent/review', async (c) => {
    const accountId = c.req.query('accountId');
    if (!accountId) throw new MarketingError('Chọn tài khoản quảng cáo.');
    const b = z.object({ note: z.string().trim().max(1000).optional() }).safeParse((await json(c)) ?? {});
    if (!b.success) throw new MarketingError('Ghi chú quá dài (tối đa 1000 ký tự).');
    return c.json({ task: await svc().actions.review(accountId, b.data.note) });
  });
  r.patch('/ads/accounts/:id', async (c) => {
    const b = mktPatchAdAccountSchema.safeParse(await json(c));
    if (!b.success) throw new MarketingError('Dữ liệu tài khoản quảng cáo không hợp lệ (mục tiêu và ngân sách phải lớn hơn 0).');
    return c.json({ account: await svc().ads.patchAccount(decodeURIComponent(c.req.param('id')), b.data) });
  });
  r.get('/ads/overview', async (c) => {
    const q = mktAdsOverviewQuerySchema.safeParse(c.req.query());
    if (!q.success) throw new MarketingError('Chọn tài khoản và khoảng 7, 14 hoặc 30 ngày.');
    return c.json({ overview: await svc().ads.overview(q.data.accountId, q.data.days, svc().hasAdsSource()) });
  });
  r.get('/ads/adsets', async (c) => {
    const accountId = c.req.query('accountId');
    const days = daysQ.safeParse(c.req.query('days'));
    if (!accountId || !days.success) throw new MarketingError('Chọn tài khoản và khoảng 7, 14 hoặc 30 ngày.');
    return c.json({ adsets: svc().hasAdsSource() ? await svc().ads.adsets(accountId, days.data, c.req.query('campaignId') || undefined) : [] });
  });
  r.get('/ads/recommendations', async (c) => {
    const accountId = c.req.query('accountId');
    if (!accountId) throw new MarketingError('Chọn tài khoản quảng cáo.');
    const st = z.enum(['open', 'done', 'snoozed']).safeParse(c.req.query('status'));
    return c.json({ recommendations: svc().hasAdsSource() ? await svc().ads.listRecommendations(accountId, st.success ? st.data : undefined) : [] });
  });
  r.post('/ads/recommendations/:id', async (c) => {
    const b = mktRecommendationActionSchema.safeParse(await json(c));
    const id = Number(c.req.param('id'));
    if (!b.success || !Number.isInteger(id)) throw new MarketingError('Hành động không hợp lệ.');
    return c.json({ recommendation: await svc().ads.actOnRecommendation(id, b.data.action) });
  });

  return r;
}
