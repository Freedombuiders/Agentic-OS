// Theo dõi chuyên gia: follow experts on GitHub, Reddit and X, find what stands out each morning, and have a bot
// write a trend report with short-video ideas.
//   people.ts   the people and their accounts (owner only)
//   sources.ts  reading an account: GitHub free API, X and Reddit through Treg (or Reddit RSS)
//   scan.ts     the daily scan, off until the owner turns it on
//   score.ts    outliers against the author's own median, repos several experts star
//   report.ts   one lean agent turn → the report, and a Second Brain note when a folder is set
// Video analysis is Dream 100's job: a post can be sent there (download, cuts, subtitles, labels).
// Every route here is for the owner's pages; agents get no action to add people, start a scan or spend money.
import { defineModule, type ModuleContext } from '../../../src/modules/sdk.js';
import { monthSpent } from '../../_lib/collect/spend.js';
import { TREG_CONNECT_LINK } from '../../_lib/collect/treg.js';
import {
  addPerson,
  listAccounts,
  listPeople,
  PeopleError,
  profileUrl,
  removePerson,
  setAccountStatus,
  updatePerson,
  type Platform,
} from './people.js';
import { analystAgent, getReport, latestReport, listReports, runReport, type ReportRow } from './report.js';
import { getRun, isScanDue, listRuns, localClock, markInterruptedRuns, readSettings, runScan, type RunRow } from './scan.js';
import { createGithubSource, createRedditSource, createXSource, TREG_ENDPOINTS, type ExpertSource } from './sources.js';

const SCAN_CHECK_MS = 5 * 60_000;
const jobs = new Map<string, Promise<void>>();
const stops = new Map<string, AbortController>();

/** Test hook: the sources (fakes in tests). */
let sourcesOverride: ((ctx: ModuleContext) => Partial<Record<Platform, ExpertSource>>) | null = null;
export function _setSourcesForTests(fn: typeof sourcesOverride): void {
  sourcesOverride = fn;
}

export function sourcesFor(ctx: ModuleContext): Partial<Record<Platform, ExpertSource>> {
  if (sourcesOverride) return sourcesOverride(ctx);
  const tregOpts = { db: ctx.db, treg: () => ctx.integrations.treg(), budgetUsd: () => readSettings(ctx).tregBudgetUsd };
  return {
    github: createGithubSource({ token: () => String(ctx.settings.get<string>('github_token', '') ?? '').trim() || null }),
    x: createXSource(tregOpts),
    reddit: createRedditSource({ ...tregOpts, mode: () => readSettings(ctx).reddit }),
  };
}

const tregPlatforms = (ctx: ModuleContext): Platform[] => (readSettings(ctx).reddit === 'treg' ? ['x', 'reddit'] : ['x']);
const today = (now = Date.now()) => localClock(now).day;

/** Scan, then write the report. One at a time. */
function startJob(ctx: ModuleContext, trigger: 'schedule' | 'manual'): { started: boolean; day: string } {
  const day = today();
  if (jobs.has(ctx.id)) return { started: false, day };
  const ctrl = new AbortController();
  stops.set(ctx.id, ctrl);
  const p = (async () => {
    const r = await runScan(ctx, day, { sources: sourcesFor(ctx), trigger, tregPlatforms: tregPlatforms(ctx), signal: ctrl.signal });
    if (ctrl.signal.aborted || r.run.status === 'failed') return;
    await runReport(ctx, day);
  })()
    .catch((err) => ctx.log.error({ err }, 'experts: lượt quét lỗi'))
    .finally(() => {
      jobs.delete(ctx.id);
      stops.delete(ctx.id);
    });
  jobs.set(ctx.id, p);
  return { started: true, day };
}

export function scanTick(ctx: ModuleContext, now = Date.now()): boolean {
  const s = readSettings(ctx);
  if (!s.enabled) return false;
  const run = getRun(ctx, today(now));
  if (!isScanDue(now, s.hour, Boolean(run && run.status !== 'interrupted'))) return false;
  return startJob(ctx, 'schedule').started;
}

/** Wait until the running job ends (tests). */
export const _idle = async (ctx: ModuleContext): Promise<void> => { await jobs.get(ctx.id); };

// ── DTOs ──────────────────────────────────────────────────────────────

