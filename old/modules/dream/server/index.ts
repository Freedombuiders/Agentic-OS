// Dream 100: learn from reference channels and videos.
// D1: the owner pastes video links; each is downloaded, measured, labelled and noted (analyze.ts).
// D2: formulas (formulas.ts), the morning suggestions (ideas.ts) and the comparison of posts with their formula
// (compare.ts), fed by learn's durable note feed.
// D3 (T16–T18 in full): the daily scan of up to 100 channels (scan.ts), off until the owner turns it on; paid sources
// (Apify, or Treg for the platforms the owner set to Treg) hold money in the shared spend ledger before every call
// (modules/_lib/collect/spend.ts). Outliers go into D1's queue.
// Every route here is for the owner's pages (every write under /api/m/dream/* is an owner route, src/api/owner.ts);
// agents get no action to add links or channels, start a scan or an analysis, spend money, or create or edit a formula.
import type { Hono } from 'hono';
import { defineModule, type ModuleContext } from '../../../src/modules/sdk.js';
import { apifyIntegration } from '../../_lib/collect/apify-integration.js';
import { dtkIntegration } from '../../_lib/collect/dtk-integration.js';
import { createDtkSource } from '../../_lib/collect/dtk-source.js';
import { reconcileApifySpend } from '../../_lib/collect/apify-spend.js';
import { createApifySource, createRssSource, noneSource, type ChannelSource } from '../../_lib/collect/source.js';
import { listSpend, monthSpent, monthSummary } from '../../_lib/collect/spend.js';
import { TREG_CONNECT_LINK } from '../../_lib/collect/treg.js';
import { createTregSource, isTregPlatform, TREG_CHANNEL_ENDPOINTS } from '../../_lib/collect/treg-source.js';
import { createYtdlpSource } from '../../_lib/collect/ytdlp-source.js';
import { locateMediaTool, mediaTools } from '../../_lib/media-tools/index.js';
import {
  apifyTokens,
  bucketLabel,
  isScanDue,
  listOutliers,
  listRuns,
  localClock,
  markInterruptedRuns,
  runScan,
  scanSettings,
  setChannelStatus,
  testChannel,
  tregPlatforms,
  SOURCE_OPTIONS,
  type ScanSources,
  getRun as getScanRun,
  type ScanResult,
} from './scan.js';
import {
  cleanTmp,
  getVideo,
  JobQueue,
  listVideos,
  machineTools,
  MAX_URLS_PER_PASTE,
  queueVideos,
  requeueInterrupted,
  retryVideo,
  VideoInputError,
  type VideoRow,
} from './analyze.js';
import { addChannels, ChannelError, getChannel, listChannels, MAX_CHANNELS, removeChannel, updateWhy } from './channels.js';
import { RemakeError, remakeModel, remakePrompt } from './remake.js';
import { feedKpis, listFeed } from './feed.js';
import { createComparer, type Comparer } from './compare.js';
import { COMPARE_MILESTONES, formulaResult, linkSlug, STATE_LABELS } from './formula-stats.js';
import { createFormula, dismissProposal, FORMULA_CAU_TRUC, FORMULA_MO_DAU, formulaVideos, listProposals, readFormulas } from './formulas.js';
import { createIdeas, IDEAS_CRON, vnDay, type Ideas } from './ideas.js';
import { LABEL_TEXT, pickAgent } from './label.js';
import type { ToolPaths } from './measure.js';

const queues = new Map<string, JobQueue>();
const services = new Map<string, { ideas: Ideas; comparer: Comparer }>();

function servicesFor(ctx: ModuleContext): { ideas: Ideas; comparer: Comparer } {
  let s = services.get(ctx.id);
  if (!s) {
    s = { ideas: createIdeas(ctx), comparer: createComparer(ctx) };
    services.set(ctx.id, s);
  }
  return s;
}

/** Test hook: the services of a module context. */
export const _services = servicesFor;

