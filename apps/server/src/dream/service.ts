import type { AiosDb } from '../db.js';
import { contentKindOf, DEFAULT_SCHEDULE, DREAM_FIRST_SCAN_DAYS, DREAM_MAX_CHANNELS, DREAM_SCANNABLE, type BulkAddResult, type DreamAnalysisStatus, type DreamChannelFull, type DreamPlatform, type DreamSavedFilter, type DreamSchedule, type DreamVideo, type DreamVideoFilter, type DreamVideoFull, type DreamVideosQuery, type ScanRun } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { parseChannelInput, parseVideoUrl, youtubeIdFromPage, type ParsedChannel } from './links.js';
import { ageBucket, channelMedians, headlineMedian, isOutlier, isShortVideoUrl, scoreChannel, scoreMetric, hasViews, NO_VIEW_PLATFORMS, type AgeBucket, type Reading, type TrackedVideo } from './outliers.js';
import { fetchYoutubeFeed, parseYoutubeSubscribers } from '../scrapers/youtube.js';
import { fetchPage } from '../scrapers/ytdlp.js';
import { ACCEPTED_LINKS, scrapeVideo } from '../scrapers/video.js';
import { ScraperError } from '../scrapers/types.js';
import { defaultSourceDeps, listChannelVideos, scrapedToVideos, type ScanChannel, type SourceDeps, type VideoIn } from './sources.js';
import { settingsOf } from '../pg/settings.js';

export class DreamError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message);
  }
}

export interface DreamDeps {
  source: SourceDeps;
  /** Thay được trong test để không gọi mạng. */
  listVideos: (ch: ScanChannel, first: boolean) => Promise<VideoIn[]>;
  now: () => number;
  /** Nghỉ giữa các kênh (ms). */
  pauseMs: number;
}

export function defaultDeps(): DreamDeps {
  const source = defaultSourceDeps();
  return { source, listVideos: (ch, first) => listChannelVideos(source, ch, first), now: Date.now, pauseMs: 1500 };
}

interface ChannelRow {
  id: string; platform: DreamPlatform; handle: string; name: string; url: string; enabled: number;
  median_views: number | null; median_bucket: string | null; last_scan_at: string | null; last_error: string | null; created_at: string;
  video_count?: number; followers: number | null; grp: string | null; niche_id?: string | null;
}
interface RunRow {
  id: number; trigger: 'manual' | 'auto'; started_at: string; finished_at: string | null; status: ScanRun['status'];
  channels_total: number; channels_done: number; channels_ok: number; videos_seen: number; errors_json: string;
}

/** Tương tác % = (thích + bình luận + chia sẻ) / lượt xem × 100; null khi chưa có lượt xem. */
const ENG_SQL = '(CASE WHEN v.views IS NULL OR v.views=0 THEN NULL ELSE (COALESCE(v.likes,0)+COALESCE(v.comments,0)+COALESCE(v.shares,0))*100.0/v.views END)';
const PLAT_SQL = 'COALESCE(v.platform, c.platform)';
const VERTICAL_PLATFORMS = "('tiktok','instagram','douyin')";

const iso = (ms: number) => new Date(ms).toISOString();
const toChannel = (r: ChannelRow): DreamChannelFull => ({
  id: r.id, platform: r.platform, handle: r.handle, name: r.name, url: r.url, enabled: !!r.enabled,
  scannable: DREAM_SCANNABLE.includes(r.platform), videoCount: r.video_count ?? 0,
  medianViews: r.median_views, medianBucket: r.median_bucket, lastScanAt: r.last_scan_at, lastError: r.last_error, createdAt: r.created_at,
  followers: r.followers ?? null, group: r.grp ?? null, nicheId: r.niche_id ?? null,
});
const toRun = (r: RunRow): ScanRun => ({
  id: r.id, trigger: r.trigger, startedAt: r.started_at, finishedAt: r.finished_at, status: r.status,
  channelsTotal: r.channels_total, channelsDone: r.channels_done, channelsOk: r.channels_ok, videosSeen: r.videos_seen,
  errors: JSON.parse(r.errors_json) as ScanRun['errors'],
});

const foldAccents = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd');

/** Đổi YYYY-MM-DD sang mốc đầu ngày (00:00:00.000) hoặc cuối ngày (23:59:59.999) theo giờ máy chủ. */
function parseDateBound(ymd: string, endOfDay: boolean): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]) - 1, day = Number(m[3]);
  const d = endOfDay ? new Date(y, mo, day, 23, 59, 59, 999) : new Date(y, mo, day, 0, 0, 0, 0);
  if (d.getFullYear() !== y || d.getMonth() !== mo || d.getDate() !== day) return null;
  return d.getTime();
}

function pushPostedDateFilter(where: string[], args: unknown[], now: number, q: { days?: number; postedFrom?: string; postedTo?: string }): void {
  if (q.postedFrom) {
    const ms = parseDateBound(q.postedFrom, false);
    if (ms !== null) { where.push('v.posted_at >= ?'); args.push(ms); }
  }
  if (q.postedTo) {
    const ms = parseDateBound(q.postedTo, true);
    if (ms !== null) { where.push('v.posted_at <= ?'); args.push(ms); }
  }
  if (!q.postedFrom && !q.postedTo && q.days !== undefined && q.days > 0) {
    where.push('v.posted_at >= ?');
    args.push(now - q.days * 86_400_000);
  }
}

