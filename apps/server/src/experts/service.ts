// Dịch vụ "Theo dõi chuyên gia": ghép nguồn, lượt quét, báo cáo; giữ trạng thái chạy nền; trả dữ liệu cho routes.
// Một lượt = quét rồi viết báo cáo, mỗi lần một lượt. Test thay fetch, giờ, bot và Dream bằng bản giả qua ExpertsDeps.
import type { ExpertAccount, ExpertDreamResult, ExpertOverview, ExpertPost, ExpertPostsMode, ExpertRun, ExpertSettings, ExpertSettingsPatch } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { runBotById, runBotForRole } from '../bots/service.js';
import { parseVideoUrl } from '../dream/links.js';
import { DreamError, getDreamService } from '../dream/service.js';
import { listAccounts, listPeople, PeopleError, profileUrl, type Platform } from './people.js';
import { getReport, latestReport, listReports, reportDto, runReport, type RunBot } from './report.js';
import { getRun, isScanDue, listRuns, localClock, markInterruptedRuns, runScan, type RunRow } from './scan.js';
import { getSetting, readSecret, readSettings, setSetting, writeSecret } from './settings.js';
import { createGithubSource, createRedditSource, createXSource, type ExpertSource } from './sources.js';
import { createTregClient, monthOf, monthSpent, type TregClient } from './treg.js';

export class ExpertsError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) {
    super(message);
  }
}

export interface ExpertsDeps {
  fetch?: typeof fetch;
  cipher?: Cipher;
  now?: () => number;
  runBot?: RunBot;
  /** Giao link video cho Dream 100 (thêm video + xếp hàng phân tích). Trả id video Dream. */
  sendToDream?: (url: string) => Promise<string>;
  /** Thay hẳn các nguồn (test). */
  sources?: () => Partial<Record<Platform, ExpertSource>>;
}

const runRowDto = (r: RunRow): ExpertRun => ({
  day: r.day, trigger: r.trigger, status: r.status, accounts: r.accounts, scanned: r.scanned, failed: r.failed, skipped: r.skipped,
  newPosts: r.new_posts, outliers: r.outliers, costUsd: r.cost_usd, log: r.log, startedAt: r.started_at, finishedAt: r.finished_at,
});

const SCAN_CHECK_MS = 5 * 60_000;

export class ExpertsService {
  private job: Promise<void> | null = null;
  private abort: AbortController | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(readonly ctx: ServerContext, readonly deps: ExpertsDeps = {}) {}

  private now = () => (this.deps.now ?? Date.now)();
  private cipher = () => this.deps.cipher ?? createCipher();
  today = () => localClock(this.now()).day;
  get running(): boolean { return this.job !== null; }

  // ── nguồn và Treg ──────────────────────────────────────────────────

  treg(): TregClient {
    return createTregClient({
      db: this.ctx.db,
      key: () => readSecret(this.ctx, 'treg_key', this.cipher()),
      budgetUsd: () => readSettings(this.ctx).tregBudgetUsd,
      fetchImpl: this.deps.fetch,
      now: this.deps.now,
    });
  }

  sources(): Partial<Record<Platform, ExpertSource>> {
    if (this.deps.sources) return this.deps.sources();
    const treg = this.treg();
    return {
      github: createGithubSource({ token: () => readSecret(this.ctx, 'github_token', this.cipher()), fetchImpl: this.deps.fetch }),
      x: createXSource({ treg }),
      reddit: createRedditSource({ treg, mode: () => readSettings(this.ctx).redditSource, fetchImpl: this.deps.fetch }),
    };
  }

  /** Nền tảng có thể tiêu tiền Treg trong lượt này (X luôn; Reddit khi chủ chọn rss_treg hoặc treg). */
  tregPlatforms(): Platform[] {
    return readSettings(this.ctx).redditSource === 'rss' ? ['x'] : ['x', 'reddit'];
  }

  // ── bot ────────────────────────────────────────────────────────────

  runBot: RunBot = (input) => {
    if (this.deps.runBot) return this.deps.runBot(input);
    const id = readSettings(this.ctx).botId;
    return id ? runBotById(this.ctx, id, input) : runBotForRole(this.ctx, 'noi-dung', input);
  };

  // ── cài đặt ────────────────────────────────────────────────────────

  getSettings(): ExpertSettings { return readSettings(this.ctx); }

