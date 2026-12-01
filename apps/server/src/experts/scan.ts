// Lượt quét hằng ngày. Mặc định tắt, chủ bật ở tab Cài đặt (hoặc bấm "Quét ngay").
//
//   mỗi tài khoản đang bật (3 cái một lúc): hỏi nguồn của nền tảng → ghi bài mới và số mới của bài đã biết →
//   một tài khoản lỗi không bao giờ làm dừng lượt: lỗi được giữ lại, lỗi 3 ngày liền thì chuyển 'error' (không quét nữa
//   cho tới khi chủ bấm bật lại)
//   → một nguồn không đi tiếp được (GitHub hết lượt, Treg chưa mở, hết ngân sách, hết số dư) chỉ dừng nguồn đó trong lượt
//     này, nền tảng khác chạy tiếp
//   → trung vị và tỉ lệ cho từng tài khoản (score.ts), tối đa 15 bài vượt trội mỗi ngày trên mọi tài khoản.
//
// Mỗi ngày địa phương một lượt (experts_runs.day); lượt thủ công trong ngày thay hàng cũ. Lượt còn 'running' do
// tắt máy đột ngột được đánh dấu 'interrupted' khi khởi động.
import type { Database } from 'better-sqlite3';
import type { ExpertRun } from '@aios/shared';
import { newId, PLATFORM_LABEL, type AccountRow, type Platform } from './people.js';
import { pickOutliers, scoreAccount, type ScoredPost } from './score.js';
import { readSettings } from './settings.js';
import { SourceSkipError, type ExpertPostIn, type ExpertSource } from './sources.js';

export interface ScanCtx {
  db: Database;
  log: (msg: string) => void;
}

export const CONCURRENCY = 3;
export const FAIL_DAYS_TO_ERROR = 3;
export const CATCH_UP_MIN = 6 * 60;
/** Bài cũ hơn mức này mà chưa từng vượt trội thì xoá khỏi bảng. */
export const KEEP_DAYS = 90;
export const TZ = 'Asia/Ho_Chi_Minh';

/** Ngày địa phương (YYYY-MM-DD) và số phút từ nửa đêm địa phương. */
export function localClock(ms: number, tz = TZ): { day: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Đến hạn: quá giờ hôm nay chưa đầy 6 tiếng (không qua nửa đêm) và hôm nay chưa có lượt. */
export function isScanDue(now: number, hour: number, hasRunToday: boolean): boolean {
  if (hasRunToday) return false;
  const { minutes } = localClock(now);
  return minutes >= hour * 60 && minutes < Math.min(24 * 60, hour * 60 + CATCH_UP_MIN);
}

// ── lượt quét ────────────────────────────────────────────────────────

export type RunStatus = ExpertRun['status'];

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

export const getRun = (ctx: Pick<ScanCtx, 'db'>, day: string): RunRow | undefined =>
  ctx.db.prepare('SELECT * FROM experts_runs WHERE day = ?').get(day) as RunRow | undefined;
export const listRuns = (ctx: Pick<ScanCtx, 'db'>, limit = 14): RunRow[] =>
  ctx.db.prepare('SELECT * FROM experts_runs ORDER BY day DESC LIMIT ?').all(limit) as RunRow[];

export function markInterruptedRuns(ctx: Pick<ScanCtx, 'db'>, now = Date.now()): number {
  return ctx.db.prepare("UPDATE experts_runs SET status = 'interrupted', finished_at = ? WHERE status = 'running'").run(now).changes;
}

// ── bài ──────────────────────────────────────────────────────────────

/** Thêm bài mới hoặc cập nhật số của bài đã biết. True khi là bài mới. */
export function upsertPost(ctx: Pick<ScanCtx, 'db'>, account: AccountRow, p: ExpertPostIn, now: number): boolean {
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

/** Chấm mọi tài khoản X và Reddit; trả về id các bài vượt trội được chọn hôm nay. */
export function scoreAll(ctx: Pick<ScanCtx, 'db'>, day: string, threshold: number, now: number): string[] {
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

// ── chạy một lượt ────────────────────────────────────────────────────

export interface ScanOptions {
  sources: Partial<Record<Platform, ExpertSource>>;
  trigger: 'schedule' | 'manual';
  /** nền tảng đọc qua Treg trong lượt này (chung ngân sách: một nền tảng hết thì các nền tảng kia cũng dừng) */
  tregPlatforms: Platform[];
  /** ngưỡng vượt trội (mặc định lấy từ cài đặt) */
  threshold?: number;
  signal?: AbortSignal;
  now?: () => number;
  /** số tài khoản đọc một lúc (mặc định CONCURRENCY) */
  concurrency?: number;
}

export interface ScanResult {
  run: RunRow;
  outliers: string[];
}

export async function runScan(ctx: ScanCtx, day: string, o: ScanOptions): Promise<ScanResult> {
  const now = o.now ?? Date.now;
  const threshold = o.threshold ?? readSettings(ctx).outlierRatio;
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
    const src = o.sources[a.platform];
    if (stopped.has(a.platform) || !src) { skipped++; if (!src) log(`${label}: chưa có nguồn đọc.`); return; }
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
      const err = e as Error & { costUsd?: number };
      if (err.costUsd) cost += err.costUsd;
      if (e instanceof SourceSkipError) {
        skipped++;
        partial = true;
        if (e.treg === 'budget') budgetHit = true;
        if (e.stopPlatform) {
          if (e.treg) stopTreg(e.message);
          else stopped.set(a.platform, e.message);
          log(`${PLATFORM_LABEL[a.platform]}: dừng trong lượt này. ${e.message}`);
        }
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

  // hồ nhỏ: CONCURRENCY tài khoản một lúc
  const queue = [...accounts];
  await Promise.all(Array.from({ length: Math.min(o.concurrency ?? CONCURRENCY, queue.length) }, async () => {
    for (let a = queue.shift(); a; a = queue.shift()) await one(a);
  }));

  const t = now();
  const outliers = o.signal?.aborted ? [] : scoreAll(ctx, day, threshold, t);
  ctx.db.prepare('DELETE FROM experts_posts WHERE outlier_day IS NULL AND COALESCE(posted_at, first_seen) < ?').run(t - KEEP_DAYS * 86_400_000);
  if (unknownCost) log(`${unknownCost} lượt Treg không báo chi phí: đã tính bằng số giữ trước.`);

  const status: RunStatus = o.signal?.aborted ? 'interrupted' : accounts.length && failed === accounts.length ? 'failed' : budgetHit ? 'budget' : partial ? 'partial' : 'ok';
  ctx.db
    .prepare(
      `UPDATE experts_runs SET status = ?, accounts = ?, scanned = ?, failed = ?, skipped = ?, new_posts = ?, outliers = ?, cost_usd = ?, log = ?, finished_at = ?
       WHERE day = ?`,
    )
    .run(status, accounts.length, scanned, failed, skipped, newPosts, outliers.length, Math.round(cost * 1e6) / 1e6, lines.join('\n').slice(0, 20_000), t, day);
  return { run: getRun(ctx, day)!, outliers };
}
