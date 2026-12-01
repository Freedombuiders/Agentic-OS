// The daily channel scan (T16). Off until the owner turns it on; paid sources also need a monthly budget.
//
//   for each active channel (3 at a time): ask its source for the latest videos → record new videos and the numbers
//   of old ones, by age (dream_tracked + dream_metrics) → one failing channel never stops the run: its error is kept
//   and after 3 failing days in a row it is set to 'error' (no longer scanned until the owner turns it back on)
//   → when a paid source's monthly budget would be passed (or Treg refuses: cap reached, no balance, token refused), that
//     source stops for the rest of the run (its remaining channels skipped), other sources go on, and the owner is told
//   → medians per age group, ratios, at most 10 outliers a day → each outlier is queued in D1's analysis pipeline
//     (download, measure, label, note; tmp dir always removed), then D2 matches it to a formula.
//
// One run per day: dream_runs.day is UNIQUE. A run left 'running' by a crash is marked 'interrupted' at start and the
// same day's row is taken over by the next run. Titles and captions from the network are stored for display only and
// never reach a prompt (the analysis labels from subtitles wrapped as untrusted, see label.ts).
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { BudgetError, providerName, type Charge } from '../../_lib/collect/spend.js';
import { TREG_CONNECT_LINK, TregCallError } from '../../_lib/collect/treg.js';
import { TREG_PLATFORMS, type TregPlatform } from '../../_lib/collect/treg-source.js';
import { pickSource, SourceUnavailableError, type ChannelPlatform, type ChannelSource, type ChannelVideo } from '../../_lib/collect/source.js';
import { ChannelError, getChannel, listChannels, newId, type ChannelRow } from './channels.js';
import {
  ageBucket,
  ageHours,
  BUCKET_LABEL,
  channelMedians,
  engagementScore,
  DEFAULT_THRESHOLD,
  headlineMedian,
  MAX_OUTLIERS_PER_DAY,
  MIN_OUTLIER_VIEWS,
  pickOutliers,
  scoreChannel,
  type AgeBucket,
  type Medians,
  type Score,
  type TrackedVideo,
} from './outliers.js';

export type ScanCtx = Pick<ModuleContext, 'db' | 'brain' | 'settings' | 'log' | 'attention' | 'events' | 'integrations'>;

/** First scan of a channel: this many videos (also gives the first medians). */
export const FIRST_SCAN_LIMIT = 10;
/** First scan through a free source (RSS gives 15, yt-dlp up to 30): enough videos for medians on day one. */
export const FREE_FIRST_SCAN_LIMIT = 30;
/** Later scans: the newest few plus every video under 10 days, so each gets a reading in the 2–4 and 4–10 day groups. */
export const LATER_SCAN_BASE = 3;
export const REFRESH_AGE_H = 240;
export const MAX_SCAN_LIMIT = 15;
export const FAIL_DAYS_TO_ERROR = 3;
export const CONCURRENCY = 3;
export const CATCH_UP_MIN = 6 * 60;

// ── settings ──────────────────────────────────────────────────────────

/** Where each platform is read from. The owner picks per platform; nothing falls back from one paid source to another. */
export interface ScanSources {
  /** ytdlp: free, yt-dlp on this machine (modules/_lib/collect/ytdlp-source.ts) */
  tiktok: 'ytdlp' | 'apify' | 'treg';
  instagram: 'apify' | 'treg';
  youtube: 'rss' | 'treg';
}

export const DEFAULT_SOURCES: ScanSources = { tiktok: 'ytdlp', instagram: 'apify', youtube: 'rss' };

/** The choices per platform (settings, the scan panel, PUT /scan/settings). */
export const SOURCE_OPTIONS: { [K in keyof ScanSources]: readonly ScanSources[K][] } = {
  tiktok: ['ytdlp', 'apify', 'treg'],
  instagram: ['apify', 'treg'],
  youtube: ['rss', 'treg'],
};

export interface ScanSettings {
  enabled: boolean;
  /** monthly Apify budget of Dream 100, USD; 0 = Apify not used */
  budgetUsd: number;
  /** held before each Apify run, and the most Apify is asked to charge for it */
  reserveUsd: number;
  /** monthly Treg budget of Dream 100, USD; 0 = Treg not used (the owner's caps in Kết nối › Treg apply too) */
  tregBudgetUsd: number;
  sources: ScanSources;
  threshold: number;
  /** picked only from this many views (Douyin: engagement points) */
  minViews: number;
  /** picked only from this engagement rate, %; 0 = off */
  minEngagementPct: number;
  /** at most this many videos picked for analysis per day */
  maxPerDay: number;
  hour: number;
  timezone: string;
}

