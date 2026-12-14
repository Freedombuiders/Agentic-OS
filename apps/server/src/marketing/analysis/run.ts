// Chạy phân tích: chọn bài đổi nội dung / chưa phân tích, gom 5 bài một lượt bot, kiểm bằng code, lưu theo băm nội dung.
import crypto from 'node:crypto';
import type { MktAnalysisScope, MktCheck, MktPostAnalysis } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { runBotById, runBotForRole } from '../../bots/service.js';
import { resolveBot } from '../../kane/bots.js';
import { cleanLine, firstJsonObject, type RunBot } from '../../learn/lean.js';
import { brandOfChannels, isOwnChannel } from '../../channels/profiles.js';
import { runChecks, verdictOf } from './checks.js';
import { buildPrompt, validateItem, type PromptPost } from './prompt.js';
import { loadTaxonomy, type Taxonomy } from './taxonomy.js';
import { TAG_V, induceTopics, listTopics, needsInduction } from './topics.js';
import { firstUsableBot } from '../../bots/store.js';
import { seqFilter, seqEach, seqMap } from "../../lib/seq.js";

export const BATCH = 5;
export const RECENT_DAYS = 90;
const RETRY_ERROR_MS = 6 * 3600_000;

export interface PostRow {
  id: string; channel_id: string; channel_name: string; source: string; status: string; post_type: string | null;
  text: string; title: string | null; published_at: string | null; sort_at: string;
}
interface AnRow {
  post_id: string; text_hash: string | null; status: string | null; hook: string | null; hook_type: string | null; formula: string | null;
  pillar: number | null; format4a: string | null; cta: string | null; hook_score: number | null; reason: string | null;
  checks_json: string | null; verdict: string | null; error: string | null; analyzed_at: string | null; tag_v?: number | null;
}

export const isUpcoming = (s: string): boolean => s === 'scheduled' || s === 'draft';

export function postHash(p: Pick<PostRow, 'text' | 'title'>): string {
  const norm = `${(p.title ?? '').trim()}\n${p.text}`.normalize('NFC').trim().replace(/\s+/g, ' ');
  return crypto.createHash('sha256').update(norm).digest('hex');
}

const COLS = 'id, channel_id, channel_name, source, status, post_type, text, title, published_at, sort_at';

export function toAnalysis(r: AnRow, t: Taxonomy, currentHash: string | null): MktPostAnalysis {
  const stale = currentHash !== null && r.text_hash !== currentHash;
  if (stale || !r.status) return emptyAnalysis('pending');
  let checks: MktCheck[] = [];
  try { checks = JSON.parse(r.checks_json ?? '[]') as MktCheck[]; } catch { checks = []; }
  const v = r.verdict === 'dat' || r.verdict === 'can-sua' ? r.verdict : 'chua-kiem';
  return {
    status: r.status === 'done' || r.status === 'error' ? r.status : 'pending',
    hook: r.hook, hookType: r.hook_type, hookTypeLabel: r.hook_type ? (t.hookTypes[r.hook_type] ?? r.hook_type) : null,
    formula: r.formula, formulaLabel: r.formula ? (t.formulas[r.formula] ?? r.formula) : null,
    pillar: r.pillar, pillarLabel: r.pillar !== null ? (t.pillars[r.pillar] ?? null) : null,
    format4a: r.format4a, cta: r.cta, hookScore: r.hook_score, reason: r.reason ?? r.error,
    checks, verdict: r.status === 'error' ? 'chua-kiem' : v, analyzedAt: r.analyzed_at,
  };
}
export function emptyAnalysis(status: 'pending' | 'error' = 'pending'): MktPostAnalysis {
  return { status, hook: null, hookType: null, hookTypeLabel: null, formula: null, formulaLabel: null, pillar: null, pillarLabel: null, format4a: null, cta: null, hookScore: null, reason: null, checks: [], verdict: 'chua-kiem', analyzedAt: null };
}