  saveSettings(p: ExpertSettingsPatch): ExpertSettings {
    const c = this.ctx;
    if (p.enabled !== undefined) setSetting(c, 'enabled', p.enabled ? '1' : '0');
    if (p.hour !== undefined) setSetting(c, 'hour', String(p.hour));
    if (p.outlierRatio !== undefined) setSetting(c, 'outlier_ratio', String(p.outlierRatio));
    if (p.redditSource !== undefined) setSetting(c, 'reddit_source', p.redditSource);
    if (p.tregBudgetUsd !== undefined) setSetting(c, 'treg_budget_usd', String(p.tregBudgetUsd));
    if (p.brainFolder !== undefined) setSetting(c, 'brain_folder', p.brainFolder.trim());
    if (p.botId !== undefined) {
      if (p.botId !== null && !c.db.prepare('SELECT 1 FROM bots WHERE id=?').get(p.botId)) throw new ExpertsError('Không thấy bot này. Chọn lại bot GenBot.', 404);
      setSetting(c, 'bot_id', p.botId);
    }
    if (p.githubToken !== undefined) writeSecret(c, 'github_token', p.githubToken, this.cipher());
    if (p.tregKey !== undefined) writeSecret(c, 'treg_key', p.tregKey, this.cipher());
    return readSettings(c);
  }

  overview(): ExpertOverview {
    const s = readSettings(this.ctx);
    const run = getRun(this.ctx, this.today());
    return {
      settings: s,
      hasGithubToken: !!getSetting(this.ctx, 'github_token'),
      hasTregKey: !!getSetting(this.ctx, 'treg_key'),
      tregKeyLast4: getSetting(this.ctx, 'treg_key') ? getSetting(this.ctx, 'treg_key_last4') : null,
      tregSpentUsd: monthSpent(this.ctx.db, monthOf(this.now())),
      running: this.running,
      today: run ? runRowDto(run) : null,
      people: (this.ctx.db.prepare('SELECT COUNT(*) AS n FROM experts_people').get() as { n: number }).n,
      latestReportDay: latestReport(this.ctx)?.day ?? null,
    };
  }

  // ── danh sách ──────────────────────────────────────────────────────

  people() {
    return listPeople(this.ctx).map((p) => ({
      id: p.id, name: p.name, why: p.why, createdAt: p.created_at,
      accounts: listAccounts(this.ctx, p.id).map((a): ExpertAccount => ({
        id: a.id, platform: a.platform, handle: a.handle, url: profileUrl(a.platform, a.handle), status: a.status, source: a.source,
        lastError: a.last_error, failDays: a.fail_days, lastScanAt: a.last_scan_at, median: a.median,
        posts: (this.ctx.db.prepare('SELECT COUNT(*) AS n FROM experts_posts WHERE account_id = ?').get(a.id) as { n: number }).n,
      })),
    }));
  }

  posts(mode: ExpertPostsMode): ExpertPost[] {
    const where = mode === 'outliers' ? 'p.outlier_day IS NOT NULL' : "p.kind IN ('post','repo','release')";
    const order = mode === 'outliers' ? 'p.outlier_day DESC, p.ratio DESC' : 'COALESCE(p.posted_at, p.first_seen) DESC';
    const rows = this.ctx.db
      .prepare(
        `SELECT p.id, p.platform, p.kind, p.url, p.title, p.text, p.posted_at, p.engagement, p.ratio, p.outlier_day, p.sent_to_dream, pe.name AS person, a.handle
         FROM experts_posts p JOIN experts_people pe ON pe.id = p.person_id JOIN experts_accounts a ON a.id = p.account_id
         WHERE ${where} ORDER BY ${order} LIMIT 100`,
      )
      .all() as Record<string, unknown>[];
    return rows.map((r) => ({
      id: r.id as string, platform: r.platform as Platform, kind: r.kind as ExpertPost['kind'], url: r.url as string,
      title: (r.title as string | null) ?? null, text: (r.text as string | null) ?? null, postedAt: (r.posted_at as number | null) ?? null,
      engagement: (r.engagement as number | null) ?? null, ratio: (r.ratio as number | null) ?? null, outlierDay: (r.outlier_day as string | null) ?? null,
      sentToDream: r.sent_to_dream === 1, person: r.person as string, handle: r.handle as string,
    }));
  }

  runs(): ExpertRun[] { return listRuns(this.ctx).map(runRowDto); }
  reports() { return listReports(this.ctx); }
  report(day: string) {
    const r = getReport(this.ctx, day);
    return r ? reportDto(r) : null;
  }

  // ── Dream 100 ──────────────────────────────────────────────────────