const numSetting = (ctx: Pick<ModuleContext, 'settings'>, key: string, fallback: number, min: number, max: number): number => {
  const v = Number(ctx.settings.get(key, fallback));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

export function safeTimezone(tz: unknown): string {
  const t = typeof tz === 'string' && tz.trim() ? tz.trim() : 'Asia/Ho_Chi_Minh';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: t });
    return t;
  } catch {
    return 'Asia/Ho_Chi_Minh';
  }
}

export function scanSources(ctx: Pick<ModuleContext, 'settings'>): ScanSources {
  const pick = <K extends keyof ScanSources>(k: K, allowed: readonly ScanSources[K][]): ScanSources[K] => {
    const v = ctx.settings.get<unknown>(`source_${k}`, DEFAULT_SOURCES[k]);
    return (allowed as readonly unknown[]).includes(v) ? (v as ScanSources[K]) : DEFAULT_SOURCES[k];
  };
  return { tiktok: pick('tiktok', SOURCE_OPTIONS.tiktok), instagram: pick('instagram', SOURCE_OPTIONS.instagram), youtube: pick('youtube', SOURCE_OPTIONS.youtube) };
}

/** Platforms the owner set to Treg. */
export function tregPlatforms(sources: ScanSources): TregPlatform[] {
  return TREG_PLATFORMS.filter((p) => sources[p] === 'treg');
}

export function scanSettings(ctx: Pick<ModuleContext, 'settings'>): ScanSettings {
  const enabled = ctx.settings.get<unknown>('scan_enabled', false);
  return {
    enabled: enabled === true || enabled === 'true',
    budgetUsd: numSetting(ctx, 'apify_budget_usd', 0, 0, 10_000),
    reserveUsd: numSetting(ctx, 'apify_reserve_usd', 0.5, 0.01, 100),
    tregBudgetUsd: numSetting(ctx, 'treg_budget_usd', 0, 0, 10_000),
    sources: scanSources(ctx),
    threshold: numSetting(ctx, 'outlier_ratio', DEFAULT_THRESHOLD, 1.5, 50),
    minViews: Math.round(numSetting(ctx, 'min_views', MIN_OUTLIER_VIEWS, 0, 100_000_000)),
    minEngagementPct: numSetting(ctx, 'min_engagement_pct', 0, 0, 100),
    maxPerDay: Math.round(numSetting(ctx, 'max_outliers_per_day', MAX_OUTLIERS_PER_DAY, 1, 50)),
    hour: Math.round(numSetting(ctx, 'scan_hour', 6, 0, 23)),
    timezone: safeTimezone(ctx.settings.get('scan_timezone', 'Asia/Ho_Chi_Minh')),
  };
}