function matchesVideoQuery(rawQuery: string, fields: (string | null | undefined)[]): boolean {
  const q = rawQuery.trim().toLowerCase().normalize('NFC');
  if (!q) return true;
  const hasAccent = foldAccents(q) !== q;
  const tokens = q.split(/\s+/).filter(Boolean);
  const hay = fields.filter(Boolean).join(' ').toLowerCase().normalize('NFC');
  const target = hasAccent ? hay : foldAccents(hay);
  return tokens.every((t) => target.includes(hasAccent ? t : foldAccents(t)));
}

export class DreamService {
  /** Người điều phối nối hàng đợi phân tích vào đây. */
  onVideoAdded?: (videoId: string, analyze: boolean) => void;
  /** Người điều phối nối quy tắc tự động vào đây. */
  onScanDone?: (runId: number) => void;
  private running: number | null = null;
  /** Kênh xin quét riêng (vd vừa thêm) lúc đang có lượt khác chạy: quét ngay sau lượt đó. */
  private pending = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  /** Đóng các lượt quét dở từ lần chạy trước; lượt quét mới chờ việc này xong rồi mới ghi. */
  private readonly recovered: Promise<unknown>;

  constructor(private ctx: ServerContext, readonly deps: DreamDeps = defaultDeps()) {
    // Lượt đang chạy dở khi server tắt: đóng lại để giao diện không treo "đang quét".
    this.recovered = this.db.prepare("UPDATE dream_scan_runs SET status='error', finished_at=? WHERE status='running'").run(iso(this.deps.now()))
      .catch((e: Error) => this.ctx.log(`dream: không đóng được lượt quét dở: ${e.message}`));
  }

  private get db(): AiosDb {
    return this.ctx.db;
  }

  // ---- kênh ----
  async addChannel(input: string, hint?: DreamPlatform): Promise<DreamChannelFull> {
    const parsed = parseChannelInput(input, hint);
    if (!parsed) throw new DreamError('Chưa nhận ra link kênh. Dán link kênh (youtube.com/@tên, tiktok.com/@tên…) hoặc @tên.');
    const count = ((await this.db.prepare('SELECT COUNT(*) c FROM dream_channels WHERE hidden=0').get()) as { c: number }).c;
    if (count >= DREAM_MAX_CHANNELS) throw new DreamError(`Đã đủ ${DREAM_MAX_CHANNELS} kênh. Xoá bớt kênh trước khi thêm.`, 409);
    const { key, name, followers } = await this.resolve(parsed);
    const id = `${parsed.platform}:${key}`;
    if (await this.db.prepare('SELECT 1 FROM dream_channels WHERE id=?').get(id)) throw new DreamError('Kênh này đã có trong danh sách.', 409);
    const scannable = DREAM_SCANNABLE.includes(parsed.platform);
    const url = parsed.platform === 'youtube' ? `https://www.youtube.com/channel/${key}` : parsed.url;
    await this.db.prepare('INSERT INTO dream_channels (id, platform, handle, name, url, last_error, followers) VALUES (?,?,?,?,?,?,?)')
            .run(id, parsed.platform, parsed.handle, name, url, scannable ? null : 'Chưa hỗ trợ quét ở bản này', followers);
    return (await this.getChannel(id))!;
  }

  private async resolve(p: ParsedChannel): Promise<{ key: string; name: string; followers: number | null }> {
    if (p.platform === 'youtube') {
      let id = p.youtubeId ?? null;
      let followers: number | null = null;
      if (!id && p.pageUrl) {
        try {
          const html = await fetchPage(this.deps.source, p.pageUrl);
          followers = parseYoutubeSubscribers(html);
          id = youtubeIdFromPage(html);
        } catch (e) {
          throw new DreamError(`Không mở được trang kênh YouTube: ${(e as Error).message}`);
        }
      }
      if (!id) throw new DreamError('Không tìm ra mã kênh YouTube từ link này. Thử dán link dạng youtube.com/channel/UC…');
      if (followers === null) followers = await this.youtubeFollowers(id);
      let name = p.handle.startsWith('@') ? p.handle : id;
      try {
        name = (await fetchYoutubeFeed(this.deps.source, id)).channelTitle ?? name;
      } catch { /* tên chỉ để hiển thị; quét sẽ báo lỗi nếu kênh hỏng */ }
      return { key: id, name, followers };
    }
    const key = p.handle.toLowerCase();
    return { key, name: p.handle, followers: null };
  }

  /** Đọc số người đăng ký từ trang kênh; lỗi thì null (chỉ là số phụ). */
  private async youtubeFollowers(ytId: string): Promise<number | null> {
    try {
      return parseYoutubeSubscribers(await fetchPage(this.deps.source, `https://www.youtube.com/channel/${ytId}`));
    } catch {
      return null;
    }
  }

