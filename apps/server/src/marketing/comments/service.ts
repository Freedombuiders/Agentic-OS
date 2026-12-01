// Bình luận AI: quét bình luận mới của các Page đang bật, chạy quy tắc, tạo nháp (Duyệt) hoặc gửi (Tự động).
// Đọc/gửi qua Rocket AI MCP: list_page_posts, list_post_comments, reply_to_comment. Không có tool ẩn bình luận.
// AN TOÀN: chỉ deliver() mới gọi reply_to_comment; processor chỉ gọi deliver() khi Page ở chế độ 'auto'.
import {
  mktBotReplySchema, mktCommentRulesSchema,
  type MktComment, type MktCommentMode, type MktCommentRules, type MktCommentSettings, type MktCommentStatus, type MktCommentStep,
  type MktCommentTestResult, type MktPatchCommentSettings,
} from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { runBotById, type BotRunResult } from '../../bots/service.js';
import { RocketError, type RocketClient } from '../rocket.js';
import { MarketingError, arr, normIso } from '../util.js';
import { checkLimits, isStale } from './limits.js';
import { getMarketingService } from '../service.js';
import { describeOutcome, runPipeline, STEP_LABEL } from './rules.js';

export const POLL_MS = 3 * 60_000;
const POSTS_PER_PAGE = 8;
const COMMENTS_PER_POST = 50;

export interface CommentDeps {
  client: () => RocketClient | null;
  now?: () => Date;
  runBot?: (botId: string, input: { system: string; prompt: string }) => Promise<BotRunResult>;
}

interface ChannelRow { id: string; name: string; external_id: string; inbox_id: string | null; platform: string; status: string }
interface SettingsRow { channel_id: string; enabled: number; mode: MktCommentMode; enabled_since: string | null; config: string }
interface CommentRow {
  id: string; channel_id: string; post_id: string; author_id: string; author_name: string; text: string; created_at: string;
  status: MktCommentStatus; step: MktCommentStep | null; reason: string | null; rule_label: string | null; reply_text: string | null;
  error: string | null; decided_at: string | null; sent_at: string | null;
}

export interface RawComment { id: string; text: string; createdAt: string | null; authorId: string; authorName: string; own: boolean; pageReplied: boolean }

/** Đọc một bình luận từ kết quả Rocket; chịu được vài kiểu tên trường. */
/**
 * Bài từ list_page_posts. Rocket thật (đã đọc thử 01/12/2026) trả mảng theo Page:
 * [{ inboxId, pageId, pageName, error, posts: [{ id, createdTime, message, permalinkUrl }] }].
 * Vẫn nhận dạng phẳng { posts | items | data } hoặc mảng bài.
 */
export function postsOf(v: unknown): any[] {
  const list = arr(v, 'items', 'data', 'posts');
  return list.flatMap((x) => (x && typeof x === 'object' && Array.isArray((x as any).posts) ? (x as any).posts : [x]));
}

export function parseRawComment(r: any, pageExternalId: string): RawComment | null {
  const id = r?.id ?? r?.commentId;
  if (!id) return null;
  const from = r.from && typeof r.from === 'object' ? r.from : {};
  const authorId = String(from.id ?? r.authorId ?? r.fromId ?? '');
  return {
    id: String(id),
    text: String(r.message ?? r.text ?? r.content ?? ''),
    createdAt: normIso(r.createdAt ?? r.created_time ?? r.createdTime ?? null),
    authorId,
    authorName: String(from.name ?? r.authorName ?? r.fromName ?? ''),
    own: r.fromPage === true || r.isPage === true || r.isFromPage === true || r.isPageComment === true || (!!authorId && authorId === pageExternalId),
    pageReplied: r.pageReplied === true,
  };
}

const toComment = (r: CommentRow, names: Map<string, string>): MktComment => ({
  id: r.id, channelId: r.channel_id, channelName: names.get(r.channel_id) ?? r.channel_id, postId: r.post_id, authorName: r.author_name,
  text: r.text, createdAt: r.created_at, status: r.status, step: r.step, reason: r.reason, ruleLabel: r.rule_label,
  replyText: r.reply_text, error: r.error, decidedAt: r.decided_at, sentAt: r.sent_at,
});