/** Local day (YYYY-MM-DD) and minutes since local midnight. */
export function localClock(ms: number, tz: string): { day: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Due: past today's hour by less than 6 hours (never past midnight), and today has no run yet. */
export function isScanDue(now: number, hour: number, tz: string, hasRunToday: boolean): boolean {
  if (hasRunToday) return false;
  const { minutes } = localClock(now, tz);
  return minutes >= hour * 60 && minutes < Math.min(24 * 60, hour * 60 + CATCH_UP_MIN);
}

/** Stored Apify tokens (Kết nối › Apify), in rotation order. */
export function apifyTokens(ctx: Pick<ModuleContext, 'integrations'>): string[] {
  let v: Record<string, string> | null = null;
  try {
    v = ctx.integrations.values('apify');
  } catch {
    v = null;
  }
  return [...new Set(['api_token', 'api_token_2', 'api_token_3'].map((k) => (v?.[k] ?? '').trim()).filter(Boolean))];
}

// ── runs ──────────────────────────────────────────────────────────────

export type RunStatus = 'running' | 'ok' | 'partial' | 'budget' | 'failed' | 'interrupted';

export interface RunRow {
  id: number;
  day: string;
  trigger: 'schedule' | 'manual';
  status: RunStatus;
  channels: number;
  scanned: number;
  failed: number;
  skipped: number;
  new_videos: number;
  outliers: number;
  cost_usd: number;
  cost_unknown: number;
  log: string | null;
  started_at: number;
  finished_at: number | null;
}

export const getRun = (ctx: Pick<ModuleContext, 'db'>, day: string): RunRow | undefined =>
  ctx.db.prepare('SELECT * FROM dream_runs WHERE day = ?').get(day) as RunRow | undefined;

export const listRuns = (ctx: Pick<ModuleContext, 'db'>, limit = 14): RunRow[] =>
  ctx.db.prepare('SELECT * FROM dream_runs ORDER BY day DESC LIMIT ?').all(limit) as RunRow[];

/** Runs a crash left 'running' become 'interrupted' (the same day may run again). */
export function markInterruptedRuns(ctx: Pick<ModuleContext, 'db'>, now = Date.now()): number {
  return ctx.db.prepare("UPDATE dream_runs SET status = 'interrupted', finished_at = ?, log = COALESCE(log || char(10), '') || 'Máy tắt giữa chừng: lượt quét dừng ở đây.' WHERE status = 'running'").run(now).changes;
}

/** Claim today's row: a new one, or an interrupted one. Null when the day already ran (or is running). */
function claimRun(ctx: Pick<ModuleContext, 'db'>, day: string, trigger: 'schedule' | 'manual', now: number): RunRow | null {
  const ins = ctx.db.prepare("INSERT INTO dream_runs (day, trigger, status, started_at) VALUES (?, ?, 'running', ?) ON CONFLICT(day) DO NOTHING").run(day, trigger, now);
  if (ins.changes) return getRun(ctx, day)!;
  const again = ctx.db
    .prepare("UPDATE dream_runs SET status = 'running', trigger = ?, started_at = ?, finished_at = NULL, log = COALESCE(log || char(10), '') || 'Chạy lại (lượt trước bị gián đoạn hoặc lỗi).' WHERE day = ? AND (status = 'interrupted' OR (status = 'failed' AND ? = 'manual'))")
    .run(trigger, now, day, trigger);
  return again.changes ? getRun(ctx, day)! : null;
}

// ── recording what a source returned ─────────────────────────────────

interface TrackedRow {
  id: string;
  channel_id: string;
  native_id: string;
  url: string;
  title: string | null;
  posted_at: number | null;
  duration_s: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  captured_at: number | null;
  age_h: number | null;
  ratio: number | null;
  median_views: number | null;
  age_bucket: string | null;
  picked_day: string | null;
  analysis_id: string | null;
  first_seen_at: number;
}

export type { TrackedRow };

/** Store the videos a source returned: new rows, latest numbers, and the reading of the video's current age group. */
export function recordVideos(ctx: Pick<ModuleContext, 'db'>, channelId: string, videos: readonly ChannelVideo[], capturedAt: number): { added: number; updated: number } {
  let added = 0;
  let updated = 0;
  const get = ctx.db.prepare('SELECT id FROM dream_tracked WHERE channel_id = ? AND native_id = ?');
  const ins = ctx.db.prepare(`INSERT INTO dream_tracked (id, channel_id, native_id, url, title, posted_at, duration_s, views, likes, comments, shares, saves, captured_at, age_h, first_seen_at, thumbnail)
                              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  // an approximate time ("10 days ago") never replaces one already stored: the first reading was the closest
  const upd = ctx.db.prepare(`UPDATE dream_tracked SET url = ?, title = COALESCE(?, title),
                              posted_at = CASE WHEN ? = 1 AND posted_at IS NOT NULL THEN posted_at ELSE COALESCE(?, posted_at) END, duration_s = COALESCE(?, duration_s),
                              views = ?, likes = ?, comments = ?, shares = ?, saves = ?, captured_at = ?, thumbnail = COALESCE(?, thumbnail) WHERE id = ?`);
  const ageOf = ctx.db.prepare('SELECT posted_at FROM dream_tracked WHERE id = ?');
  const setAge = ctx.db.prepare('UPDATE dream_tracked SET age_h = ? WHERE id = ?');
  const reading = ctx.db.prepare(`INSERT INTO dream_metrics (video_id, age_bucket, captured_at, age_h, views, likes, comments, shares, saves) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                                  ON CONFLICT(video_id, age_bucket) DO UPDATE SET captured_at = excluded.captured_at, age_h = excluded.age_h, views = excluded.views,
                                  likes = excluded.likes, comments = excluded.comments, shares = excluded.shares, saves = excluded.saves`);
  ctx.db.transaction(() => {
    for (const v of videos) {
      // every provider's link is shown as a link and handed to a bot: https only, nothing else is stored
      if (!v.nativeId || !v.url || !/^https:\/\/[^\s"'<>]+$/.test(v.url)) continue;
      const title = v.title ? v.title.replace(/\s+/g, ' ').trim().slice(0, 200) : null;
      const row = get.get(channelId, v.nativeId) as { id: string } | undefined;
      const id = row?.id ?? newId('tv');
      let age = ageHours(v.postedAt, capturedAt);
      if (row) {
        upd.run(v.url, title, v.postedApprox ? 1 : 0, v.postedAt, v.durationS, v.views, v.likes, v.comments, v.shares, v.saves, capturedAt, v.thumbnail ?? null, id);
        age = ageHours((ageOf.get(id) as { posted_at: number | null }).posted_at, capturedAt);
        setAge.run(age, id);
        updated++;
      } else {
        ins.run(id, channelId, v.nativeId, v.url, title, v.postedAt, v.durationS, v.views, v.likes, v.comments, v.shares, v.saves, capturedAt, age, capturedAt, v.thumbnail ?? null);
        added++;
      }
      const b = ageBucket(age);
      if (b && age !== null) reading.run(id, b, capturedAt, age, v.views, v.likes, v.comments, v.shares, v.saves);
    }
  })();
  return { added, updated };
}

/** How many videos to ask for: 10 the first time, then the newest 3 plus every video still under 10 days old. */
export function scanLimit(ctx: Pick<ModuleContext, 'db'>, ch: Pick<ChannelRow, 'id' | 'last_scan_at'>, now: number, paid = true): number {
  if (!ch.last_scan_at) return paid ? FIRST_SCAN_LIMIT : FREE_FIRST_SCAN_LIMIT;
  const young = (ctx.db.prepare('SELECT COUNT(*) AS n FROM dream_tracked WHERE channel_id = ? AND posted_at IS NOT NULL AND posted_at >= ?').get(ch.id, now - REFRESH_AGE_H * 3_600_000) as { n: number }).n;
  return Math.min(MAX_SCAN_LIMIT, LATER_SCAN_BASE + young);
}

export function trackedOf(ctx: Pick<ModuleContext, 'db'>, channelId: string, freshSince: number): TrackedVideo[] {
  const rows = ctx.db.prepare('SELECT * FROM dream_tracked WHERE channel_id = ?').all(channelId) as TrackedRow[];
  // Douyin never gives views: its videos are compared on weighted engagement instead (engagementScore)
  const byEngagement = (ctx.db.prepare('SELECT platform FROM dream_channels WHERE id = ?').get(channelId) as { platform: string } | undefined)?.platform === 'douyin';
  const metric = (m: { views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null }) => (byEngagement ? engagementScore(m) : m.views);
  const readings = ctx.db
    .prepare('SELECT m.video_id, m.age_bucket, m.views, m.likes, m.comments, m.shares, m.saves FROM dream_metrics m JOIN dream_tracked t ON t.id = m.video_id WHERE t.channel_id = ?')
    .all(channelId) as { video_id: string; age_bucket: AgeBucket; views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null }[];
  const byVideo = new Map<string, { bucket: AgeBucket; views: number | null }[]>();
  for (const r of readings) byVideo.set(r.video_id, [...(byVideo.get(r.video_id) ?? []), { bucket: r.age_bucket, views: metric(r) }]);
  return rows.map((r) => ({
    id: r.id, channelId: r.channel_id, postedAt: r.posted_at, views: metric(r),
    engagementRate: !byEngagement && r.views ? ((r.likes ?? 0) + (r.comments ?? 0) + (r.shares ?? 0)) / r.views : null, ageH: r.age_h, readings: byVideo.get(r.id) ?? [],
    picked: Boolean(r.picked_day || r.analysis_id), fresh: (r.captured_at ?? 0) >= freshSince,
  }));
}

// ── one channel ──────────────────────────────────────────────────────

export interface ChannelScan {
  channelId: string;
  ok: boolean;
  source: string;
  added: number;
  updated: number;
  error: string | null;
  charge: Charge | null;
  /** no source can read it right now (no token, no source for the platform): not a failure of the channel */
  unavailable?: boolean;
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/https?:\/\/\S+/g, '[link]').slice(0, 300);

/** The source must not be called again in this run: its budget is spent, or Treg refuses every call (cap, balance, token). */
export const stopsSource = (e: unknown): e is BudgetError | TregCallError => e instanceof BudgetError || (e instanceof TregCallError && e.stop);

/** Ask the channel's source and record the result. Errors that stop the source are rethrown; others are returned. */
export async function scanChannel(ctx: Pick<ModuleContext, 'db'>, ch: ChannelRow, sources: readonly ChannelSource[], now: number, signal?: AbortSignal): Promise<ChannelScan> {
  const source = pickSource(sources, ch.platform as ChannelPlatform);
  try {
    const r = await source.listRecent({ platform: ch.platform as ChannelPlatform, url: ch.url, handle: ch.handle }, scanLimit(ctx, ch, now, source.paid), signal);
    const { added, updated } = recordVideos(ctx, ch.id, r.videos, now);
    return { channelId: ch.id, ok: true, source: source.id, added, updated, error: r.videos.length ? null : 'Nguồn không trả video nào.', charge: r.charge };
  } catch (e) {
    if (stopsSource(e)) throw e;
    const charge = (e as { charge?: Charge | null }).charge ?? null;
    return { channelId: ch.id, ok: false, source: source.id, added: 0, updated: 0, error: errorText(e), charge, unavailable: e instanceof SourceUnavailableError };
  }
}

/** Channel bookkeeping after its scan: errors counted once per day, 3 days in a row → 'error'. */
function settleChannel(ctx: Pick<ModuleContext, 'db'>, ch: ChannelRow, r: ChannelScan, day: string, now: number): 'ok' | 'failed' | 'to-error' {
  if (r.ok) {
    ctx.db.prepare('UPDATE dream_channels SET source = ?, last_error = ?, fail_days = 0, last_fail_day = NULL, last_scan_at = ?, last_scan_day = ? WHERE id = ?').run(r.source, r.error, now, day, ch.id);
    return 'ok';
  }
  const days = ch.last_fail_day === day ? ch.fail_days : ch.fail_days + 1;
  const toError = days >= FAIL_DAYS_TO_ERROR && ch.status === 'active';
  ctx.db
    .prepare('UPDATE dream_channels SET source = ?, last_error = ?, fail_days = ?, last_fail_day = ?, status = ? WHERE id = ?')
    .run(r.source, r.error, days, day, toError ? 'error' : ch.status, ch.id);
  return toError ? 'to-error' : 'failed';
}

// ── medians, outliers, notes ──────────────────────────────────────────

function scoreAndStore(ctx: Pick<ModuleContext, 'db'>, channelId: string, freshSince: number): { videos: TrackedVideo[]; scores: Score[]; medians: Medians } {
  const videos = trackedOf(ctx, channelId, freshSince);
  const medians = channelMedians(videos);
  const scores = scoreChannel(videos, medians);
  const head = headlineMedian(medians);
  ctx.db.prepare('UPDATE dream_channels SET median_views = ?, medians_json = ? WHERE id = ?').run(head?.median ?? null, JSON.stringify(medians), channelId);
  const upd = ctx.db.prepare('UPDATE dream_tracked SET ratio = ?, median_views = ?, age_bucket = ? WHERE id = ?');
  for (const s of scores) upd.run(s.ratio, s.median, s.bucket, s.videoId);
  return { videos, scores, medians };
}

/** Queue an outlier in D1's analysis pipeline (dream_videos, status queued). */
export function queueOutlier(ctx: Pick<ModuleContext, 'db'>, s: Score, day: string, now = Date.now()): string | null {
  const t = ctx.db.prepare('SELECT * FROM dream_tracked WHERE id = ?').get(s.videoId) as TrackedRow | undefined;
  const ch = t ? getChannel(ctx, t.channel_id) : undefined;
  if (!t || !ch) return null;
  const id = newId('vd');
  ctx.db.transaction(() => {
    ctx.db
      .prepare("INSERT INTO dream_videos (id, channel_id, url, folder_id, status, platform, native_id, title, views, likes, comments, captured_at, created_at, tracked_id, ratio, median_views) VALUES (?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, ch.id, t.url, ch.folder_id, ch.platform, t.native_id, t.title, t.views, t.likes, t.comments, t.captured_at, now, t.id, s.ratio, s.median);
    ctx.db.prepare('UPDATE dream_tracked SET picked_day = ?, analysis_id = ? WHERE id = ?').run(day, id, t.id);
  })();
  return id;
}

function patchChannelNote(ctx: Pick<ModuleContext, 'db' | 'brain' | 'log'>, channelId: string, now: number): void {
  const ch = getChannel(ctx, channelId);
  if (!ch?.note_path) return;
  try {
    const ref = { folderId: ch.folder_id, relPath: ch.note_path };
    const note = ctx.brain.notes.read(ref);
    if (!note) return;
    ctx.brain.notes.patch(ref, { trung_vi_xem: ch.median_views ?? undefined, lay_bang: ch.source ?? undefined, quet_luc: new Date(now).toISOString() }, { message: `Dream 100: quét kênh ${ch.handle}`, expectHash: note.hash });
  } catch (e) {
    ctx.log.warn({ channelId, err: (e as Error).message }, 'dream: không cập nhật được ghi chú kênh');
  }
}

// ── the run ───────────────────────────────────────────────────────────

export interface ScanResult {
  state: 'done' | 'already' | 'off';
  run: RunRow | null;
  /** analyses queued (dream_videos ids) */
  queued: string[];
}

export interface ScanOptions {
  sources: readonly ChannelSource[];
  trigger: 'schedule' | 'manual';
  now?: () => number;
  signal?: AbortSignal;
}

/** Run the day's scan once. Never throws for a channel; the run row says what happened. */
export async function runScan(ctx: ScanCtx, day: string, opts: ScanOptions): Promise<ScanResult> {
  const now = opts.now ?? Date.now;
  const started = now();
  const run = claimRun(ctx, day, opts.trigger, started);
  if (!run) return { state: 'already', run: getRun(ctx, day) ?? null, queued: [] };
  const settings = scanSettings(ctx);
  const log: string[] = [];
  const channels = listChannels(ctx).filter((c) => c.status === 'active');
  const counts = { scanned: 0, failed: 0, skipped: 0, newVideos: 0, cost: 0, unknown: 0 };
  /** sources stopped in this run, with why and how many channels they left unscanned */
  const stops = new Map<string, { error: BudgetError | TregCallError; skipped: number }>();
  const scannedIds: string[] = [];
  const toError: string[] = [];
  const needBudget = new Map<string, string[]>();
  let tregUnavailable: string | null = null;
  const budgetOf = (sourceId: string) => (sourceId === 'treg' ? settings.tregBudgetUsd : settings.budgetUsd);
  const queued: string[] = [];
  let status: RunStatus = 'ok';
  try {
    if (!channels.length) log.push('Chưa có kênh nào đang theo dõi.');
    let next = 0;
    const worker = async () => {
      for (;;) {
        const ch = channels[next++];
        if (!ch) return;
        if (opts.signal?.aborted) {
          counts.skipped++;
          continue;
        }
        const src = pickSource(opts.sources, ch.platform as ChannelPlatform);
        const stopped = stops.get(src.id);
        if (stopped) {
          counts.skipped++;
          stopped.skipped++;
          continue;
        }
        // a paid source with no budget set is not used at all (and the channel is not counted as failing)
        if (src.paid && budgetOf(src.id) <= 0) {
          counts.skipped++;
          needBudget.set(src.id, [...(needBudget.get(src.id) ?? []), ch.handle]);
          continue;
        }
        let r: ChannelScan;
        try {
          r = await scanChannel(ctx, ch, opts.sources, now(), opts.signal);
        } catch (e) {
          if (stopsSource(e)) {
            const s = stops.get(src.id);
            if (s) s.skipped++;
            else stops.set(src.id, { error: e, skipped: 1 });
            counts.skipped++;
            continue;
          }
          r = { channelId: ch.id, ok: false, source: '?', added: 0, updated: 0, error: errorText(e), charge: null };
        }
        if (r.charge) {
          counts.cost += r.charge.chargedUsd;
          if (!r.charge.known) counts.unknown++;
        }
        if (r.unavailable) {
          counts.skipped++;
          if (r.source === 'treg') tregUnavailable ??= r.error;
          ctx.db.prepare('UPDATE dream_channels SET source = ?, last_error = ? WHERE id = ?').run(r.source, r.error, ch.id);
          log.push(`${ch.handle}: ${r.error}`);
          continue;
        }
        const state = settleChannel(ctx, ch, r, day, now());
        if (r.ok) {
          counts.scanned++;
          counts.newVideos += r.added;
          scannedIds.push(ch.id);
        } else {
          counts.failed++;
          log.push(`${ch.handle}: ${r.error}`);
          if (state === 'to-error') toError.push(ch.handle);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, channels.length)) }, worker));

    // medians, ratios and outliers over the channels scanned in this run
    const allScores: Score[] = [];
    const flags = new Map<string, { picked: boolean; fresh: boolean }>();
    for (const id of scannedIds) {
      const s = scoreAndStore(ctx, id, started);
      allScores.push(...s.scores);
      for (const v of s.videos) flags.set(v.id, { picked: v.picked, fresh: v.fresh });
      patchChannelNote(ctx, id, now());
    }
    const pickedToday = (ctx.db.prepare('SELECT COUNT(*) AS n FROM dream_tracked WHERE picked_day = ?').get(day) as { n: number }).n;
    for (const s of pickOutliers(allScores, flags, { threshold: settings.threshold, minViews: settings.minViews, minEngagementPct: settings.minEngagementPct, max: settings.maxPerDay - pickedToday })) {
      const id = queueOutlier(ctx, s, day, now());
      if (id) queued.push(id);
    }

    for (const [sourceId, { error, skipped }] of stops) {
      const name = providerName(sourceId);
      if (error instanceof BudgetError) {
        status = 'budget';
        log.unshift(`${error.message} Dừng đọc qua ${name}: ${skipped} kênh chưa quét hôm nay.`);
        ctx.attention.raise({ key: sourceId === 'apify' ? 'dream:budget' : `dream:budget:${sourceId}`, title: `Dream 100 dừng quét vì hết ngân sách ${name}`, detail: error.message, link: '/m/dream', severity: 'warn' });
      } else {
        if (status !== 'budget') status = 'partial';
        log.unshift(`Treg từ chối: ${error.message} Dừng đọc qua Treg: ${skipped} kênh chưa quét hôm nay.`);
        ctx.attention.raise({ key: 'dream:treg', title: 'Dream 100 dừng đọc kênh qua Treg', detail: error.message, link: TREG_CONNECT_LINK, severity: 'warn' });
      }
    }
    if (!stops.size && counts.failed > 0 && counts.scanned === 0) status = 'failed';
    for (const [sourceId, handles] of needBudget) {
      const name = providerName(sourceId);
      log.push(`Chưa đặt ngân sách ${name} mỗi tháng nên chưa quét ${handles.length} kênh cần ${name}: ${handles.slice(0, 10).join(', ')}${handles.length > 10 ? '…' : ''}.`);
    }
    if (tregUnavailable) {
      // the owner chose Treg for a platform but did not allow Dream 100 in Kết nối › Treg: say so, never fall back
      ctx.attention.raise({ key: 'dream:treg', title: 'Dream 100 chưa được dùng Treg', detail: tregUnavailable, link: TREG_CONNECT_LINK, severity: 'warn' });
    }
    if (counts.unknown) log.push(`${counts.unknown} lượt chạy trả phí không báo chi phí: đã tính bằng số tiền giữ trước.`);
    if (toError.length) {
      log.push(`Lỗi ${FAIL_DAYS_TO_ERROR} ngày liền nên tạm ngừng quét: ${toError.join(', ')}.`);
      ctx.attention.raise({ key: 'dream:channel-error', title: `Dream 100: ${toError.length} kênh lỗi ${FAIL_DAYS_TO_ERROR} ngày liền`, detail: `Tạm ngừng quét ${toError.join(', ')}. Mở trang Kênh theo dõi để xem lỗi và bật lại.`, link: '/m/dream', severity: 'warn' });
    }
    if (queued.length) {
      ctx.attention.raise({ key: `dream:outliers:${day}`, title: `Dream 100: ${queued.length} video nổi bật hôm nay`, detail: 'Máy đang tải, đo và gắn nhãn từng video.', link: '/m/dream/videos', severity: 'info' });
    }
  } catch (e) {
    status = 'failed';
    log.push(`Lỗi không lường trước: ${errorText(e)}`);
    ctx.log.error({ err: e }, 'dream: lượt quét lỗi');
  } finally {
    ctx.db
      .prepare(`UPDATE dream_runs SET status = ?, channels = ?, scanned = ?, failed = ?, skipped = ?, new_videos = ?, outliers = ?, cost_usd = ?, cost_unknown = ?, log = ?, finished_at = ? WHERE id = ?`)
      .run(status, channels.length, counts.scanned, counts.failed, counts.skipped, counts.newVideos, queued.length, Math.round(counts.cost * 10_000) / 10_000, counts.unknown, [run.log, ...log].filter(Boolean).join('\n') || null, now(), run.id);
    ctx.events.emit('scan', { day, status });
  }
  return { state: 'done', run: getRun(ctx, day) ?? null, queued };
}

/** "Thử kênh này": scan one channel now, outside the daily run. Records the videos; does not count failure days. */
export async function testChannel(ctx: ScanCtx, channelId: string, sources: readonly ChannelSource[], now = Date.now()): Promise<ChannelScan & { videos: { title: string | null; url: string; views: number | null; ageH: number | null }[] }> {
  const ch = getChannel(ctx, channelId);
  if (!ch) throw new ChannelError('Không tìm thấy kênh.');
  let r: ChannelScan;
  try {
    r = await scanChannel(ctx, ch, sources, now);
  } catch (e) {
    r = { channelId, ok: false, source: '?', added: 0, updated: 0, error: errorText(e), charge: null };
  }
  if (r.ok) {
    ctx.db.prepare('UPDATE dream_channels SET source = ?, last_error = ?, last_scan_at = ? WHERE id = ?').run(r.source, r.error, now, channelId);
    scoreAndStore(ctx, channelId, now);
  } else {
    ctx.db.prepare('UPDATE dream_channels SET last_error = ? WHERE id = ?').run(r.error, channelId);
  }
  const videos = (ctx.db.prepare('SELECT title, url, views, age_h FROM dream_tracked WHERE channel_id = ? ORDER BY posted_at DESC LIMIT 10').all(channelId) as { title: string | null; url: string; views: number | null; age_h: number | null }[])
    .map((v) => ({ title: v.title, url: v.url, views: v.views, ageH: v.age_h }));
  return { ...r, videos };
}

/** Owner turns a paused or failing channel back on (counters reset), or pauses it. */
export function setChannelStatus(ctx: Pick<ModuleContext, 'db'>, channelId: string, status: 'active' | 'paused'): ChannelRow {
  const ch = getChannel(ctx, channelId);
  if (!ch) throw new ChannelError('Không tìm thấy kênh.');
  ctx.db.prepare('UPDATE dream_channels SET status = ?, fail_days = CASE WHEN ? = \'active\' THEN 0 ELSE fail_days END, last_fail_day = CASE WHEN ? = \'active\' THEN NULL ELSE last_fail_day END WHERE id = ?').run(status, status, status, channelId);
  return getChannel(ctx, channelId)!;
}

/** Scanned videos for the "Video nổi bật" page: the outliers (picked), newest day first. */
export function listOutliers(ctx: Pick<ModuleContext, 'db'>, limit = 100) {
  return ctx.db
    .prepare(`SELECT t.id, t.channel_id, c.handle AS channel_handle, c.platform, t.url, t.title, t.posted_at, t.views, t.likes, t.comments, t.shares, t.captured_at, t.age_h,
                     t.ratio, t.median_views, t.age_bucket, t.picked_day, t.analysis_id, v.status AS analysis_status
              FROM dream_tracked t JOIN dream_channels c ON c.id = t.channel_id LEFT JOIN dream_videos v ON v.id = t.analysis_id
              WHERE t.picked_day IS NOT NULL ORDER BY t.picked_day DESC, t.ratio DESC LIMIT ?`)
    .all(limit) as Array<Record<string, unknown>>;
}

export const bucketLabel = (b: string | null | undefined): string | null => (b && b in BUCKET_LABEL ? BUCKET_LABEL[b as AgeBucket] : null);