/** How often learn's note feed is read for new 24h / 7d numbers. */
const COMPARE_POLL_MS = 15_000;
/** How often the morning catch-up is checked (module timers do not run while the machine is off). */
const IDEAS_CHECK_MS = 30 * 60_000;

/** Test hook: which tool paths new queues use (fake commands in tests). */
let toolsOverride: (() => ToolPaths) | null = null;
export function _setToolsForTests(fn: (() => ToolPaths) | null): void {
  toolsOverride = fn;
}

function queueFor(ctx: ModuleContext): JobQueue {
  let q = queues.get(ctx.id);
  if (!q) {
    q = new JobQueue(ctx, () => (toolsOverride ?? machineTools)());
    queues.set(ctx.id, q);
  }
  return q;
}

/** Wait until no job runs (tests). */
export async function _idle(ctx: ModuleContext): Promise<void> {
  await scans.get(ctx.id);
  await queues.get(ctx.id)?.idle();
}

// ── daily scan ────────────────────────────────────────────────────────

/** How often the scan's due time is checked (timers do not run while the machine is off; start() checks too). */
const SCAN_CHECK_MS = 5 * 60_000;
const scans = new Map<string, Promise<ScanResult>>();
const scanStops = new Map<string, AbortController>();

/** Test hook: the channel sources (fakes in tests). */
let sourcesOverride: ((ctx: ModuleContext) => ChannelSource[]) | null = null;
export function _setSourcesForTests(fn: ((ctx: ModuleContext) => ChannelSource[]) | null): void {
  sourcesOverride = fn;
}

/**
 * Treg first, but only for the platforms the owner set to Treg; then free YouTube RSS, then Apify (with Dream's
 * budget), then "no source". A platform set to Treg never falls back to Apify: when Treg is not allowed, the channel
 * says so and waits.
 */
export function sourcesFor(ctx: ModuleContext): ChannelSource[] {
  if (sourcesOverride) return sourcesOverride(ctx);
  return [
    createTregSource({
      db: ctx.db,
      module: 'dream',
      treg: () => ctx.integrations.treg(),
      platforms: () => tregPlatforms(scanSettings(ctx).sources),
      budgetUsd: () => scanSettings(ctx).tregBudgetUsd,
    }),
    createYtdlpSource({
      bin: () => locateMediaTool('yt-dlp'),
      platforms: () => (scanSettings(ctx).sources.tiktok === 'ytdlp' ? ['tiktok'] : []),
    }),
    createDtkSource({
      baseUrl: () => integrationValue(ctx, 'douyin-api', 'base_url'),
      apiKey: () => integrationValue(ctx, 'douyin-api', 'api_key'),
    }),
    createRssSource(),
    createApifySource({
      db: ctx.db,
      module: 'dream',
      tokens: () => apifyTokens(ctx),
      budgetUsd: () => scanSettings(ctx).budgetUsd,
      reserveUsd: () => scanSettings(ctx).reserveUsd,
      log: (line) => ctx.log.info({ line }, 'dream: apify'),
    }),
    noneSource,
  ];
}