/** Lấy JSON từ câu trả lời của bot (có thể bọc trong ```), kiểm bằng zod. null = sai định dạng. */
export function parseBotReply(text: string): { reply: string; skip: boolean } | null {
  const t = (text ?? '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(t)?.[1];
  const raw = (fenced ?? t).trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let obj: unknown;
  try { obj = JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
  const p = mktBotReplySchema.safeParse(obj);
  if (!p.success) return null;
  if (!p.data.skip && !p.data.reply) return null;
  return p.data;
}

export class CommentsService {
  private now: () => Date;
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;

  constructor(readonly ctx: ServerContext, private deps: CommentDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  // ── Cài đặt ──────────────────────────────────────────────────────────────
  private channels(): ChannelRow[] {
    return this.ctx.db.prepare("SELECT id, name, external_id, inbox_id, platform, status FROM mkt_channels WHERE platform = 'facebook' ORDER BY name COLLATE NOCASE").all() as ChannelRow[];
  }
  private rules(row: SettingsRow | undefined): MktCommentRules {
    let cfg: unknown = {};
    try { cfg = JSON.parse(row?.config || '{}'); } catch { /* dùng mặc định */ }
    const p = mktCommentRulesSchema.safeParse(cfg);
    return p.success ? p.data : mktCommentRulesSchema.parse({});
  }
  private settingsRow(id: string) {
    return this.ctx.db.prepare('SELECT * FROM mkt_comment_settings WHERE channel_id = ?').get(id) as SettingsRow | undefined;
  }
  private toSettings(ch: ChannelRow): MktCommentSettings {
    const row = this.settingsRow(ch.id);
    return {
      ...this.rules(row), channelId: ch.id, channelName: ch.name, enabled: !!row?.enabled, mode: row?.mode ?? 'review',
      enabledSince: row?.enabled_since ?? null, hasInbox: !!ch.inbox_id,
    };
  }
  listSettings(): MktCommentSettings[] { return this.channels().map((c) => this.toSettings(c)); }

  patchSettings(channelId: string, patch: MktPatchCommentSettings): MktCommentSettings {
    const ch = this.channels().find((c) => c.id === channelId);
    if (!ch) throw new MarketingError('Không tìm thấy Page Facebook.', 404);
    const row = this.settingsRow(channelId);
    const { enabled, mode, confirmAuto, ...rest } = patch;
    if (mode === 'auto' && (row?.mode ?? 'review') !== 'auto' && confirmAuto !== true) {
      throw new MarketingError('Chế độ Tự động cần xác nhận: bot sẽ trả lời thật trên Facebook không qua duyệt.');
    }
    if (enabled && !ch.inbox_id) throw new MarketingError('Page này chưa có hộp thư trên Rocket AI nên chưa trả lời bình luận được.');
    const rules = mktCommentRulesSchema.parse({ ...this.rules(row), ...rest });
    const wasOn = !!row?.enabled;
    const nextOn = enabled ?? wasOn;
    // Mốc bật: đặt khi bật (từ tắt sang bật). Bình luận trước mốc này không bao giờ được trả lời.
    const since = nextOn ? (wasOn ? row!.enabled_since : this.now().toISOString()) : (row?.enabled_since ?? null);
    const nextMode = mode ?? row?.mode ?? 'review';
    this.ctx.db.prepare(
      `INSERT INTO mkt_comment_settings (channel_id, enabled, mode, enabled_since, config) VALUES (?,?,?,?,?)
       ON CONFLICT(channel_id) DO UPDATE SET enabled=excluded.enabled, mode=excluded.mode, enabled_since=excluded.enabled_since, config=excluded.config`,
    ).run(channelId, nextOn ? 1 : 0, nextMode, since, JSON.stringify(rules));
    return this.toSettings(ch);
  }

  /** Ô "Thử quy tắc": đúng hàm của bộ chạy thật, không gọi bot, không gửi gì. */
  test(channelId: string, text: string, authorName: string, override?: MktCommentRules): MktCommentTestResult {
    const rules = override ?? this.rules(this.settingsRow(channelId));
    return describeOutcome(runPipeline({ text, authorName, rules }), text);
  }

  // ── Danh sách ────────────────────────────────────────────────────────────
  list(statuses: MktCommentStatus[], limit = 200): MktComment[] {
    const names = new Map(this.channels().map((c) => [c.id, c.name]));
    const q = `SELECT * FROM mkt_comments WHERE status IN (${statuses.map(() => '?').join(',')}) ORDER BY created_at DESC LIMIT ?`;
    return (this.ctx.db.prepare(q).all(...statuses, limit) as CommentRow[]).map((r) => toComment(r, names));
  }
  private row(id: string) { return this.ctx.db.prepare('SELECT * FROM mkt_comments WHERE id = ?').get(id) as CommentRow | undefined; }

  discard(id: string): void {
    const r = this.row(id);
    if (!r) throw new MarketingError('Không tìm thấy bình luận.', 404);
    if (!['draft', 'needs_review', 'failed'].includes(r.status)) throw new MarketingError('Bình luận này không còn ở trạng thái chờ.', 409);
    this.ctx.db.prepare("UPDATE mkt_comments SET status='discarded', decided_at=? WHERE id=?").run(this.now().toISOString(), id);
  }

  // ── Gửi ──────────────────────────────────────────────────────────────────
  /** Gửi trả lời công khai. Chỉ gọi từ: chủ bấm Duyệt (route) hoặc processor ở chế độ 'auto'. */
  async deliver(id: string, textOverride?: string): Promise<MktComment> {
    const r = this.row(id);
    if (!r) throw new MarketingError('Không tìm thấy bình luận.', 404);
    const text = (textOverride ?? r.reply_text ?? '').trim();
    if (!text) throw new MarketingError('Chưa có nội dung trả lời.');
    const ch = this.channels().find((c) => c.id === r.channel_id);
    if (!ch?.inbox_id) throw new MarketingError('Page chưa có hộp thư Rocket AI.', 409);
    const client = this.deps.client();
    if (!client) throw new MarketingError('Chưa kết nối Rocket AI.', 409);
    // Khoá nguyên tử: chỉ một lần chuyển draft/needs_review/failed → sending, nên không gửi hai lần.
    const lock = this.ctx.db.prepare("UPDATE mkt_comments SET status='sending', reply_text=? WHERE id=? AND status IN ('draft','needs_review','failed')").run(text, id);
    if (lock.changes === 0) throw new MarketingError('Bình luận này đã được xử lý.', 409);
    const names = new Map([[ch.id, ch.name]]);
    try {
      await client.callTool('reply_to_comment', { inboxId: ch.inbox_id, commentId: id, message: text, idempotencyKey: `aios-cmt-${id}` });
      this.ctx.db.prepare("UPDATE mkt_comments SET status='sent', sent_at=?, error=NULL WHERE id=?").run(this.now().toISOString(), id);
    } catch (e) {
      const msg = e instanceof RocketError ? e.message : 'Lỗi không rõ khi gửi.';
      this.ctx.db.prepare("UPDATE mkt_comments SET status='failed', error=? WHERE id=?").run(msg, id);
    }
    return toComment(this.row(id)!, names);
  }

  // ── Quét và xử lý ────────────────────────────────────────────────────────
  poll(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.pollAll().catch((e) => this.ctx.log(`comments: ${(e as Error).message}`)).finally(() => { this.running = null; });
    return this.running;
  }

  private async pollAll() {
    const client = this.deps.client();
    if (!client) return;
    for (const ch of this.channels()) {
      const s = this.settingsRow(ch.id);
      if (!s?.enabled || !s.enabled_since || !ch.inbox_id || ch.status === 'disconnected') continue;
      try { await this.pollChannel(client, ch, s); } catch (e) {
        if (e instanceof RocketError && e.kind === 'auth') return;
        this.ctx.log(`comments: ${ch.name}: ${(e as Error).message}`);
      }
    }
  }

  async pollChannel(client: RocketClient, ch: ChannelRow, s: SettingsRow) {
    const nowIso = this.now().toISOString();
    const posts = postsOf(await client.callTool('list_page_posts', { inboxId: ch.inbox_id!, type: 'published' })).slice(0, POSTS_PER_PAGE);
    const postText = new Map<string, string>();
    const ins = this.ctx.db.prepare(
      `INSERT OR IGNORE INTO mkt_comments (id, channel_id, post_id, author_id, author_name, text, created_at, status, seen_at)
       VALUES (?,?,?,?,?,?,?,'new',?)`,
    );
    for (const p of posts) {
      const postId = String(p.id ?? '');
      if (!postId) continue;
      postText.set(postId, String(p.message ?? p.text ?? ''));
      const list = arr(await client.callTool('list_post_comments', { inboxId: ch.inbox_id!, postId, since: s.enabled_since!, limit: COMMENTS_PER_POST }), 'items', 'data', 'comments');
      for (const raw of list) {
        const c = parseRawComment(raw, ch.external_id);
        if (!c || !c.createdAt) continue;
        const res = ins.run(c.id, ch.id, postId, c.authorId, c.authorName, c.text, c.createdAt, nowIso);
        if (res.changes === 0) continue; // đã thấy rồi: không xử lý lại
        // Quyết định ngay những trường hợp không bao giờ trả lời.
        if (c.own) this.mark(c.id, 'skipped', 'skip', 'Bình luận của chính Page');
        else if (c.createdAt < s.enabled_since!) this.mark(c.id, 'skipped', 'skip', 'Bình luận có từ trước khi bật');
        else if (c.pageReplied) this.mark(c.id, 'skipped', 'skip', 'Page đã trả lời bình luận này');
      }
    }
    await this.processPending(ch, postText);
  }

  private mark(id: string, status: MktCommentStatus, step: MktCommentStep | null, reason: string, extra: { reply?: string; label?: string } = {}) {
    this.ctx.db.prepare('UPDATE mkt_comments SET status=?, step=?, reason=?, reply_text=?, rule_label=?, decided_at=? WHERE id=?')
      .run(status, step, reason, extra.reply ?? null, extra.label ?? (step ? STEP_LABEL[step] : null), this.now().toISOString(), id);
  }

  /** Xử lý các bình luận 'new' của một Page, cũ trước. */
  async processPending(ch: ChannelRow, postText: Map<string, string> = new Map()) {
    const s = this.settingsRow(ch.id);
    if (!s?.enabled) return;
    const pending = this.ctx.db.prepare("SELECT * FROM mkt_comments WHERE channel_id = ? AND status = 'new' ORDER BY created_at").all(ch.id) as CommentRow[];
    for (const c of pending) await this.processOne(ch, c, postText.get(c.post_id) ?? '');
  }

  private usage(c: CommentRow) {
    const hourAgo = new Date(this.now().getTime() - 3_600_000).toISOString();
    const n = (sql: string, ...a: unknown[]) => (this.ctx.db.prepare(sql).get(...a) as { n: number }).n;
    return {
      pageRepliesLastHour: n("SELECT COUNT(*) n FROM mkt_comments WHERE channel_id=? AND status IN ('draft','sending','sent') AND decided_at >= ?", c.channel_id, hourAgo),
      authorRepliesOnPost: c.author_id
        ? n("SELECT COUNT(*) n FROM mkt_comments WHERE channel_id=? AND post_id=? AND author_id=? AND id != ? AND status IN ('draft','sending','sent')", c.channel_id, c.post_id, c.author_id, c.id)
        : 0,
    };
  }

  async processOne(ch: ChannelRow, c: CommentRow, postText: string) {
    const s = this.settingsRow(ch.id);
    if (!s?.enabled || !s.enabled_since) return;
    // Hàng rào cuối: không bao giờ xử lý bình luận có từ trước khi bật.
    if (c.created_at < s.enabled_since) return this.mark(c.id, 'skipped', 'skip', 'Bình luận có từ trước khi bật');
    const nowSec = this.now().getTime() / 1000;
    if (isStale(new Date(c.created_at).getTime() / 1000, nowSec)) return this.mark(c.id, 'skipped', 'skip', 'Bình luận cũ');
    const rules = this.rules(s);
    const outcome = runPipeline({ text: c.text, authorName: c.author_name, rules });

    if (outcome.step === 'spam' || outcome.step === 'complaint') {
      return this.mark(c.id, 'needs_review', outcome.step, outcome.reason);
    }
    if (outcome.step === 'skip') return this.mark(c.id, 'skipped', 'skip', outcome.reason);

    const verdict = checkLimits(rules, this.usage(c));
    if (!verdict.ok) {
      if (verdict.kind === 'defer') return; // giữ 'new', xét lại lượt sau (đến khi quá cũ)
      return this.mark(c.id, 'skipped', 'skip', verdict.reason);
    }

    let reply = '';
    let label: string | undefined;
    if (outcome.step === 'template') {
      reply = outcome.replyText;
      label = `Mẫu "${outcome.template.name}"`;
      const next = { ...rules, templates: rules.templates.map((t) => (t.id === outcome.template.id ? { ...t, uses: t.uses + 1 } : t)) };
      this.ctx.db.prepare('UPDATE mkt_comment_settings SET config=? WHERE channel_id=?').run(JSON.stringify(next), ch.id);
    } else {
      const bot = await this.askBot(rules.botId!, c, postText, ch.name);
      if (bot.kind === 'error') return this.mark(c.id, 'needs_review', 'agent', bot.message, { label: 'Bot' });
      if (bot.kind === 'skip') return this.mark(c.id, 'skipped', 'agent', 'Bot cho rằng không cần trả lời', { label: 'Bot' });
      reply = bot.reply;
      label = 'Bot';
    }
    if (!reply.trim()) return this.mark(c.id, 'needs_review', outcome.step, 'Câu trả lời rỗng');

    this.mark(c.id, 'draft', outcome.step, outcome.reason, { reply, label });
    // Chỉ chế độ Tự động mới gửi ngay. Duyệt: dừng ở nháp, chờ chủ.
    if (s.mode === 'auto') await this.deliver(c.id);
  }

  private async askBot(botId: string, c: CommentRow, postText: string, pageName: string):
    Promise<{ kind: 'ok'; reply: string } | { kind: 'skip' } | { kind: 'error'; message: string }> {
    const system = [
      `Bạn là người quản lý Page Facebook "${pageName}" và trả lời bình luận của khách bằng tiếng Việt, ngắn gọn, thân thiện, không hứa điều không chắc, không đưa liên kết.`,
      'Chỉ trả về MỘT đối tượng JSON, không thêm chữ nào khác: {"reply": "câu trả lời", "skip": false}.',
      'Nếu không nên trả lời (không phải câu hỏi, thiếu thông tin, nhạy cảm) trả {"reply": "", "skip": true}.',
    ].join('\n');
    const prompt = `Bài viết:\n${postText.slice(0, 1500) || '(không có nội dung)'}\n\nBình luận của ${c.author_name || 'khách'}:\n${c.text.slice(0, 1000)}`;
    const run = this.deps.runBot ?? ((id, input) => runBotById(this.ctx, id, input));
    const res = await run(botId, { system, prompt });
    if (!res.ok) return { kind: 'error', message: `Bot lỗi: ${res.error}` };
    const parsed = parseBotReply(res.text);
    if (!parsed) return { kind: 'error', message: 'Bot trả sai định dạng JSON nên chưa có câu trả lời.' };
    if (parsed.skip) return { kind: 'skip' };
    return { kind: 'ok', reply: parsed.reply };
  }

  // ── Vòng đời ─────────────────────────────────────────────────────────────
  start() {
    this.stop();
    this.timer = setInterval(() => void this.poll(), POLL_MS);
    this.timer.unref();
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  async idle() { await this.running; }
}

let shared: CommentsService | null = null;
export function getCommentsService(ctx: ServerContext): CommentsService {
  if (!shared || shared.ctx !== ctx) {
    shared = new CommentsService(ctx, { client: () => getMarketingService(ctx).client() });
  }
  return shared;
}