export async function analysisFor(ctx: ServerContext, postIds: string[]): Promise<Map<string, MktPostAnalysis>> {
  const out = new Map<string, MktPostAnalysis>();
  if (!postIds.length) return out;
  const t = await loadTaxonomy(ctx);
  const get = ctx.db.prepare('SELECT a.*, p.text AS ptext, p.title AS ptitle FROM mkt_post_analysis a JOIN mkt_posts p ON p.id = a.post_id WHERE a.post_id = ?');
  for (const id of postIds) {
    const r = (await get.get(id)) as (AnRow & { ptext: string; ptitle: string | null }) | undefined;
    if (r) out.set(id, toAnalysis(r, t, postHash({ text: r.ptext, title: r.ptitle })));
  }
  return out;
}

export interface RunDeps { runBot?: RunBot; now?: () => Date; delayMs?: number; sleep?: (ms: number) => Promise<void> }
export interface RunResult { picked: number; analyzed: number; botCalls: number; error: string | null }

/** Bot Nội dung; không có (NO_BOT/NO_KEY) thì dùng bot Chiến lược của Kho nội dung. */
export const defaultRunBot = (ctx: ServerContext): RunBot => async (input) => {
  let r = await runBotForRole(ctx, 'noi-dung', input);
  if (!r.ok && (r.code === 'NO_BOT' || r.code === 'NO_KEY')) {
    const s = resolveBot(ctx, 'strategist');
    if ('id' in s) r = await runBotById(ctx, s.id, input);
  }
  return r.ok ? { ok: true, text: r.text } : { ok: false, error: r.error };
};

/** Có bot dùng được cho phân tích: vai Nội dung hoặc bot Chiến lược. */
export function contentBotAvailable(ctx: ServerContext): boolean {
  return !!firstUsableBot(ctx.db, 'noi-dung') || 'id' in resolveBot(ctx, 'strategist');
}

export class Analyzer {
  running = false;
  lastRunAt: string | null = null;
  lastError: string | null = null;
  private readonly runBot: RunBot;
  private readonly now: () => Date;
  constructor(readonly ctx: ServerContext, private readonly deps: RunDeps = {}) {
    this.runBot = deps.runBot ?? defaultRunBot(ctx);
    this.now = deps.now ?? (() => new Date());
  }

  private async needs(p: PostRow, force: boolean): Promise<boolean> {
    if (force) return true;
    const r = (await this.ctx.db.prepare('SELECT text_hash, status, analyzed_at, tag_v FROM mkt_post_analysis WHERE post_id = ?').get(p.id)) as Pick<AnRow, 'text_hash' | 'status' | 'analyzed_at' | 'tag_v'> | undefined;
    if (!r) return true;
    if (r.text_hash !== postHash(p)) return true;
    if (r.status === 'error') return !r.analyzed_at || this.now().getTime() - Date.parse(r.analyzed_at) > RETRY_ERROR_MS;
    return (r.tag_v ?? 0) < TAG_V;
  }

  /** channelIds: chỉ lấy bài đã đăng của các kênh này (và bỏ bài sắp đăng), dùng cho "Gắn nhãn tất cả" theo phạm vi audit. */
  async candidates(scope: Exclude<MktAnalysisScope, 'post'>, limit?: number, channelIds?: string[]): Promise<PostRow[]> {
    const db = this.ctx.db;
    const since = new Date(this.now().getTime() - RECENT_DAYS * 86400_000).toISOString();
    const up = scope === 'recent' ? [] : ((await db.prepare(`SELECT ${COLS} FROM mkt_posts WHERE status IN ('scheduled','draft') ORDER BY sort_at`).all()) as PostRow[]);
    // 'all': mọi bài đã đăng. 'recent': 90 ngày + bài có tag_v cũ ở mọi tuổi (gắn lại dần), mới nhất trước.
    const rec = scope === 'upcoming' ? []
      : scope === 'all' ? ((await db.prepare(`SELECT ${COLS} FROM mkt_posts WHERE status NOT IN ('scheduled','draft') AND published_at IS NOT NULL ORDER BY published_at DESC`).all()) as PostRow[])
      : ((await db.prepare(`SELECT ${COLS} FROM mkt_posts WHERE status NOT IN ('scheduled','draft') AND published_at IS NOT NULL
          AND (published_at >= ? OR id IN (SELECT post_id FROM mkt_post_analysis WHERE tag_v < ?)) ORDER BY published_at DESC`).all(since, TAG_V)) as PostRow[]);
    const inScope = (p: PostRow) => !channelIds || channelIds.includes(p.channel_id);
    const all = await seqFilter([...(channelIds ? [] : up), ...rec.filter(inScope)], async (p) => await this.needs(p, false));
    return limit ? all.slice(0, limit) : all;
  }

