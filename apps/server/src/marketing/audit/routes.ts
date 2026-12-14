import { Hono } from 'hono';
import { auditRecipeIdeasSchema, auditRunSchema, RECIPE_DIMENSIONS, type ContentAuditOverview, type RecipeDimension } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { dispatchRecipeIdeas, type KaneDeps } from '../../kane/jobs.js';
import { KaneError } from '../../kane/store.js';
import type { RecipePartInfo } from '../../kane/messages.js';
import { getAnalyzer } from '../analysis/run.js';
import { startAudit, type RunnerDeps } from './runner.js';
import { AuditError, buildRecipe } from './service.js';
import { coverage, DEFAULT_SCOPE, latestAudit, listHistory, loadAuditFull, scopeChannels } from './store.js';

export interface AuditRouteDeps extends RunnerDeps { kane?: KaneDeps }

/** Mount tại /api/content-audit (xem app.ts). deps chỉ để test thay bot và GenBot. */
export function contentAuditRoutes(ctx: ServerContext, deps: AuditRouteDeps = {}): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof AuditError || e instanceof KaneError) return c.json({ error: e.message }, e.status);
    ctx.log(`content-audit: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  const need = async (id: string) => {
    const a = await loadAuditFull(ctx, id);
    if (!a) throw new AuditError('Không tìm thấy audit.', 404);
    return a;
  };

  r.get('/', async (c) => {
    const scope = c.req.query('scope') || DEFAULT_SCOPE;
    const channels = ((await ctx.db.prepare('SELECT id, name, platform, avatar_url FROM mkt_channels WHERE enabled = 1 ORDER BY name').all()) as Array<{ id: string; name: string; platform: string; avatar_url: string | null }>)
      .map((x) => ({ id: x.id, name: x.name, platform: x.platform, avatarUrl: x.avatar_url }));
    const body: ContentAuditOverview = { latest: await latestAudit(ctx, scope), history: await listHistory(ctx, scope), coverage: await coverage(ctx, scope), channels };
    return c.json(body);
  });

  r.post('/run', async (c) => {
    const b = auditRunSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!b.success) throw new AuditError('Phạm vi hoặc số bài không hợp lệ (10–200 bài).');
    return c.json((await startAudit(ctx, b.data, deps)).audit, 202);
  });

  // Gắn nhãn mọi bài chưa có nhãn mới, chỉ trong phạm vi đang xem (?scope=, mặc định kênh của chủ) để không tốn lượt bot vào kênh khác.
  r.post('/tag-all', async (c) => {
    const an = getAnalyzer(ctx);
    if (an.running) throw new AuditError('Đang có một lượt phân tích chạy.', 409);
    const scope = c.req.query('scope') || DEFAULT_SCOPE;
    const channelIds = scope === 'all' ? undefined : (await scopeChannels(ctx, scope)).map((x) => x.id);
    if (channelIds && !channelIds.length) throw new AuditError('Không tìm thấy kênh.', 404);
    void an.run({ scope: 'all', channelIds }).catch((e: Error) => ctx.log(`content-audit tag-all: ${e.message}`));
    return c.json({ started: true }, 202);
  });

  r.get('/:id', async (c) => c.json((await need(c.req.param('id'))).audit));

  /** Tham số topic/storyFormat/hook là mã nhóm; có giá trị = phần bị khoá. seed có = Shuffle. */
  r.get('/:id/recipe', async (c) => {
    const { audit, ridge } = await need(c.req.param('id'));
    const locks: Partial<Record<RecipeDimension, string>> = {};
    for (const d of RECIPE_DIMENSIONS) { const v = c.req.query(d); if (v) locks[d] = v; }
    const seedRaw = c.req.query('seed');
    const seed = seedRaw === undefined || seedRaw === '' ? undefined : Number(seedRaw);
    if (seed !== undefined && !Number.isFinite(seed)) throw new AuditError('seed phải là số.');
    const recipe = buildRecipe(audit.buckets, ridge, { seed, locks });
    if (!recipe) throw new AuditError('Chưa đủ nhóm có số mẫu để ghép công thức.', 409);
    return c.json(recipe);
  });

  r.post('/:id/ideas', async (c) => {
    const { audit } = await need(c.req.param('id'));
    const b = auditRecipeIdeasSchema.safeParse(await c.req.json().catch(() => null));
    if (!b.success) throw new AuditError('Thiếu chủ đề, format hoặc hook của công thức.');
    const part = (dim: RecipeDimension, key: string): RecipePartInfo => {
      const bk = audit.buckets[dim].find((x) => x.key === key);
      if (!bk) throw new AuditError(`Nhóm "${key}" không có trong audit này (${dim}).`);
      const evidence = bk.evidence.slice(0, 3).map((id) => audit.videos.find((v) => v.postId === id)?.title ?? '').filter(Boolean);
      const bullets = audit.insights.find((i) => i.dimension === dim && i.key === key)?.bullets ?? [];
      return { label: bk.label, key, upliftPct: (bk.lift - 1) * 100, evidence, bullets };
    };
    const task = await dispatchRecipeIdeas(ctx, {
      topic: part('topic', b.data.topic), storyFormat: part('storyFormat', b.data.storyFormat), hook: part('hook', b.data.hook),
      count: b.data.count, recipeWhy: audit.recipeWhy,
    }, deps.kane);
    return c.json(task);
  });
  return r;
}