  /**
   * Giao link bài có video cho Dream 100: Dream tải, đo nhịp cắt, đọc phụ đề, gắn nhãn (không nhân đôi quy trình ở đây).
   * Dream 100 hiện chỉ nhận link YouTube và TikTok, nên lấy link đầu tiên thuộc hai nền tảng đó trong bài (chính link
   * bài, hoặc link nằm trong nội dung bài). Bài chỉ có video gốc trên X hoặc Reddit thì báo rõ là chưa phân tích được.
   */
  async sendToDream(postId: string): Promise<ExpertDreamResult> {
    const post = this.ctx.db.prepare('SELECT id, url, kind, title, text FROM experts_posts WHERE id = ?').get(postId) as
      { id: string; url: string; kind: string; title: string | null; text: string | null } | undefined;
    if (!post) throw new ExpertsError('Không tìm thấy bài.', 404);
    if (post.kind !== 'post' && post.kind !== 'repost') throw new ExpertsError('Chỉ bài X hoặc Reddit mới có video để phân tích.');
    const inText = `${post.title ?? ''} ${post.text ?? ''}`.match(/https?:\/\/[^\s)>\]]+/g) ?? [];
    const url = [post.url, ...inText].find((u) => parseVideoUrl(u));
    if (!url) throw new ExpertsError('Dream 100 hiện chỉ phân tích link YouTube hoặc TikTok. Bài này không có link video thuộc hai nền tảng đó.');
    try {
      const send = this.deps.sendToDream ?? (async (u: string) => (await getDreamService(this.ctx).addVideoByUrl(u, true)).id);
      const videoId = await send(url);
      this.ctx.db.prepare('UPDATE experts_posts SET sent_to_dream = 1 WHERE id = ?').run(post.id);
      return { queued: true, videoId };
    } catch (e) {
      if (e instanceof DreamError || e instanceof ExpertsError) throw new ExpertsError(e.message, 400);
      throw new ExpertsError(`Dream 100 chưa nhận được video này: ${(e as Error).message.slice(0, 160)}`);
    }
  }

  // ── chạy một lượt ──────────────────────────────────────────────────

  /** Quét rồi viết báo cáo. Một lượt một lúc. */
  startJob(trigger: 'schedule' | 'manual'): { started: boolean; day: string } {
    const day = this.today();
    if (this.job) return { started: false, day };
    const ctrl = new AbortController();
    this.abort = ctrl;
    const p = (async () => {
      const r = await runScan(this.ctx, day, {
        sources: this.sources(), trigger, tregPlatforms: this.tregPlatforms(), signal: ctrl.signal, now: this.deps.now,
      });
      if (ctrl.signal.aborted || r.run.status === 'failed') return;
      await runReport(this.ctx, day, { runBot: this.runBot, brainFolder: readSettings(this.ctx).brainFolder, now: this.now() });
    })()
      .catch((e) => this.ctx.log(`experts: lượt quét lỗi: ${(e as Error).message}`))
      .finally(() => { this.job = null; this.abort = null; });
    this.job = p;
    return { started: true, day };
  }

  /** Viết lại báo cáo của một ngày đã có lượt quét. */
  rerunReport(day: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !getRun(this.ctx, day)) throw new ExpertsError('Ngày này chưa có lượt quét.');
    if (this.job) throw new ExpertsError('Đang có lượt chạy, chờ xong đã.', 409);
    this.job = runReport(this.ctx, day, { runBot: this.runBot, brainFolder: readSettings(this.ctx).brainFolder, now: this.now() })
      .then(() => undefined)
      .catch((e) => this.ctx.log(`experts: viết lại báo cáo lỗi: ${(e as Error).message}`))
      .finally(() => { this.job = null; });
  }

  /** Đến giờ thì chạy. True khi vừa khởi động một lượt. */
  tick(): boolean {
    const s = readSettings(this.ctx);
    if (!s.enabled) return false;
    const run = getRun(this.ctx, this.today());
    if (!isScanDue(this.now(), s.hour, Boolean(run && run.status !== 'interrupted'))) return false;
    return this.startJob('schedule').started;
  }

  async idle(): Promise<void> { await this.job; }

  start(): void {
    const n = markInterruptedRuns(this.ctx);
    if (n) this.ctx.log(`experts: ${n} lượt quét bị gián đoạn`);
    this.ctx.db.prepare("UPDATE experts_reports SET status = 'failed', reason = 'Bị gián đoạn.' WHERE status = 'running'").run();
    const tick = () => { try { this.tick(); } catch (e) { this.ctx.log(`experts: lịch quét lỗi: ${(e as Error).message}`); } };
    tick();
    this.timer = setInterval(tick, SCAN_CHECK_MS);
    this.timer.unref?.();
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.abort?.abort();
    await this.job;
  }
}

const services = new WeakMap<ServerContext, ExpertsService>();
export function getExpertsService(ctx: ServerContext, deps?: ExpertsDeps): ExpertsService {
  let s = services.get(ctx);
  if (!s) services.set(ctx, (s = new ExpertsService(ctx, deps)));
  return s;
}

export { PeopleError };
