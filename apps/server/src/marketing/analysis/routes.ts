import { Hono } from 'hono';
import { mktAnalysisRunSchema, type MktAnalysisBucket, type MktAnalysisStatus, type MktAnalysisSummary } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { MarketingError } from '../util.js';
import { analysisFor, getAnalyzer } from './run.js';
import { loadTaxonomy } from './taxonomy.js';

/** Mount tại /api/marketing/analysis (trước /api/marketing, xem app.ts). */
export function analysisRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const an = () => getAnalyzer(ctx);
  r.onError((e, c) => {
    if (e instanceof MarketingError) return c.json({ error: e.message }, e.status);
    ctx.log(`analysis: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.post('/run', async (c) => {
    const b = mktAnalysisRunSchema.safeParse(await c.req.json().catch(() => null));
    if (!b.success) throw new MarketingError('Phạm vi không hợp lệ.');
    if (b.data.scope === 'post' && !b.data.postId) throw new MarketingError('Thiếu postId.');
    if (an().running) throw new MarketingError('Đang có một lượt phân tích chạy.', 409);
    void an().run(b.data).catch((e: Error) => ctx.log(`analysis run: ${e.message}`));
    return c.json({ started: true }, 202);
  });

  /** Gắn nhãn hết: chạy scope 'all' nền (mọi bài chưa có tag_v hiện tại). */
  r.post('/tag-all', (c) => {
    if (an().running) throw new MarketingError('Đang có một lượt phân tích chạy.', 409);
    void an().run({ scope: 'all' }).catch((e: Error) => ctx.log(`analysis tag-all: ${e.message}`));
    return c.json({ started: true }, 202);
  });

  r.get('/status', async (c) => {
    const a = an();
    const ups = (await ctx.db.prepare("SELECT id, text, title FROM mkt_posts WHERE status IN ('scheduled','draft')").all()) as Array<{ id: string; text: string; title: string | null }>;
    const map = await analysisFor(ctx, ups.map((p) => p.id));
    const up = { total: ups.length, dat: 0, canSua: 0, chuaKiem: 0 };
    for (const p of ups) {
      const v = map.get(p.id)?.verdict ?? 'chua-kiem';
      if (v === 'dat') up.dat++; else if (v === 'can-sua') up.canSua++; else up.chuaKiem++;
    }
    const analyzed = ((await ctx.db.prepare("SELECT COUNT(*) n FROM mkt_post_analysis WHERE status = 'done'").get()) as { n: number }).n;
    const body: MktAnalysisStatus = { running: a.running, lastRunAt: a.lastRunAt, lastError: a.lastError, analyzed, pending: await a.pendingCount(), upcoming: up };
    return c.json(body);
  });

  r.post('/posts/:id/reanalyze', async (c) => {
    const id = decodeURIComponent(c.req.param('id'));
    const p = await ctx.db.prepare('SELECT id FROM mkt_posts WHERE id = ?').get(id);
    if (!p) throw new MarketingError('Không tìm thấy bài.', 404);
    const a = an();
    if (a.running) throw new MarketingError('Đang có một lượt phân tích chạy.', 409);
    const res = await a.run({ scope: 'post', postId: id });
    const out = (await analysisFor(ctx, [id])).get(id);
    if (!out) throw new MarketingError(res.error ?? 'Chưa phân tích được bài này.', 500);
    return c.json(out);
  });

  r.get('/summary', async (c) => {
    const channelId = c.req.query('channelId');
    const days = Number(c.req.query('days')) || 90;
    const since = new Date(Date.now() - days * 86400_000).toISOString();
    const rows = (await ctx.db.prepare(
          `SELECT a.hook_type, a.formula, a.pillar FROM mkt_post_analysis a JOIN mkt_posts p ON p.id = a.post_id
       WHERE a.status = 'done' AND COALESCE(p.published_at, p.sort_at) >= ? ${channelId ? 'AND p.channel_id = ?' : ''}`,
        ).all(...(channelId ? [since, channelId] : [since]))) as Array<{ hook_type: string | null; formula: string | null; pillar: number | null }>;
    const t = await loadTaxonomy(ctx);
    const bucket = (get: (r: (typeof rows)[number]) => string | null, label: (k: string) => string): MktAnalysisBucket[] => {
      const m = new Map<string, number>();
      for (const x of rows) { const k = get(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
      return [...m].map(([key, count]) => ({ key, label: label(key), count })).sort((a, b) => b.count - a.count);
    };
    const body: MktAnalysisSummary = {
      total: rows.length,
      hookTypes: bucket((x) => x.hook_type, (k) => t.hookTypes[k] ?? k),
      formulas: bucket((x) => x.formula, (k) => t.formulas[k] ?? k),
      pillars: bucket((x) => (x.pillar === null ? null : String(x.pillar)), (k) => t.pillars[Number(k)] ?? k),
    };
    return c.json(body);
  });
  return r;
}