  /** Dán nhiều link một lúc. Link lỗi không làm dừng các link khác. */
  async bulkAddChannels(text: string, opts: { platform?: DreamPlatform; group?: string; nicheId?: string } = {}): Promise<BulkAddResult> {
    if (opts.nicheId && !await this.db.prepare('SELECT 1 FROM niches WHERE id=?').get(opts.nicheId)) throw new DreamError('Không có ngách này.', 404);
    const inputs = [...new Set(text.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];
    const out: BulkAddResult = { added: [], failed: [] };
    for (const input of inputs) {
      try {
        const ch = await this.addChannel(input, opts.platform);
        if (opts.group) await this.db.prepare('UPDATE dream_channels SET grp=? WHERE id=?').run(opts.group, ch.id);
        if (opts.nicheId) await this.db.prepare('UPDATE dream_channels SET niche_id=? WHERE id=?').run(opts.nicheId, ch.id);
        out.added.push({ input, channelId: ch.id, name: ch.name });
      } catch (e) {
        out.failed.push({ input, error: e instanceof DreamError ? e.message : `Lỗi: ${(e as Error).message}` });
      }
    }
    return out;
  }

  async groups(): Promise<string[]> {
    return ((await this.db.prepare("SELECT DISTINCT grp FROM dream_channels WHERE hidden=0 AND grp IS NOT NULL AND grp<>'' ORDER BY grp").all()) as { grp: string }[]).map((r) => r.grp);
  }

  async patchChannel(id: string, p: { enabled?: boolean; group?: string | null; nicheId?: string | null }): Promise<DreamChannelFull> {
    if (!await this.getChannel(id)) throw new DreamError('Không thấy kênh này.', 404);
    if (p.nicheId) {
      if (!await this.db.prepare('SELECT 1 FROM niches WHERE id=?').get(p.nicheId)) throw new DreamError('Không có ngách này.', 404);
    }
    if (p.nicheId !== undefined) await this.db.prepare('UPDATE dream_channels SET niche_id=? WHERE id=?').run(p.nicheId || null, id);
    if (p.enabled !== undefined) await this.db.prepare('UPDATE dream_channels SET enabled=? WHERE id=?').run(p.enabled ? 1 : 0, id);
    if (p.group !== undefined) await this.db.prepare('UPDATE dream_channels SET grp=? WHERE id=?').run(p.group?.trim() || null, id);
    return (await this.getChannel(id))!;
  }

  async getChannel(id: string): Promise<DreamChannelFull | null> {
    const r = (await this.db.prepare('SELECT c.*, (SELECT COUNT(*) FROM dream_videos v WHERE v.channel_id=c.id) video_count FROM dream_channels c WHERE c.id=?').get(id)) as ChannelRow | undefined;
    return r ? toChannel(r) : null;
  }

  async listChannels(): Promise<DreamChannelFull[]> {
    const rows = (await this.db.prepare('SELECT c.*, (SELECT COUNT(*) FROM dream_videos v WHERE v.channel_id=c.id) video_count FROM dream_channels c WHERE c.hidden=0 ORDER BY c.created_at, c.rowid').all()) as ChannelRow[];
    return rows.map(toChannel);
  }

  async deleteChannel(id: string): Promise<void> {
    if (!(await this.db.prepare('DELETE FROM dream_channels WHERE id=?').run(id)).changes) throw new DreamError('Không thấy kênh này.', 404);
  }

  async setEnabled(id: string, enabled: boolean): Promise<DreamChannelFull> {
    if (!(await this.db.prepare('UPDATE dream_channels SET enabled=? WHERE id=?').run(enabled ? 1 : 0, id)).changes) throw new DreamError('Không thấy kênh này.', 404);
    return (await this.getChannel(id))!;
  }

  // ---- video ----
  async listVideos(q: DreamVideosQuery = {}): Promise<DreamVideo[]> {
    const where: string[] = [];
    const args: unknown[] = [];
    const plats = (q.platform ?? '').split(',').map((p) => p.trim()).filter(Boolean);
    if (plats.length) { where.push(`c.platform IN (${plats.map(() => '?').join(',')})`); args.push(...plats); }
    if (q.channel) { where.push('v.channel_id=?'); args.push(q.channel); }
    if (q.format === 'vertical') {
      where.push("(c.platform IN ('tiktok','instagram','douyin') OR v.url LIKE '%/shorts/%' OR v.url LIKE '%/reel/%')");
    } else if (q.format === 'horizontal') {
      where.push("(c.platform NOT IN ('tiktok','instagram','douyin') AND v.url NOT LIKE '%/shorts/%' AND v.url NOT LIKE '%/reel/%')");
    }
    const minRatio = q.minRatio !== undefined ? q.minRatio : q.outliersOnly ? 3 : 0;
    const minViews = q.minViews !== undefined ? q.minViews : q.outliersOnly ? 1000 : 0;
    if (minRatio > 0) { where.push('v.ratio >= ?'); args.push(minRatio); }
    // nền tảng không có lượt xem (LinkedIn): views NULL, không bị loại bởi sàn lượt xem
    if (minViews > 0) { where.push(`(v.views >= ? OR c.platform IN (${NO_VIEW_PLATFORMS.map((p) => `'${p}'`).join(',')}))`); args.push(minViews); }
    pushPostedDateFilter(where, args, this.deps.now(), q);
    const order =
      q.sort === 'views'
        ? '(v.views IS NULL), v.views DESC, (v.ratio IS NULL), v.ratio DESC'
        : q.sort === 'newest'
          ? '(v.posted_at IS NULL), v.posted_at DESC, (v.views IS NULL), v.views DESC'
          : q.sort === 'likes'
            ? '(v.likes IS NULL), v.likes DESC, (v.views IS NULL), v.views DESC'
            : '(v.ratio IS NULL), v.ratio DESC, (v.views IS NULL), v.views DESC';
    const maxLimit = Math.min(Math.max(q.limit ?? 200, 1), 500);
    const search = q.q?.trim() ?? '';
    const sql = `SELECT v.*, c.name channel_name, c.handle channel_handle, c.platform FROM dream_videos v JOIN dream_channels c ON c.id=v.channel_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}${search ? '' : ' LIMIT ?'}`;
    const rawRows = (search ? await this.db.prepare(sql).all(...args) : await this.db.prepare(sql).all(...args, maxLimit)) as Record<string, unknown>[];
    const rows = search
      ? rawRows.filter((r) => matchesVideoQuery(search, [r.title as string, r.channel_name as string, r.channel_handle as string])).slice(0, maxLimit)
      : rawRows;
    return rows.map((r) => ({
      id: r.id as string, channelId: r.channel_id as string, channelName: r.channel_name as string, platform: r.platform as DreamPlatform,
      title: r.title as string, url: r.url as string, thumbnail: (r.thumbnail as string | null) ?? null,
      postedAt: r.posted_at ? iso(r.posted_at as number) : null,
      views: (r.views as number | null) ?? null, likes: (r.likes as number | null) ?? null, comments: (r.comments as number | null) ?? null,
      capturedAt: iso(r.captured_at as number),
      ratio: (r.ratio as number | null) ?? null, median: (r.median as number | null) ?? null, ageBucket: (r.age_bucket as string | null) ?? null,
      outlier: isOutlier((r.ratio as number | null) ?? null, scoreMetric(r.platform as string, r as { views: number | null; likes: number | null; comments: number | null; shares: number | null }), r.platform as string),
    }));
  }

  // ---- lượt quét ----
  async latestRun(): Promise<ScanRun | null> {
    const r = (await this.db.prepare('SELECT * FROM dream_scan_runs ORDER BY id DESC LIMIT 1').get()) as RunRow | undefined;
    return r ? toRun(r) : null;
  }

  /**
   * Bắt đầu quét nền. onlyIds: chỉ quét các kênh này (vd kênh vừa thêm). Đang có lượt chạy thì trả mã lượt đó
   * (không chạy 2 lượt cùng lúc); kênh xin quét riêng được giữ lại và quét ngay khi lượt đó xong.
   */
  async startScan(trigger: 'manual' | 'auto', onlyIds?: string[]): Promise<{ runId: number; alreadyRunning: boolean }> {
    if (this.running !== null) {
      for (const id of onlyIds ?? []) this.pending.add(id);
      return { runId: this.running, alreadyRunning: true };
    }
    const only = onlyIds?.length ? new Set(onlyIds) : null;
    const channels = ((await this.db.prepare("SELECT id, platform, handle, url, name FROM dream_channels WHERE enabled=1 AND hidden=0 ORDER BY created_at, rowid").all()) as (ScanChannel & { name: string })[])
      .filter((c) => DREAM_SCANNABLE.includes(c.platform as DreamPlatform) && (!only || only.has(c.id)));
    await this.recovered;
    const runId = Number((await this.db.prepare("INSERT INTO dream_scan_runs (trigger, started_at, status, channels_total) VALUES (?,?, 'running', ?)").run(trigger, iso(this.deps.now()), channels.length)).lastInsertRowid);
    this.running = runId;
    void this.runScan(runId, channels).catch((e) => this.ctx.log(`dream: lượt quét ${runId} lỗi: ${(e as Error).message}`)).finally(async () => {
      this.running = null;
      if (this.pending.size) {
        const next = [...this.pending];
        this.pending.clear();
        await this.startScan('manual', next);
      }
    });
    return { runId, alreadyRunning: false };
  }

  /** Chờ lượt đang chạy xong (dùng trong test). */
  async scanAndWait(trigger: 'manual' | 'auto' = 'manual'): Promise<ScanRun> {
    const { runId } = await this.startScan(trigger);
    while (this.running === runId) await new Promise((r) => setTimeout(r, 5));
    return toRun((await this.db.prepare('SELECT * FROM dream_scan_runs WHERE id=?').get(runId)) as RunRow);
  }

  private async runScan(runId: number, channels: (ScanChannel & { name: string })[]): Promise<void> {
    const errors: ScanRun['errors'] = [];
    let done = 0, ok = 0, seen = 0;
    const save = async () => await this.db.prepare('UPDATE dream_scan_runs SET channels_done=?, channels_ok=?, videos_seen=?, errors_json=? WHERE id=?').run(done, ok, seen, JSON.stringify(errors), runId);
    for (const [i, ch] of channels.entries()) {
      if (i > 0 && this.deps.pauseMs) await new Promise((r) => setTimeout(r, this.deps.pauseMs));
      try {
        seen += await this.scanChannel(ch);
        ok++;
      } catch (e) {
        const msg = ((e as Error).message || 'Lỗi không rõ').slice(0, 300);
        errors.push({ channelId: ch.id, name: ch.name, error: msg });
        await this.db.prepare('UPDATE dream_channels SET last_error=?, last_scan_at=? WHERE id=?').run(msg, iso(this.deps.now()), ch.id);
      }
      done++;
      await save();
    }
    const status = errors.length === 0 ? 'ok' : ok === 0 && channels.length > 0 ? 'error' : 'partial';
    await this.db.prepare('UPDATE dream_scan_runs SET status=?, finished_at=? WHERE id=?').run(status, iso(this.deps.now()), runId);
    try {
      this.onScanDone?.(runId);
    } catch (e) {
      this.ctx.log(`dream: onScanDone lỗi: ${(e as Error).message}`);
    }
  }

  /** Quét một kênh: lưu video, ghi số đo theo nhóm tuổi, chấm lại điểm. Trả số video đọc được. */
  async scanChannel(ch: ScanChannel): Promise<number> {
    const chState = (await this.db.prepare('SELECT last_scan_at, last_error FROM dream_channels WHERE id=?').get(ch.id)) as { last_scan_at: string | null; last_error: string | null } | undefined;
    const counts = (await this.db.prepare('SELECT COUNT(*) c, COUNT(duration_s) d FROM dream_videos WHERE channel_id=?').get(ch.id)) as { c: number; d: number };
    // Quét sâu: kênh chưa từng quét thành công (chưa có last_scan_at, hoặc lần trước lỗi mà vẫn chưa có video),
    // hoặc kênh YouTube đã có video từ bản cũ trước khi đọc tab /videos + /shorts (chưa video nào có thời lượng).
    // Kênh đã quét thành công nhưng có 0 video (không đăng bài trong 90 ngày) KHÔNG quét sâu lại mỗi lượt.
    const neverScannedOk = !chState?.last_scan_at || (counts.c === 0 && chState.last_error !== null);
    const legacyYoutube = counts.c > 0 && ch.id.startsWith('youtube:') && counts.d === 0;
    const first = neverScannedOk || legacyYoutube;
    const now = this.deps.now();
    // Kênh mới hoặc chưa có video nào: chỉ giữ video đăng trong DREAM_FIRST_SCAN_DAYS ngày gần nhất (video không rõ ngày cũng bỏ).
    const filterRecent = first || counts.c === 0;
    const since = now - DREAM_FIRST_SCAN_DAYS * 86_400_000;
    const videos = (await this.deps.listVideos(ch, first)).filter((v) => !filterRecent || (v.postedAt !== null && v.postedAt >= since));
    const platform = ch.id.split(':')[0];
    const upsert = this.db.prepare(`INSERT INTO dream_videos (id, channel_id, title, url, thumbnail, posted_at, views, likes, comments, captured_at, platform, shares, description, duration_s, is_video)
      VALUES (@id,@channel,@title,@url,@thumb,@posted,@views,@likes,@comments,@now,@platform,@shares,@description,@duration,@isVideo)
      ON CONFLICT(id) DO UPDATE SET title=@title, url=@url, thumbnail=COALESCE(@thumb, thumbnail), posted_at=COALESCE(@posted, posted_at),
        views=COALESCE(@views, views), likes=COALESCE(@likes, likes), comments=COALESCE(@comments, comments), captured_at=@now,
        platform=COALESCE(@platform, platform), shares=COALESCE(@shares, shares), description=COALESCE(@description, description), duration_s=COALESCE(@duration, duration_s), is_video=COALESCE(@isVideo, is_video)`);
    const reading = this.db.prepare('INSERT INTO dream_readings (video_id, bucket, views) VALUES (?,?,?) ON CONFLICT(video_id, bucket) DO UPDATE SET views=excluded.views');
    await this.db.transaction(async () => {
            for (const v of videos) {
              const id = `${platform}:${v.nativeId}`;
              await upsert.run({ id, channel: ch.id, title: v.title.slice(0, 500), url: v.url, thumb: v.thumbnail, posted: v.postedAt, views: hasViews(platform!) ? v.views : null, likes: v.likes, comments: v.comments, now, platform, shares: v.shares ?? null, description: v.description?.slice(0, 5000) ?? null, duration: v.durationS ?? null, isVideo: v.isVideo === undefined ? null : v.isVideo ? 1 : 0 });
              const b = ageBucket(v.postedAt === null ? null : (now - v.postedAt) / 3_600_000);
              const metric = scoreMetric(platform!, v);
              if (b && metric !== null) await reading.run(id, b, metric);
            }
          })();
    await this.rescore(ch.id);
    const followers = platform === 'youtube' ? await this.youtubeFollowers(ch.id.slice('youtube:'.length)) : (videos.find((v) => v.channelFollowers != null)?.channelFollowers ?? null);
    if (followers !== null) await this.db.prepare('UPDATE dream_channels SET followers=? WHERE id=?').run(followers, ch.id);
    // Lúc thêm kênh chỉ biết handle (LinkedIn, Facebook, Instagram): quét xong thì lấy tên thật từ trang.
    const pageName = videos.find((v) => v.channelName?.trim())?.channelName?.trim();
    if (pageName) await this.db.prepare('UPDATE dream_channels SET name=? WHERE id=? AND name=handle').run(pageName.slice(0, 200), ch.id);
    await this.db.prepare('UPDATE dream_channels SET last_scan_at=?, last_error=NULL WHERE id=?').run(iso(now), ch.id);
    return videos.length;
  }

  /** Trung vị theo nhóm tuổi của chính kênh, hệ số vượt trội cho từng video. */
  async rescore(channelId: string): Promise<void> {
    const vids = (await this.db.prepare('SELECT id, url, posted_at, views, likes, comments, shares, captured_at FROM dream_videos WHERE channel_id=?').all(channelId)) as { id: string; url: string; posted_at: number | null; views: number | null; likes: number | null; comments: number | null; shares: number | null; captured_at: number }[];
    const plat = channelId.split(':')[0]!;
    const readings = (await this.db.prepare('SELECT r.video_id, r.bucket, r.views FROM dream_readings r JOIN dream_videos v ON v.id=r.video_id WHERE v.channel_id=?').all(channelId)) as { video_id: string; bucket: AgeBucket; views: number }[];
    const byVideo = new Map<string, Reading[]>();
    for (const r of readings) (byVideo.get(r.video_id) ?? byVideo.set(r.video_id, []).get(r.video_id)!).push({ bucket: r.bucket, views: r.views });
    const tracked: TrackedVideo[] = vids.map((v) => ({
      id: v.id, channelId, postedAt: v.posted_at, views: scoreMetric(plat, v),
      // tuổi tại lúc đo, cùng thời điểm với lượt xem đang lưu
      ageH: v.posted_at === null ? null : Math.max(0, (v.captured_at - v.posted_at) / 3_600_000),
      readings: byVideo.get(v.id) ?? [], picked: false, fresh: true,
    }));
    // Video ngắn và video dài của cùng kênh có mức xem khác hẳn nhau: mỗi loại so với trung vị của chính loại đó.
    const shortIds = new Set(vids.filter((v) => isShortVideoUrl(v.url)).map((v) => v.id));
    const groups = [tracked.filter((t) => shortIds.has(t.id)), tracked.filter((t) => !shortIds.has(t.id))].filter((g) => g.length);
    const scores = new Map<string, Awaited<ReturnType<typeof scoreChannel>>[number]>();
    let head: Awaited<ReturnType<typeof headlineMedian>> = null;
    for (const g of groups) {
      const medians = channelMedians(g);
      for (const sc of scoreChannel(g, medians)) scores.set(sc.videoId, sc);
      // trung vị hiện ở thẻ kênh: của loại có nhiều video hơn
      const h = headlineMedian(medians);
      if (h && (!head || h.n > head.n)) head = h;
    }
    const upd = this.db.prepare('UPDATE dream_videos SET ratio=?, median=?, age_bucket=? WHERE id=?');
    await this.db.transaction(async () => {
            for (const v of vids) {
              const s = scores.get(v.id);
              await upd.run(s?.ratio ?? null, s?.median ?? null, s?.bucket ?? null, v.id);
            }
            await this.db.prepare('UPDATE dream_channels SET median_views=?, median_bucket=? WHERE id=?').run(head?.median ?? null, head?.bucket ?? null, channelId);
          })();
  }

  // ---- video: tìm, xuất, dán tay ----
  private fullSelect = `SELECT v.*, c.name channel_name, c.handle channel_handle, c.followers followers, ${PLAT_SQL} plat, ${ENG_SQL} eng,
    (SELECT a.status FROM dream_analyses a WHERE a.video_id=v.id) analysis_status FROM dream_videos v JOIN dream_channels c ON c.id=v.channel_id`;

  private toFull(r: Record<string, unknown>): DreamVideoFull {
    const ratio = (r.ratio as number | null) ?? null;
    const views = (r.views as number | null) ?? null;
    return {
      id: r.id as string, channelId: r.channel_id as string, channelName: r.channel_name as string, platform: r.plat as DreamPlatform,
      title: r.title as string, url: r.url as string, thumbnail: (r.thumbnail as string | null) ?? null,
      postedAt: r.posted_at ? iso(r.posted_at as number) : null,
      views, likes: (r.likes as number | null) ?? null, comments: (r.comments as number | null) ?? null,
      capturedAt: iso(r.captured_at as number), ratio, median: (r.median as number | null) ?? null, ageBucket: (r.age_bucket as string | null) ?? null,
      outlier: isOutlier(ratio, scoreMetric(r.plat as string, r as { views: number | null; likes: number | null; comments: number | null; shares: number | null }), r.plat as string),
      shares: (r.shares as number | null) ?? null, engagement: (r.eng as number | null) ?? null, manual: !!r.manual,
      analysisStatus: (r.analysis_status as DreamAnalysisStatus | null) ?? null,
      channelHandle: r.channel_handle as string, followers: (r.followers as number | null) ?? null,
      kind: contentKindOf(r.plat as string, r.is_video as number | null, r.duration_s as number | null),
    };
  }

  async getVideo(id: string): Promise<DreamVideoFull | null> {
    const r = (await this.db.prepare(`${this.fullSelect} WHERE v.id=?`).get(id)) as Record<string, unknown> | undefined;
    return r ? this.toFull(r) : null;
  }

  async searchVideos(f: DreamVideoFilter = {}): Promise<DreamVideoFull[]> {
    const where: string[] = [];
    const args: unknown[] = [];
    if (f.channels?.length) { where.push(`v.channel_id IN (${f.channels.map(() => '?').join(',')})`); args.push(...f.channels); }
    if (f.group) { where.push('c.grp=?'); args.push(f.group); }
    if (f.nicheId === 'none') where.push('c.niche_id IS NULL');
    else if (f.nicheId) { where.push('c.niche_id=?'); args.push(f.nicheId); }
    else if (f.nicheIds?.length) { where.push(`c.niche_id IN (${f.nicheIds.map(() => '?').join(',')})`); args.push(...f.nicheIds); }
    const plats = (f.platform ?? '').split(',').map((p) => p.trim()).filter(Boolean);
    if (plats.length) { where.push(`${PLAT_SQL} IN (${plats.map(() => '?').join(',')})`); args.push(...plats); }
    const vertical = `(${PLAT_SQL} IN ${VERTICAL_PLATFORMS} OR v.url LIKE '%/shorts/%' OR v.url LIKE '%/reel/%')`;
    if (f.format === 'vertical') where.push(vertical);
    else if (f.format === 'horizontal') where.push(`NOT ${vertical}`);
    const range = (col: string, min?: number, max?: number) => {
      if (min !== undefined && min > 0) { where.push(`${col} >= ?`); args.push(min); }
      if (max !== undefined) { where.push(`${col} <= ?`); args.push(max); }
    };
    range('v.ratio', f.minRatio, f.maxRatio);
    range('v.views', f.minViews, f.maxViews);
    range(ENG_SQL, f.minEngagement, f.maxEngagement);
    pushPostedDateFilter(where, args, this.deps.now(), f);
    const done = "EXISTS (SELECT 1 FROM dream_analyses a WHERE a.video_id=v.id AND a.status='done')";
    if (f.analyzed === 'analyzed') where.push(done);
    else if (f.analyzed === 'unanalyzed') where.push(`NOT ${done}`);
    const nl = (e: string) => `(${e} IS NULL), ${e} DESC`;
    const order =
      f.sort === 'views' ? `${nl('v.views')}, ${nl('v.ratio')}`
        : f.sort === 'newest' ? `${nl('v.posted_at')}, ${nl('v.views')}`
          : f.sort === 'likes' ? `${nl('v.likes')}, ${nl('v.views')}`
            : f.sort === 'engagement' ? `${nl(ENG_SQL)}, ${nl('v.views')}`
              : `${nl('v.ratio')}, ${nl('v.views')}`;
    const limit = Math.min(Math.max(f.limit ?? 200, 1), 500);
    const search = f.q?.trim() ?? '';
    const sql = `${this.fullSelect} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}${search ? '' : ' LIMIT ?'}`;
    const raw = (search ? await this.db.prepare(sql).all(...args) : await this.db.prepare(sql).all(...args, limit)) as Record<string, unknown>[];
    const rows = search
      ? raw.filter((r) => matchesVideoQuery(search, [r.title as string, r.channel_name as string, r.channel_handle as string, r.description as string | null])).slice(0, limit)
      : raw;
    return rows.map((r) => this.toFull(r));
  }

  /** Dán link một video lẻ. Thuộc kênh đang theo dõi thì gắn vào kênh đó, không thì vào kênh ẩn '_manual'. */
  async addVideoByUrl(input: string, analyze = true): Promise<DreamVideoFull> {
    const p = parseVideoUrl(input);
    if (!p) throw new DreamError(`Chưa nhận ra link video. Dán link ${ACCEPTED_LINKS}.`);
    const id = `${p.platform}:${p.nativeId}`;
    const existing = await this.getVideo(id);
    if (existing) {
      this.notifyAdded(id, analyze);
      return existing;
    }
    let post;
    try {
      post = await scrapeVideo(p.url, this.deps.source);
    } catch (e) {
      throw new DreamError(e instanceof ScraperError ? e.message : `Không đọc được video này: ${(e as Error).message}`);
    }
    const info = scrapedToVideos([post], true)[0]!;
    const noViews = !hasViews(p.platform);
    const metric = scoreMetric(p.platform, info);
    // kênh đang theo dõi: YouTube theo mã kênh, TikTok/Instagram theo @tên, Facebook/LinkedIn theo tên trang
    const author = (post.author ?? p.user ?? '').replace(/^@/, '').toLowerCase();
    const channelId = p.platform === 'youtube'
      ? (post.channelId ? `youtube:${post.channelId}` : null)
      : p.platform === 'tiktok' || p.platform === 'instagram' ? (author ? `${p.platform}:@${author}` : null)
        : author ? `${p.platform}:${author}` : null;
    const tracked = channelId && await this.db.prepare('SELECT 1 FROM dream_channels WHERE id=? AND hidden=0').get(channelId) ? channelId : null;
    const now = this.deps.now();
    await this.db.prepare(`INSERT INTO dream_videos (id, channel_id, title, url, thumbnail, posted_at, views, likes, comments, captured_at, platform, shares, description, duration_s, manual, is_video)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
            id, tracked ?? '_manual', info.title.slice(0, 500), info.url, info.thumbnail, info.postedAt, noViews ? null : info.views, info.likes, info.comments, now,
            p.platform, info.shares ?? null, info.description?.slice(0, 5000) ?? null, info.durationS ?? null, tracked ? 0 : 1, post.isVideo ? 1 : 0);
    if (tracked) {
      const b = ageBucket(info.postedAt === null ? null : (now - info.postedAt) / 3_600_000);
      if (b && metric !== null) await this.db.prepare('INSERT INTO dream_readings (video_id, bucket, views) VALUES (?,?,?) ON CONFLICT(video_id, bucket) DO UPDATE SET views=excluded.views').run(id, b, metric);
      await this.rescore(tracked);
    }
    this.notifyAdded(id, analyze);
    return (await this.getVideo(id))!;
  }

  private notifyAdded(videoId: string, analyze: boolean): void {
    try {
      this.onVideoAdded?.(videoId, analyze);
    } catch (e) {
      this.ctx.log(`dream: onVideoAdded lỗi: ${(e as Error).message}`);
    }
  }

  // ---- bộ lọc đã lưu ----
  async listFilters(): Promise<DreamSavedFilter[]> {
    return ((await this.db.prepare('SELECT * FROM dream_saved_filters ORDER BY id DESC').all()) as { id: number; name: string; query_json: string; created_at: number }[])
      .map((r) => ({ id: r.id, name: r.name, filter: JSON.parse(r.query_json) as DreamVideoFilter, createdAt: iso(r.created_at) }));
  }

  async saveFilter(name: string, filter: DreamVideoFilter): Promise<DreamSavedFilter> {
    const id = Number((await this.db.prepare('INSERT INTO dream_saved_filters (name, query_json, created_at) VALUES (?,?,?)').run(name, JSON.stringify(filter), this.deps.now())).lastInsertRowid);
    return (await this.listFilters()).find((f) => f.id === id)!;
  }

  async deleteFilter(id: number): Promise<void> {
    if (!(await this.db.prepare('DELETE FROM dream_saved_filters WHERE id=?').run(id)).changes) throw new DreamError('Không thấy bộ lọc này.', 404);
  }

  // ---- lịch ----
  getSchedule(): DreamSchedule {
    const get = (k: string) => (settingsOf(this.db).get(k) ?? undefined);
    return { enabled: get('dream.schedule_enabled') === '1', time: get('dream.schedule_time') ?? DEFAULT_SCHEDULE.time };
  }

  setSchedule(s: DreamSchedule): DreamSchedule {
    const st = settingsOf(this.db);
    void st.set('dream.schedule_enabled', s.enabled ? '1' : '0');
    void st.set('dream.schedule_time', s.time);
    return this.getSchedule();
  }

  /** Gọi mỗi phút: tới giờ và hôm nay chưa quét tự động thì quét. Máy bật muộn thì quét bù trong ngày. */
  async tick(at: Date = new Date(this.deps.now())): Promise<boolean> {
    const s = this.getSchedule();
    if (!s.enabled) return false;
    const p2 = (n: number) => String(n).padStart(2, '0');
    const day = `${at.getFullYear()}-${p2(at.getMonth() + 1)}-${p2(at.getDate())}`;
    if (`${p2(at.getHours())}:${p2(at.getMinutes())}` < s.time) return false;
    const last = (settingsOf(this.db).get('dream.last_auto_day') ?? undefined);
    if (last === day) return false;
    void settingsOf(this.db).set('dream.last_auto_day', day);
    await this.startScan('auto');
    return true;
  }

  startTimer(): void {
    this.stopTimer();
    this.timer = setInterval(async () => { try { await this.tick(new Date()); } catch (e) { this.ctx.log(`dream: lịch quét lỗi: ${(e as Error).message}`); } }, 60_000);
    this.timer.unref();
  }

  stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

const services = new WeakMap<ServerContext, DreamService>();
export function getDreamService(ctx: ServerContext): DreamService {
  let s = services.get(ctx);
  if (!s) services.set(ctx, (s = new DreamService(ctx)));
  return s;
}