function peopleDto(ctx: ModuleContext) {
  return listPeople(ctx).map((p) => ({
    ...p,
    accounts: listAccounts(ctx, p.id).map((a) => ({
      id: a.id, platform: a.platform, handle: a.handle, url: profileUrl(a.platform, a.handle), status: a.status, source: a.source,
      last_error: a.last_error, fail_days: a.fail_days, last_scan_at: a.last_scan_at, median: a.median,
      posts: (ctx.db.prepare('SELECT COUNT(*) AS n FROM experts_posts WHERE account_id = ?').get(a.id) as { n: number }).n,
    })),
  }));
}

interface PostDto {
  id: string; platform: Platform; kind: string; url: string; title: string | null; text: string | null; posted_at: number | null;
  engagement: number | null; ratio: number | null; outlier_day: string | null; sent_to_dream: number; person: string; handle: string;
}

function listPosts(ctx: ModuleContext, mode: 'outliers' | 'recent'): PostDto[] {
  const where = mode === 'outliers' ? 'p.outlier_day IS NOT NULL' : "p.kind IN ('post','repo','release')";
  return ctx.db
    .prepare(
      `SELECT p.id, p.platform, p.kind, p.url, p.title, p.text, p.posted_at, p.engagement, p.ratio, p.outlier_day, p.sent_to_dream, pe.name AS person, a.handle
       FROM experts_posts p JOIN experts_people pe ON pe.id = p.person_id JOIN experts_accounts a ON a.id = p.account_id
       WHERE ${where} ORDER BY ${mode === 'outliers' ? 'p.outlier_day DESC, p.ratio DESC' : 'COALESCE(p.posted_at, p.first_seen) DESC'} LIMIT 100`,
    )
    .all() as PostDto[];
}

function reportDto(r: ReportRow) {
  let data: unknown = null;
  try { data = r.data_json ? JSON.parse(r.data_json) : null; } catch { /* old row */ }
  const { data_json: _d, ...rest } = r;
  return { ...rest, data };
}

function overview(ctx: ModuleContext) {
  const s = readSettings(ctx);
  const a = ctx.integrations.treg().available();
  const agent = analystAgent(ctx);
  const run = getRun(ctx, today());
  return {
    settings: s,
    folder: String(ctx.settings.get<string>('brain_folder', '') ?? '').trim() || null,
    agent: agent ? { id: agent, name: ctx.agents.get(agent)?.name ?? agent } : null,
    githubToken: Boolean(String(ctx.settings.get<string>('github_token', '') ?? '').trim()),
    treg: { ok: a.ok, reason: a.ok ? null : a.reason, link: TREG_CONNECT_LINK, spentUsd: monthSpent(ctx.db, { provider: 'treg', module: 'experts' }), endpoints: TREG_ENDPOINTS },
    dream: ctx.modules.isEnabled('dream'),
    running: jobs.has(ctx.id),
    today: run ?? null,
    people: (ctx.db.prepare('SELECT COUNT(*) AS n FROM experts_people').get() as { n: number }).n,
    latest: latestReport(ctx)?.day ?? null,
  };
}

// ── routes ────────────────────────────────────────────────────────────

