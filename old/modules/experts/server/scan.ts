// The daily scan. Off until the owner turns it on; Treg (X, and Reddit when chosen) also needs a monthly budget.
//
//   for each active account (3 at a time): ask its platform's source for the latest posts → record new posts and the
//   new numbers of known ones → one failing account never stops the run: its error is kept, and after 3 failing days
//   in a row it is set to 'error' (no longer scanned until the owner turns it back on)
//   → a source that cannot go on (GitHub rate limit, Treg not allowed, budget or cap reached, no balance) stops for
//     the rest of the run, other platforms go on, and the owner is told
//   → per account median and ratios (score.ts), at most 15 outliers a day across accounts.
//
// One run per local day (experts_runs.day); a manual run the same day takes the row over. A run left 'running' by a
// crash is marked 'interrupted' at start.
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { BudgetError } from '../../_lib/collect/spend.js';
import { TREG_CONNECT_LINK, TregCallError } from '../../_lib/collect/treg.js';
import { newId, PLATFORM_LABEL, type AccountRow, type Platform } from './people.js';
import { pickOutliers, scoreAccount, type ScoredPost } from './score.js';
import { SourceSkipError, type ExpertPost, type ExpertSource } from './sources.js';

export type ScanCtx = Pick<ModuleContext, 'db' | 'settings' | 'log' | 'attention' | 'events'>;

export const CONCURRENCY = 3;
export const FAIL_DAYS_TO_ERROR = 3;
export const CATCH_UP_MIN = 6 * 60;
/** Posts older than this that were never outliers are dropped from the table. */
export const KEEP_DAYS = 90;
export const TZ = 'Asia/Ho_Chi_Minh';

// ── settings ──────────────────────────────────────────────────────────

export interface ExpertsSettings {
  enabled: boolean;
  hour: number;
  threshold: number;
  tregBudgetUsd: number;
  reddit: 'treg' | 'rss';
}