  async pendingCount(): Promise<number> { return (await this.candidates('all')).length; }

  async run(o: { scope: MktAnalysisScope; postId?: string; limit?: number; channelIds?: string[] }): Promise<RunResult> {
    if (this.running) return { picked: 0, analyzed: 0, botCalls: 0, error: 'Đang có một lượt phân tích chạy.' };
    this.running = true;
    this.brands = null;
    try {
      let posts: PostRow[];
      if (o.scope === 'post') {
        const p = (await this.ctx.db.prepare(`SELECT ${COLS} FROM mkt_posts WHERE id = ?`).get(o.postId ?? '')) as PostRow | undefined;
        posts = p ? [p] : [];
      } else posts = await this.candidates(o.scope, o.limit, o.channelIds);
      const res = await this.analyze(posts);
      this.lastError = res.error;
      return res;
    } finally {
      this.running = false;
      this.lastRunAt = this.now().toISOString();
    }
  }

  /** Phân tích một danh sách bài (bỏ qua việc chọn). Không kiểm cờ running: chỉ gọi từ run(). */
  async analyze(posts: PostRow[]): Promise<RunResult> {
    const t = await loadTaxonomy(this.ctx);
    const res: RunResult = { picked: posts.length, analyzed: 0, botCalls: 0, error: null };
    const todo: PostRow[] = [];
    let inducted = false;
    for (const p of posts) {
      if (!p.text.trim()) { await this.save(p, t, null, 'Không có nội dung'); res.analyzed++; } else todo.push(p);
    }
    for (let i = 0; i < todo.length; i += BATCH) {
      const batch = todo.slice(i, i + BATCH);
      const pp: PromptPost[] = await seqMap(batch, async (p, k) => ({ n: k + 1, text: p.text, isTony: await this.own(p) }));
      if (!inducted) {
        inducted = true;
        try { if (await needsInduction(this.ctx)) await induceTopics(this.ctx, this.runBot, this.now); } catch (e) { this.ctx.log(`analysis topics: ${(e as Error).message}`); }
      }
      const topics = await listTopics(this.ctx);
      const topicKeys = topics.map((x) => x.key);
      const { system, prompt } = buildPrompt(pp, t, topics);
      if (i > 0 && this.deps.delayMs) await (this.deps.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))))(this.deps.delayMs);
      res.botCalls++;
      const r = await this.runBot({ system, prompt });
      if (!r.ok) { res.error = cleanLine(r.error, 200); break; } // hết lượt / bot lỗi: giữ nguyên, lần sau làm tiếp
      const j = firstJsonObject(r.text) as { items?: unknown } | undefined;
      const items = Array.isArray(j?.items) ? (j!.items as unknown[]) : [];
      const byId = new Map<number, Awaited<ReturnType<typeof validateItem>>>();
      for (const it of items) {
        const id = (it as { id?: unknown })?.id;
        if (typeof id === 'number') byId.set(id, validateItem(it, t, topicKeys));
      }
      await seqEach(batch, async (p, k) => {
                        const it = byId.get(k + 1);
                        if (it) { await this.save(p, t, it, null); res.analyzed++; } else await this.saveError(p, byId.has(k + 1) ? 'Bot trả mã không hợp lệ.' : 'Bot không trả kết quả cho bài này.');
                      });
    }
    return res;
  }

  private async recentHooks(p: PostRow): Promise<string[]> {
    const ref = p.published_at ?? p.sort_at;
    const from = new Date(Date.parse(ref) - 14 * 86400_000).toISOString();
    const rows = (await this.ctx.db.prepare(
          `SELECT a.hook FROM mkt_post_analysis a JOIN mkt_posts q ON q.id = a.post_id
       WHERE q.channel_id = ? AND q.id != ? AND q.status IN ('published','partial') AND q.published_at >= ? AND q.published_at <= ? AND a.hook IS NOT NULL AND a.status = 'done'`,
        ).all(p.channel_id, p.id, from, ref)) as Array<{ hook: string }>;
    return rows.map((r) => r.hook);
  }

  private brands: Awaited<ReturnType<typeof brandOfChannels>> | null = null;
  /** Bài của kênh "của mình" (kênh thuộc một brand trong hồ sơ Brain). */
  private async own(p: PostRow): Promise<boolean> {
    this.brands ??= await brandOfChannels(this.ctx);
    return await isOwnChannel(this.ctx, { id: p.channel_id, name: p.channel_name }, this.brands);
  }

  private async save(p: PostRow, t: Taxonomy, it: Awaited<ReturnType<typeof validateItem>>, empty: string | null): Promise<void> {
    const tony = await this.own(p);
    const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
    const firstLine = norm(p.text.split('\n').find((l) => l.trim()) ?? '');
    const botHook = it?.hook ? norm(it.hook) : '';
    const hook = empty ? null : botHook && norm(p.text).includes(botHook) ? botHook : firstLine || null;
    const pillar = tony && it?.pillar != null ? it.pillar : null;
    const checks: MktCheck[] = empty
      ? [{ key: 'co-noi-dung', label: 'Có nội dung', ok: false, note: empty }]
      : runChecks({ text: p.text, title: p.title, postType: p.post_type, source: p.source, isTony: tony, hook, hookType: it?.hook_type ?? null, cta: it?.cta ?? null, pillar, recentHooks: await this.recentHooks(p) });
    const verdict = empty ? 'can-sua' : verdictOf(checks);
    await this.ctx.db.prepare(
            `INSERT OR REPLACE INTO mkt_post_analysis (post_id, text_hash, status, hook, hook_type, formula, pillar, format4a, cta, hook_score, reason, checks_json, verdict, error, analyzed_at, topic, story_format, tactics_json, tag_v)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,?,?,?,?,?)`,
          ).run(p.id, postHash(p), 'done', hook, it?.hook_type ?? null, it?.formula ?? null, pillar, it?.format4a ?? null, it?.cta ? cleanLine(it.cta, 300) : null,
            it?.hook_score ?? null, it?.reason ? cleanLine(it.reason, 400) : null, JSON.stringify(checks), verdict, this.now().toISOString(),
            it?.topic ?? null, it?.story_format ?? null, it ? JSON.stringify(it.tactics) : null, TAG_V);
    void t;
  }

  private async saveError(p: PostRow, msg: string): Promise<void> {
    await this.ctx.db.prepare(
            `INSERT OR REPLACE INTO mkt_post_analysis (post_id, text_hash, status, checks_json, verdict, error, analyzed_at) VALUES (?,?,?,?,?,?,?)`,
          ).run(p.id, postHash(p), 'error', '[]', 'chua-kiem', msg, this.now().toISOString());
  }
}

const instances = new WeakMap<ServerContext, Analyzer>();
export function getAnalyzer(ctx: ServerContext, deps?: RunDeps): Analyzer {
  let a = instances.get(ctx);
  if (!a) { a = new Analyzer(ctx, { delayMs: 7000, ...deps }); instances.set(ctx, a); }
  return a;
}
export function setAnalyzerForTest(ctx: ServerContext, a: Analyzer): void { instances.set(ctx, a); }