const body = async (c: { req: { json(): Promise<unknown> } }): Promise<Record<string, unknown>> => {
  try {
    const v = await c.req.json();
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

const bad = (message: string) => ({ error: { code: 'bad_request', message } });

type DreamApi = { analyzeLinks?: (urls: string[]) => { queued: number; skipped: { input: string; reason: string }[] } };

export default defineModule({
  routes(app, ctx) {
    app.onError((err, c) => {
      if (err instanceof PeopleError) return c.json(bad(err.message), 400);
      ctx.log.error({ err }, 'experts: lỗi route');
      return c.json({ error: { code: 'internal', message: 'Có lỗi khi xử lý yêu cầu.' } }, 500);
    });

    app.get('/overview', (c) => c.json(overview(ctx)));

    app.get('/people', (c) => c.json({ items: peopleDto(ctx) }));
    app.post('/people', async (c) => c.json(addPerson(ctx, await body(c)), 201));
    app.put('/people/:id', async (c) => c.json(updatePerson(ctx, c.req.param('id'), await body(c))));
    app.delete('/people/:id', (c) => { removePerson(ctx, c.req.param('id')); return c.json({ ok: true }); });
    app.post('/accounts/:id/status', async (c) => {
      const s = (await body(c)).status;
      if (s !== 'active' && s !== 'paused') return c.json(bad('Trạng thái là active hoặc paused.'), 400);
      return c.json(setAccountStatus(ctx, c.req.param('id'), s));
    });

    app.get('/posts', (c) => c.json({ items: listPosts(ctx, c.req.query('mode') === 'recent' ? 'recent' : 'outliers') }));
    app.post('/posts/:id/dream', (c) => {
      const post = ctx.db.prepare('SELECT id, url FROM experts_posts WHERE id = ?').get(c.req.param('id')) as { id: string; url: string } | undefined;
      if (!post) return c.json({ error: { code: 'not_found', message: 'Không tìm thấy bài.' } }, 404);
      const dream = ctx.modules.get<DreamApi>('dream');
      if (!dream?.analyzeLinks) return c.json(bad('Cần bật module Dream 100 để tải và phân tích video.'), 400);
      try {
        const r = dream.analyzeLinks([post.url]);
        if (r.queued) ctx.db.prepare('UPDATE experts_posts SET sent_to_dream = 1 WHERE id = ?').run(post.id);
        return c.json({ queued: r.queued, reason: r.skipped[0]?.reason ?? null });
      } catch (e) {
        return c.json(bad((e as Error).message.slice(0, 200)), 400);
      }
    });

    app.get('/reports', (c) => c.json({ items: listReports(ctx) }));
    app.get('/reports/:day', (c) => {
      const r = getReport(ctx, c.req.param('day'));
      return r ? c.json(reportDto(r)) : c.json({ error: { code: 'not_found', message: 'Chưa có báo cáo ngày này.' } }, 404);
    });
    app.post('/reports/:day/rerun', async (c) => {
      const day = c.req.param('day');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !getRun(ctx, day)) return c.json(bad('Ngày này chưa có lượt quét.'), 400);
      if (jobs.has(ctx.id)) return c.json(bad('Đang có lượt chạy, chờ xong đã.'), 409);
      const p = runReport(ctx, day).then(() => undefined).catch((err) => ctx.log.error({ err }, 'experts: viết lại báo cáo lỗi'));
      jobs.set(ctx.id, p.finally(() => jobs.delete(ctx.id)));
      return c.json({ started: true }, 202);
    });

    app.get('/runs', (c) => c.json({ items: listRuns(ctx) as RunRow[] }));
    app.post('/scan/run', (c) => {
      const r = startJob(ctx, 'manual');
      return c.json(r, r.started ? 202 : 409);
    });
  },

  start(ctx) {
    const n = markInterruptedRuns(ctx);
    if (n) ctx.log.warn({ n }, 'experts: lượt quét bị gián đoạn');
    ctx.db.prepare("UPDATE experts_reports SET status = 'failed', reason = 'Bị gián đoạn.' WHERE status = 'running'").run();
    const tick = () => { try { scanTick(ctx); } catch (err) { ctx.log.error({ err }, 'experts: lịch quét lỗi'); } };
    tick();
    ctx.schedule.every('scan', SCAN_CHECK_MS, tick);
  },

  async stop(ctx) {
    stops.get(ctx.id)?.abort();
    await jobs.get(ctx.id);
  },

  agentContext({ scopes }, ctx) {
    if (!scopes.includes('experts.read')) return undefined;
    const r = latestReport(ctx);
    if (!r) return 'Theo dõi chuyên gia: chưa có báo cáo nào.';
    const lines = [`Theo dõi chuyên gia, báo cáo ${r.day}: ${r.title ?? ''}`];
    try {
      const data = JSON.parse(r.data_json ?? 'null') as { answer?: { chu_de?: { ten: string; y_tuong_video: string }[] } } | null;
      for (const t of data?.answer?.chu_de ?? []) lines.push(`- ${t.ten}: ${t.y_tuong_video}`.slice(0, 300));
    } catch { /* ignore */ }
    lines.push('Xem đầy đủ: /m/experts');
    return lines.join('\n').slice(0, 3000);
  },

  provides: (ctx) => ({
    /** The latest finished report (title and topics), for other modules. */
    latest: () => {
      const r = latestReport(ctx);
      return r ? reportDto(r) : null;
    },
  }),
});