/** One saved value of a connection, '' when the owner has not set it up. */
function integrationValue(ctx: ModuleContext, id: string, key: string): string {
  try {
    return (ctx.integrations.values(id)?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

const today = (ctx: ModuleContext, now = Date.now()) => localClock(now, scanSettings(ctx).timezone).day;

/** For the scan panel: whether Dream 100 may use Treg (the owner's list in Kết nối › Treg), its month, its endpoints. */
function tregStatus(ctx: ModuleContext, sources: ScanSources) {
  const chosen = tregPlatforms(sources);
  const a = ctx.integrations.treg().available();
  return {
    chosen,
    ok: a.ok,
    // only worth saying when a platform is set to Treg
    reason: a.ok || !chosen.length ? null : a.reason,
    link: TREG_CONNECT_LINK,
    spentUsd: monthSpent(ctx.db, { provider: 'treg', module: 'dream' }),
    endpoints: TREG_CHANNEL_ENDPOINTS,
  };
}

/** Start today's scan in the background (one at a time). After it, the outliers' analyses start. */
function startScan(ctx: ModuleContext, trigger: 'schedule' | 'manual'): { started: boolean; day: string } {
  const day = today(ctx);
  if (scans.has(ctx.id)) return { started: false, day };
  const ctrl = new AbortController();
  scanStops.set(ctx.id, ctrl);
  const p = runScan(ctx, day, { sources: sourcesFor(ctx), trigger, signal: ctrl.signal })
    .then((r) => {
      if (r.queued.length) queueFor(ctx).kick();
      return r;
    })
    .catch((err) => {
      ctx.log.error({ err }, 'dream: lượt quét lỗi');
      return { state: 'done', run: getScanRun(ctx, day) ?? null, queued: [] } as ScanResult;
    })
    .finally(() => {
      scans.delete(ctx.id);
      scanStops.delete(ctx.id);
    });
  scans.set(ctx.id, p);
  return { started: true, day };
}

/** The scheduler: when the scan is on and today's run is due (06:00, caught up for 6 hours). */
export function scanTick(ctx: ModuleContext, now = Date.now()): boolean {
  const s = scanSettings(ctx);
  if (!s.enabled) return false;
  const day = localClock(now, s.timezone).day;
  const run = getScanRun(ctx, day);
  if (!isScanDue(now, s.hour, s.timezone, Boolean(run && run.status !== 'interrupted'))) return false;
  return startScan(ctx, 'schedule').started;
}

function brainFolder(ctx: ModuleContext): string | null {
  const f = String(ctx.settings.get<string>('brain_folder', '') ?? '').trim();
  return f || null;
}

/** The folder must exist in Second Brain; the notes service is the one that knows. */
function checkFolder(ctx: ModuleContext, folderId: string): string | null {
  try {
    ctx.brain.notes.list(folderId, 'dream-100');
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

function requireFolder(ctx: ModuleContext): string {
  const f = brainFolder(ctx);
  if (!f) throw new ChannelError('Chưa chọn thư mục Second Brain để ghi chú. Chọn ở đầu trang Dream 100.');
  const err = checkFolder(ctx, f);
  if (err) throw new ChannelError(err);
  return f;
}

const body = async (c: { req: { json(): Promise<unknown> } }): Promise<Record<string, unknown>> => {
  try {
    const v = await c.req.json();
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function videoDto(ctx: ModuleContext, v: VideoRow) {
  const ch = v.channel_id ? getChannel(ctx, v.channel_id) : undefined;
  return { ...v, channel_handle: ch?.handle ?? null };
}

const formulaOptions = () => ({
  moDau: FORMULA_MO_DAU.map((v) => ({ value: v, label: LABEL_TEXT[v] ?? v })),
  cauTruc: FORMULA_CAU_TRUC.map((v) => ({ value: v, label: LABEL_TEXT[v] ?? v })),
});

function routes(app: Hono, ctx: ModuleContext): void {
  app.get('/overview', (c) => {
    const folder = brainFolder(ctx);
    const agentId = pickAgent(ctx);
    return c.json({
      folder,
      folderError: folder ? checkFolder(ctx, folder) : null,
      channels: listChannels(ctx).length,
      maxChannels: MAX_CHANNELS,
      agent: agentId ? { id: agentId, name: ctx.agents.get(agentId)?.name ?? agentId, images: ctx.agents.attachments(agentId).images } : null,
      // only GenBot bots that have a key (Open AgenticOS runs every agent on GenBot)
      agents: ctx.agents.list().filter((a) => a.enabled !== false && (ctx.agents.usable?.(a.id) ?? a.runtime === 'genbot')).map((a) => ({ id: a.id, name: a.name, images: ctx.agents.attachments(a.id).images })),
      tools: mediaTools(),
    });
  });

  app.put('/settings', async (c) => {
    const b = await body(c);
    const folder = str(b.brainFolder);
    if (folder !== null) {
      const f = folder.trim();
      if (f) {
        const err = checkFolder(ctx, f);
        if (err) throw new ChannelError(err);
      }
      ctx.settings.set('brain_folder', f);
    }
    const agent = str(b.analystAgent);
    if (agent !== null) {
      const a = agent.trim();
      if (a && !ctx.agents.get(a)) throw new ChannelError(`Không có agent "${a}".`);
      ctx.settings.set('analyst_agent', a);
    }
    return c.json({ ok: true });
  });

  app.get('/doctor', (c) => c.json({ tools: mediaTools() }));

  app.get('/channels', (c) => {
    const counts = new Map(
      (ctx.db.prepare("SELECT channel_id, COUNT(*) AS n FROM dream_videos WHERE channel_id IS NOT NULL AND status = 'done' GROUP BY channel_id").all() as { channel_id: string; n: number }[]).map((r) => [r.channel_id, r.n]),
    );
    const tracked = new Map(
      (ctx.db.prepare('SELECT channel_id, COUNT(*) AS n, SUM(CASE WHEN picked_day IS NOT NULL THEN 1 ELSE 0 END) AS hot, SUM(CASE WHEN posted_at >= ? THEN 1 ELSE 0 END) AS week FROM dream_tracked GROUP BY channel_id').all(Date.now() - 7 * 86_400_000) as { channel_id: string; n: number; hot: number; week: number }[]).map((r) => [r.channel_id, r]),
    );
    return c.json({
      items: listChannels(ctx).map((ch) => ({ ...ch, videos: counts.get(ch.id) ?? 0, tracked: tracked.get(ch.id)?.n ?? 0, outliers: tracked.get(ch.id)?.hot ?? 0, perWeek: tracked.get(ch.id)?.week ?? 0 })),
      max: MAX_CHANNELS,
    });
  });

  app.post('/channels', async (c) => {
    const b = await body(c);
    const folderId = requireFolder(ctx);
    const r = addChannels(ctx, { text: str(b.text) ?? '', why: str(b.why), folderId });
    return c.json(r, r.added.length ? 201 : 200);
  });

  // ── daily scan ───────────────────────────────────────────────────────

  app.get('/scan', (c) => {
    const s = scanSettings(ctx);
    const day = today(ctx);
    const channels = listChannels(ctx);
    return c.json({
      settings: s,
      today: day,
      running: scans.has(ctx.id),
      run: getScanRun(ctx, day) ?? null,
      runs: listRuns(ctx, 14),
      apify: { tokens: apifyTokens(ctx).length, spentUsd: monthSpent(ctx.db, { provider: 'apify', module: 'dream' }) },
      treg: tregStatus(ctx, s.sources),
      spend: monthSummary(ctx.db),
      channels: {
        active: channels.filter((ch) => ch.status === 'active').length,
        paused: channels.filter((ch) => ch.status === 'paused').length,
        error: channels.filter((ch) => ch.status === 'error').length,
        needApify: channels.filter((ch) => ch.platform === 'facebook' || ((ch.platform === 'tiktok' || ch.platform === 'instagram') && s.sources[ch.platform] === 'apify')).length,
        needTreg: channels.filter((ch) => isTregPlatform(ch.platform) && s.sources[ch.platform] === 'treg').length,
      },
    });
  });

  app.put('/scan/settings', async (c) => {
    const b = await body(c);
    const n = (v: unknown, min: number, max: number, label: string): number | null => {
      if (v === undefined || v === null || v === '') return null;
      const x = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(x) || x < min || x > max) throw new ChannelError(`${label} phải từ ${min} đến ${max}.`);
      return x;
    };
    if (typeof b.enabled === 'boolean') ctx.settings.set('scan_enabled', b.enabled);
    const budget = n(b.budgetUsd, 0, 10_000, 'Ngân sách Apify mỗi tháng');
    if (budget !== null) ctx.settings.set('apify_budget_usd', budget);
    const reserve = n(b.reserveUsd, 0.01, 100, 'Số giữ trước mỗi lượt chạy');
    if (reserve !== null) ctx.settings.set('apify_reserve_usd', reserve);
    const threshold = n(b.threshold, 1.5, 50, 'Ngưỡng video nổi bật');
    if (threshold !== null) ctx.settings.set('outlier_ratio', threshold);
    const minViews = n(b.minViews, 0, 100_000_000, 'Lượt xem tối thiểu');
    if (minViews !== null) ctx.settings.set('min_views', Math.round(minViews));
    const minEng = n(b.minEngagementPct, 0, 100, 'Tỉ lệ tương tác tối thiểu (%)');
    if (minEng !== null) ctx.settings.set('min_engagement_pct', minEng);
    const maxPerDay = n(b.maxPerDay, 1, 50, 'Số video mổ xẻ mỗi ngày');
    if (maxPerDay !== null) ctx.settings.set('max_outliers_per_day', Math.round(maxPerDay));
    const hour = n(b.hour, 0, 23, 'Giờ quét');
    if (hour !== null) ctx.settings.set('scan_hour', Math.round(hour));
    const tregBudget = n(b.tregBudgetUsd, 0, 10_000, 'Ngân sách Treg mỗi tháng');
    if (tregBudget !== null) ctx.settings.set('treg_budget_usd', tregBudget);
    if (b.sources !== undefined) {
      const src = b.sources && typeof b.sources === 'object' ? (b.sources as Record<string, unknown>) : {};
      for (const [k, v] of Object.entries(src)) {
        const ok = (SOURCE_OPTIONS as Record<string, readonly string[]>)[k];
        if (!ok) throw new ChannelError(`Không chọn được nguồn cho nền tảng "${k}".`);
        if (typeof v !== 'string' || !ok.includes(v)) throw new ChannelError(`Nguồn của ${k} phải là ${ok.join(' hoặc ')}.`);
      }
      for (const [k, v] of Object.entries(src)) ctx.settings.set(`source_${k}`, v);
    }
    return c.json({ ok: true, settings: scanSettings(ctx) });
  });

  /** "Quét ngay": today's run now, if today has not run yet. */
  app.post('/scan/run', (c) => {
    const day = today(ctx);
    const run = getScanRun(ctx, day);
    if (run && run.status !== 'interrupted' && run.status !== 'failed') {
      return c.json({ error: { code: 'conflict', message: run.status === 'running' ? 'Lượt quét hôm nay đang chạy.' : 'Hôm nay đã quét. Mỗi ngày chỉ quét một lượt; muốn xem một kênh ngay thì bấm "Thử kênh này".' } }, 409);
    }
    const r = startScan(ctx, 'manual');
    if (!r.started) return c.json({ error: { code: 'conflict', message: 'Lượt quét hôm nay đang chạy.' } }, 409);
    return c.json({ ok: true, day: r.day }, 202);
  });

  /** "Thử kênh này": scan one channel now and show what came back (paid sources still hold money first). */
  app.post('/channels/:id/test', async (c) => {
    const r = await testChannel(ctx, c.req.param('id'), sourcesFor(ctx));
    return c.json(r);
  });

  app.post('/channels/:id/status', async (c) => {
    const b = await body(c);
    const status = str(b.status);
    if (status !== 'active' && status !== 'paused') throw new ChannelError('Trạng thái phải là active hoặc paused.');
    return c.json(setChannelStatus(ctx, c.req.param('id'), status));
  });

  app.get('/outliers', (c) => c.json({ items: listOutliers(ctx).map((o) => ({ ...o, age_label: bucketLabel(o.age_bucket as string | null) })) }));

  /** The "Video nổi bật" grid: tracked videos with their ratio, filtered; plus the numbers on top of the page. */
  app.get('/feed', (c) => {
    const q = c.req.query();
    const sort = q.sort === 'newest' || q.sort === 'views' ? q.sort : 'ratio';
    const num = (v: string | undefined, fb: number) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fb);
    const threshold = scanSettings(ctx).threshold;
    const items = listFeed(ctx, { platform: q.platform ?? null, minRatio: num(q.minRatio, threshold), days: num(q.days, 7), sort, q: q.q?.slice(0, 100) ?? null, limit: num(q.limit, 120) })
      .map((o) => ({ ...o, age_label: bucketLabel(o.age_bucket) }));
    return c.json({ items, kpis: feedKpis(ctx, { threshold, maxChannels: MAX_CHANNELS }), threshold });
  });

  app.get('/spend', (c) => c.json({ summary: monthSummary(ctx.db), items: listSpend(ctx.db, { limit: 100 }) }));

  app.patch('/channels/:id', async (c) => {
    const b = await body(c);
    return c.json(updateWhy(ctx, c.req.param('id'), str(b.why)));
  });

  app.delete('/channels/:id', (c) => {
    if (!removeChannel(ctx, c.req.param('id'))) return c.json({ error: { code: 'not_found', message: 'Không tìm thấy kênh.' } }, 404);
    return c.json({ ok: true });
  });

  app.get('/videos', (c) => c.json({ items: listVideos(ctx).map((v) => videoDto(ctx, v)) }));

  app.get('/videos/:id', (c) => {
    const v = getVideo(ctx, c.req.param('id'));
    if (!v) return c.json({ error: { code: 'not_found', message: 'Không tìm thấy video.' } }, 404);
    return c.json(videoDto(ctx, v));
  });

  app.post('/videos', async (c) => {
    const b = await body(c);
    const folderId = requireFolder(ctx);
    const r = queueVideos(ctx, { text: str(b.text) ?? '', channelId: str(b.channelId), folderId });
    if (r.queued.length) queueFor(ctx).kick();
    return c.json(r, r.queued.length ? 202 : 200);
  });

  app.post('/videos/:id/retry', (c) => {
    const v = retryVideo(ctx, c.req.param('id'));
    queueFor(ctx).kick();
    return c.json(v, 202);
  });

  /** "Giao bot làm video": a task for a GenBot bot to remake the chosen model video (approval before anything ships). */
  app.post('/remake', async (c) => {
    const b = await body(c);
    const agentId = (str(b.agentId) ?? '').trim();
    const agent = agentId ? ctx.agents.get(agentId) : undefined;
    if (!agent) throw new RemakeError('bad_request', 'Chọn một bot để giao việc.');
    if (ctx.agents.usable && !ctx.agents.usable(agentId)) throw new RemakeError('bad_request', `Bot ${agent.name} chưa chạy được (chưa có GenBot hoặc khoá Bot API).`);
    const note = (str(b.note) ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000) || null;
    const ref = { videoId: str(b.videoId), outlierId: str(b.outlierId) };
    const model = remakeModel(ctx, ref);
    const task = ctx.tasks.create({
      agentId,
      title: `Dream 100: làm lại video mẫu${model.channelHandle ? ` của ${model.channelHandle}` : ''}`.slice(0, 120),
      prompt: remakePrompt(model, note),
      meta: { dreamRemake: { ...ref, url: model.url } },
    });
    ctx.audit.log('dream.remake.give', ref.outlierId ?? ref.videoId ?? model.url, { agentId, taskId: task.id, url: model.url }, 'owner');
    return c.json({ taskId: task.id, agent: { id: agentId, name: agent.name } }, 201);
  });

  // ── formulas ──────────────────────────────────────────────────────────

  app.get('/formulas', (c) => {
    const folder = brainFolder(ctx);
    if (!folder || checkFolder(ctx, folder)) return c.json({ folder, formulas: [], proposals: [], options: formulaOptions() });
    return c.json({ folder, formulas: readFormulas(ctx, folder), proposals: listProposals(ctx, folder), options: formulaOptions() });
  });

  app.get('/formulas/:slug', (c) => {
    const folder = requireFolder(ctx);
    const slug = c.req.param('slug');
    const f = readFormulas(ctx, folder).find((x) => x.slug === slug);
    if (!f) return c.json({ error: { code: 'not_found', message: 'Không tìm thấy công thức.' } }, 404);
    const note = ctx.brain.notes.read({ folderId: folder, relPath: f.path });
    let posts: { relPath: string; data: Record<string, unknown> }[] = [];
    try {
      posts = ctx.brain.notes.list(folder, 'noi-dung/bai', { loai: 'bai-dang' }).filter((p) => linkSlug(p.data.cong_thuc) === slug);
    } catch {
      posts = [];
    }
    const result = formulaResult(posts);
    return c.json({
      formula: f,
      body: note?.body ?? '',
      result: { ...result, label: STATE_LABELS[result.trang_thai] },
      posts: posts.map((p) => ({
        path: p.relPath,
        title: typeof p.data.tieu_de === 'string' ? p.data.tieu_de : p.relPath,
        publishedAt: typeof p.data.dang_luc === 'string' ? p.data.dang_luc : null,
        comparisons: Array.isArray(p.data.doi_chieu) ? p.data.doi_chieu : [],
      })),
      videos: formulaVideos(ctx, folder, slug).map((v) => videoDto(ctx, v)),
      remark: (ctx.db.prepare('SELECT value FROM dream_state WHERE key = ?').get(`remark:${folder}:${slug}`) as { value: string } | undefined)?.value ?? null,
      milestones: COMPARE_MILESTONES,
    });
  });

  app.post('/formulas', async (c) => {
    const b = await body(c);
    const folder = requireFolder(ctx);
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : v === null || v === undefined || v === '' ? null : Number.NaN);
    const f = createFormula(ctx, folder, {
      name: str(b.name) ?? '',
      slug: str(b.slug) ?? undefined,
      moDau: str(b.moDau) ?? '',
      cauTruc: str(b.cauTruc) ?? '',
      maxLen: num(b.maxLen),
      pillar: str(b.pillar),
      proposalId: typeof b.proposalId === 'number' ? b.proposalId : null,
    });
    return c.json(f, 201);
  });

  app.post('/formulas/proposals/:id/dismiss', (c) => {
    dismissProposal(ctx, requireFolder(ctx), Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  // ── daily suggestions ─────────────────────────────────────────────────

  const { ideas, comparer } = servicesFor(ctx);
  const dayParam = (v: string | undefined) => {
    if (!v) return vnDay(Date.now());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ChannelError('Ngày cần dạng YYYY-MM-DD.');
    return v;
  };
  const slotParam = (v: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new ChannelError('Ô đề xuất không hợp lệ.');
    return n;
  };

  app.get('/ideas', (c) => {
    const day = dayParam(c.req.query('day'));
    return c.json({ ...ideas.list(day), today: vnDay(Date.now()), history: ideas.history(30) });
  });

  /** Run today's suggestions now if they have not run yet (the morning job does the same). */
  app.post('/ideas/run', async (c) => {
    requireFolder(ctx);
    return c.json(await ideas.runDay(vnDay(Date.now())));
  });

  app.post('/ideas/:day/:slot/give', (c) => c.json(ideas.give(dayParam(c.req.param('day')), slotParam(c.req.param('slot')))));

  app.post('/ideas/:day/:slot/reject', async (c) => {
    const b = await body(c);
    return c.json(ideas.reject(dayParam(c.req.param('day')), slotParam(c.req.param('slot')), str(b.reason) ?? ''));
  });

  app.post('/ideas/:day/:slot/later', (c) => c.json(ideas.later(dayParam(c.req.param('day')), slotParam(c.req.param('slot')))));

  /** Read learn's note feed now (the timer does the same every 15 seconds). */
  app.post('/compare/run', async (c) => c.json(await comparer.run()));

  app.delete('/videos/:id', (c) => {
    const v = getVideo(ctx, c.req.param('id'));
    if (!v) return c.json({ error: { code: 'not_found', message: 'Không tìm thấy video.' } }, 404);
    if (v.status === 'running') throw new VideoInputError('Video đang phân tích, chờ xong rồi xoá.');
    ctx.db.prepare('DELETE FROM dream_videos WHERE id = ?').run(v.id);
    return c.json({ ok: true });
  });
}

export default defineModule({
  // Apify is shared with Radar (the registry keeps the first module's copy of the same definition)
  integrations: [apifyIntegration, dtkIntegration],
  routes,

  start(ctx) {
    const removed = cleanTmp(ctx);
    if (removed) ctx.log.info({ removed }, 'dream: đã dọn thư mục tạm còn sót');
    requeueInterrupted(ctx);
    queueFor(ctx).kick();

    // daily scan: close what a crash left open (the run row, Apify runs and their money), then the scheduler
    const interrupted = markInterruptedRuns(ctx);
    if (interrupted) ctx.log.warn({ interrupted }, 'dream: lượt quét bị gián đoạn');
    void reconcileApifySpend(ctx.db, { tokens: apifyTokens(ctx), module: 'dream' })
      .then((r) => { if (r.settled || r.open) ctx.log.info(r, 'dream: đối soát lượt chạy Apify dở'); })
      .catch((err) => ctx.log.warn({ err }, 'dream: không đối soát được Apify'));
    const tick = () => { try { scanTick(ctx); } catch (err) { ctx.log.error({ err }, 'dream: lịch quét lỗi'); } };
    tick();
    ctx.schedule.every('scan', SCAN_CHECK_MS, tick);

    const { ideas, comparer } = servicesFor(ctx);
    // comparison: catch up on learn's feed and on notes written while dream was off, then poll
    const compare = () => comparer.run().then(() => undefined).catch((err) => ctx.log.error({ err }, 'dream: đối chiếu lỗi'));
    void (async () => {
      const folder = brainFolder(ctx);
      if (folder && !checkFolder(ctx, folder)) await comparer.reconcile(folder).catch((err) => ctx.log.error({ err }, 'dream: đối chiếu bù lỗi'));
      await compare();
    })();
    ctx.schedule.every('compare', COMPARE_POLL_MS, compare);
    // morning suggestions: the cron, plus a catch-up on start and every 30 minutes (timers do not run while off).
    // Not awaited: agent turns may take minutes, start() must not wait for them.
    const catchUp = () => ideas.catchUp().then(() => undefined).catch((err) => ctx.log.error({ err }, 'dream: đề xuất hằng ngày lỗi'));
    void catchUp();
    ctx.schedule.every('ideas', IDEAS_CRON, catchUp);
    ctx.schedule.every('ideas-check', IDEAS_CHECK_MS, catchUp);
  },

  // For other modules (Theo dõi chuyên gia): queue links for the same download → measure → label pipeline as a
  // pasted link. The owner's action on that module's page is what calls it; agents have no way in.
  provides: (ctx) => ({
    analyzeLinks(urls: string[]): { queued: number; skipped: { input: string; reason: string }[] } {
      const folderId = requireFolder(ctx);
      const r = queueVideos(ctx, { text: urls.slice(0, MAX_URLS_PER_PASTE).join(' '), folderId });
      if (r.queued.length) queueFor(ctx).kick();
      return { queued: r.queued.length, skipped: r.skipped };
    },
  }),

  async stop(ctx) {
    scanStops.get(ctx.id)?.abort();
    await scans.get(ctx.id);
    const q = queues.get(ctx.id);
    queues.delete(ctx.id);
    services.delete(ctx.id);
    await q?.stop();
  },
});