const numSetting = (ctx: Pick<ModuleContext, 'settings'>, key: string, fallback: number, min: number, max: number): number => {
  const v = Number(ctx.settings.get(key, fallback));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

export function readSettings(ctx: Pick<ModuleContext, 'settings'>): ExpertsSettings {
  const enabled = ctx.settings.get<unknown>('scan_enabled', false);
  return {
    enabled: enabled === true || enabled === 'true',
    hour: Math.round(numSetting(ctx, 'scan_hour', 7, 0, 23)),
    threshold: numSetting(ctx, 'outlier_ratio', 3, 1.5, 50),
    tregBudgetUsd: numSetting(ctx, 'treg_budget_usd', 0, 0, 10_000),
    reddit: ctx.settings.get<unknown>('source_reddit', 'treg') === 'rss' ? 'rss' : 'treg',
  };
}

/** Local day (YYYY-MM-DD) and minutes since local midnight. */
export function localClock(ms: number, tz = TZ): { day: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Due: past today's hour by less than 6 hours (never past midnight), and today has no run yet. */
export function isScanDue(now: number, hour: number, hasRunToday: boolean): boolean {
  if (hasRunToday) return false;
  const { minutes } = localClock(now);
  return minutes >= hour * 60 && minutes < Math.min(24 * 60, hour * 60 + CATCH_UP_MIN);
}

// ── runs ──────────────────────────────────────────────────────────────

export type RunStatus = 'running' | 'ok' | 'partial' | 'budget' | 'failed' | 'interrupted';

export interface RunRow {
  day: string;
  trigger: 'schedule' | 'manual';
  status: RunStatus;
  accounts: number;
  scanned: number;
  failed: number;
  skipped: number;
  new_posts: number;
  outliers: number;
  cost_usd: number;
  log: string | null;
  started_at: number;
  finished_at: number | null;
}

export const getRun = (ctx: Pick<ModuleContext, 'db'>, day: string): RunRow | undefined =>
  ctx.db.prepare('SELECT * FROM experts_runs WHERE day = ?').get(day) as RunRow | undefined;
export const listRuns = (ctx: Pick<ModuleContext, 'db'>, limit = 14): RunRow[] =>
  ctx.db.prepare('SELECT * FROM experts_runs ORDER BY day DESC LIMIT ?').all(limit) as RunRow[];

export function markInterruptedRuns(ctx: Pick<ModuleContext, 'db'>, now = Date.now()): number {
  return ctx.db.prepare("UPDATE experts_runs SET status = 'interrupted', finished_at = ? WHERE status = 'running'").run(now).changes;
}

// ── posts ─────────────────────────────────────────────────────────────

/** Insert a new post or refresh the numbers of a known one. True when it was new. */
export function upsertPost(ctx: Pick<ModuleContext, 'db'>, account: AccountRow, p: ExpertPost, now: number): boolean {
  const existing = ctx.db.prepare('SELECT id FROM experts_posts WHERE account_id = ? AND native_id = ?').get(account.id, p.nativeId) as { id: string } | undefined;
  const metrics = Object.keys(p.metrics).length ? JSON.stringify(p.metrics) : null;
  if (existing) {
    ctx.db
      .prepare(
        `UPDATE experts_posts SET engagement = COALESCE(?, engagement), metrics_json = COALESCE(?, metrics_json), captured_at = ?,
           title = COALESCE(title, ?), text = COALESCE(text, ?), posted_at = COALESCE(posted_at, ?) WHERE id = ?`,
      )
      .run(p.engagement, metrics, now, p.title, p.text, p.postedAt, existing.id);
    return false;
  }
  ctx.db
    .prepare(
      `INSERT INTO experts_posts (id, account_id, person_id, platform, native_id, kind, url, title, text, ref, posted_at, engagement, metrics_json, captured_at, first_seen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(newId('epo'), account.id, account.person_id, account.platform, p.nativeId, p.kind, p.url, p.title, p.text, p.ref, p.postedAt, p.engagement, metrics, now, now);
  return true;
}

/** Score every X and Reddit account; returns the day's picked outlier post ids. */
export function scoreAll(ctx: Pick<ModuleContext, 'db'>, day: string, threshold: number, now: number): string[] {
  const accounts = ctx.db.prepare("SELECT * FROM experts_accounts WHERE platform IN ('x','reddit')").all() as AccountRow[];
  const candidates: { id: string; ratio: number | null }[] = [];
  const setRatio = ctx.db.prepare('UPDATE experts_posts SET ratio = ? WHERE id = ?');
  for (const a of accounts) {
    const rows = ctx.db
      .prepare("SELECT id, posted_at, engagement, outlier_day FROM experts_posts WHERE account_id = ? AND kind = 'post' ORDER BY posted_at DESC LIMIT 200")
      .all(a.id) as { id: string; posted_at: number | null; engagement: number | null; outlier_day: string | null }[];
    const posts: ScoredPost[] = rows.map((r) => ({ id: r.id, postedAt: r.posted_at, engagement: r.engagement, picked: r.outlier_day !== null }));
    const { median, scores } = scoreAccount(posts, now, threshold);
    ctx.db.prepare('UPDATE experts_accounts SET median = ? WHERE id = ?').run(median, a.id);
    for (const s of scores) {
      setRatio.run(s.ratio, s.id);
      if (s.candidate) candidates.push({ id: s.id, ratio: s.ratio });
    }
  }
  const picked = pickOutliers(candidates);
  const mark = ctx.db.prepare('UPDATE experts_posts SET outlier_day = ? WHERE id = ? AND outlier_day IS NULL');
  for (const p of picked) mark.run(day, p.id);
  return picked.map((p) => p.id);
}

// ── the run ───────────────────────────────────────────────────────────

export interface ScanOptions {
  sources: Partial<Record<Platform, ExpertSource>>;
  trigger: 'schedule' | 'manual';
  /** platforms read through Treg this run (their budget and caps are shared) */
  tregPlatforms: Platform[];
  signal?: AbortSignal;
  now?: () => number;
  /** accounts read at a time (default CONCURRENCY) */
  concurrency?: number;
}

export interface ScanResult {
  run: RunRow;
  outliers: string[];
}

export async function runScan(ctx: ScanCtx, day: string, o: ScanOptions): Promise<ScanResult> {
  const now = o.now ?? Date.now;
  const s = readSettings(ctx);
  const started = now();
  const lines: string[] = [];
  const log = (line: string) => lines.push(line);
  ctx.db.prepare('DELETE FROM experts_runs WHERE day = ?').run(day);
  ctx.db.prepare("INSERT INTO experts_runs (day, trigger, status, started_at) VALUES (?, ?, 'running', ?)").run(day, o.trigger, started);

  const accounts = ctx.db.prepare("SELECT * FROM experts_accounts WHERE status = 'active' ORDER BY platform, handle").all() as AccountRow[];
  const stopped = new Map<Platform, string>();
  let scanned = 0, failed = 0, skipped = 0, newPosts = 0, cost = 0, unknownCost = 0;
  let budgetHit = false, partial = false;
  const stopTreg = (reason: string) => { for (const p of o.tregPlatforms) if (!stopped.has(p)) stopped.set(p, reason); };

  const one = async (a: AccountRow): Promise<void> => {
    const label = `${PLATFORM_LABEL[a.platform]} ${a.handle}`;
    if (o.signal?.aborted) { skipped++; return; }
    const stop = stopped.get(a.platform);
    const src = o.sources[a.platform];
    if (stop || !src) { skipped++; if (!src) log(`${label}: chưa có nguồn đọc.`); return; }
    try {
      const r = await src.fetch(a, o.signal);
      cost += r.costUsd;
      if (r.costUnknown) unknownCost++;
      const t = now();
      let fresh = 0;
      ctx.db.transaction(() => { for (const p of r.posts) if (upsertPost(ctx, a, p, t)) fresh++; })();
      newPosts += fresh;
      scanned++;
      ctx.db
        .prepare('UPDATE experts_accounts SET source = ?, last_error = NULL, fail_days = 0, last_scan_at = ?, last_scan_day = ? WHERE id = ?')
        .run(r.source, t, day, a.id);
      log(`${label}: ${r.posts.length} bài, ${fresh} bài mới.${r.note ? ` ${r.note}` : ''}`);
    } catch (e) {
      const err = e as Error & { charge?: { chargedUsd: number; known: boolean } | null };
      if (err.charge) { cost += err.charge.chargedUsd; if (!err.charge.known) unknownCost++; }
      if (e instanceof SourceSkipError) {
        skipped++;
        if (e.stopPlatform) {
          if (o.tregPlatforms.includes(a.platform) && e.link) stopTreg(e.message);
          else stopped.set(a.platform, e.message);
          partial = true;
          log(`${PLATFORM_LABEL[a.platform]}: dừng trong lượt này. ${e.message}`);
          ctx.attention.raise({ key: `experts:${a.platform}`, title: `Theo dõi chuyên gia: chưa đọc được ${PLATFORM_LABEL[a.platform]}`, detail: e.message, link: e.link ?? '/m/experts', severity: 'warn' });
        }
        return;
      }
      if (e instanceof BudgetError) {
        skipped++; budgetHit = true;
        stopTreg(e.message);
        log(`Treg: ${e.message}`);
        ctx.attention.raise({ key: 'experts:treg', title: 'Theo dõi chuyên gia: hết ngân sách Treg', detail: e.message, link: '/m/experts', severity: 'warn' });
        return;
      }
      if (e instanceof TregCallError && e.stop) {
        skipped++; partial = true;
        stopTreg(e.message);
        log(`Treg: ${e.message}`);
        ctx.attention.raise({ key: 'experts:treg', title: 'Theo dõi chuyên gia: Treg từ chối', detail: e.message, link: TREG_CONNECT_LINK, severity: 'warn' });
        return;
      }
      failed++;
      const msg = (err.message || 'lỗi không xác định').replace(/https?:\/\/\S+/g, '[url]').slice(0, 200);
      const sameDay = a.last_fail_day === day;
      const days = sameDay ? a.fail_days : a.fail_days + 1;
      ctx.db
        .prepare('UPDATE experts_accounts SET last_error = ?, fail_days = ?, last_fail_day = ?, last_scan_at = ?, status = ? WHERE id = ?')
        .run(msg, days, day, now(), days >= FAIL_DAYS_TO_ERROR ? 'error' : a.status, a.id);
      log(`${label}: lỗi. ${msg}`);
    }
  };

  // a small pool: CONCURRENCY accounts at a time
  const queue = [...accounts];
  await Promise.all(Array.from({ length: Math.min(o.concurrency ?? CONCURRENCY, queue.length) }, async () => {
    for (let a = queue.shift(); a; a = queue.shift()) await one(a);
  }));

  const t = now();
  const outliers = o.signal?.aborted ? [] : scoreAll(ctx, day, s.threshold, t);
  ctx.db.prepare('DELETE FROM experts_posts WHERE outlier_day IS NULL AND COALESCE(posted_at, first_seen) < ?').run(t - KEEP_DAYS * 86_400_000);
  if (!budgetHit && !stopped.size) { ctx.attention.resolve('experts:treg'); for (const p of ['github', 'reddit', 'x']) ctx.attention.resolve(`experts:${p}`); }
  if (unknownCost) log(`${unknownCost} lượt Treg không báo chi phí: đã tính bằng số giữ trước.`);

  const status: RunStatus = o.signal?.aborted ? 'interrupted' : accounts.length && failed === accounts.length ? 'failed' : budgetHit ? 'budget' : partial ? 'partial' : 'ok';
  ctx.db
    .prepare(
      `UPDATE experts_runs SET status = ?, accounts = ?, scanned = ?, failed = ?, skipped = ?, new_posts = ?, outliers = ?, cost_usd = ?, log = ?, finished_at = ?
       WHERE day = ?`,
    )
    .run(status, accounts.length, scanned, failed, skipped, newPosts, outliers.length, Math.round(cost * 1e6) / 1e6, lines.join('\n').slice(0, 20_000), t, day);
  ctx.events.emit('scan', { day, status });
  return { run: getRun(ctx, day)!, outliers };
}
