// Thao tác lên quảng cáo (tắt, bật, đổi ngân sách ngày) và chế độ agent. Chỉ ghi được với tài khoản nối Composio.
// Không bao giờ xoá/lưu trữ (DELETED/ARCHIVED) và không bao giờ tự bật lại quảng cáo.
import type { AgentTask, MktAdAgent, MktAdOp, MktAdOpCreate, MktPatchAdAgent } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { ComposioError } from '../composio/client.js';
import type { ComposioService } from '../composio/service.js';
import { AgentTaskError, dispatchAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import { enableActsAsOwner, type BotDeps } from '../thumbnails/bot.js';
import { adsManagerUrl, type AdsSync } from './ads.js';
import { currencyOffset, toMinor } from './ads-composio.js';
import { MarketingError, dayIn, fmtMoney } from './util.js';
import { THRESHOLDS } from './rules.js';
import { botById } from '../bots/store.js';
import { seqMap } from "../lib/seq.js";

export const AUTO_UP_COOLDOWN_MS = 3 * 86400_000;
const PAUSED = new Set(['PAUSED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED']);

interface AccRow {
  id: string; external_id: string; name: string; currency: string; timezone: string; enabled: number; target_cpa: number | null; monthly_budget: number | null;
  source: 'rocket' | 'composio'; composio_account_id: string | null; agent_mode: 'manual' | 'approve' | 'auto'; agent_bot_id: string | null;
  max_step_pct: number; max_daily_budget: number | null; agent_last_review_day: string | null;
}
interface ActRow {
  id: number; account_id: string; level: 'campaign' | 'adset'; entity_external_id: string; entity_name: string; kind: 'pause' | 'resume' | 'budget';
  from_budget: number | null; to_budget: number | null; reason: string; source: 'owner' | 'rule' | 'bot'; bot_name: string | null; rec_id: number | null;
  status: 'pending' | 'applied' | 'failed' | 'rejected'; error: string | null; created_at: string; decided_at: string | null; applied_at: string | null;
}
interface Cur { name: string; status: string; budget: number | null }

export interface ActionsDeps { bot?: BotDeps; agent?: AgentTaskDeps }

export class AdsActions {
  constructor(private ctx: ServerContext, private now: () => Date, private ads: AdsSync, private composio: () => ComposioService, private deps: () => ActionsDeps = () => ({})) {}
  private get db() { return this.ctx.db; }
  private async acc(id: string): Promise<AccRow | undefined> { return (await this.db.prepare('SELECT * FROM mkt_ad_accounts WHERE id = ?').get(id)) as AccRow | undefined; }
  private async need(id: string): Promise<AccRow> {
    const a = await this.acc(id);
    if (!a) throw new MarketingError('Không tìm thấy tài khoản quảng cáo.', 404);
    return a;
  }
  private async needWritable(id: string): Promise<AccRow> {
    const a = await this.need(id);
    if (a.source !== 'composio') throw new MarketingError('Tài khoản này chỉ đọc (nối qua Rocket). Nối tài khoản quảng cáo bằng Composio để tắt/bật và đổi ngân sách.', 400);
    return a;
  }

  // ── Chuyển dữ liệu ──────────────────────────────────────────────────────
  private botName(id: string | null): string | null {
    if (!id) return null;
    return (botById(this.db, id) as { name: string } | undefined)?.name ?? null;
  }
  agentOf(a: AccRow): MktAdAgent {
    return { mode: a.agent_mode, botId: a.agent_bot_id, botName: this.botName(a.agent_bot_id), maxStepPct: a.max_step_pct, maxDailyBudget: a.max_daily_budget, lastReviewDay: a.agent_last_review_day };
  }
  async pendingCount(accountId: string): Promise<number> {
    return ((await this.db.prepare("SELECT COUNT(*) AS n FROM mkt_ad_actions WHERE account_id = ? AND status = 'pending'").get(accountId)) as { n: number }).n;
  }
  private async toOp(r: ActRow): Promise<MktAdOp> {
    const a = await this.acc(r.account_id);
    return {
      id: r.id, accountId: r.account_id, accountName: a?.name ?? r.account_id, currency: a?.currency ?? 'VND', level: r.level,
      entityExternalId: r.entity_external_id, entityName: r.entity_name, kind: r.kind, fromBudget: r.from_budget, toBudget: r.to_budget,
      reason: r.reason, source: r.source, botName: r.bot_name, status: r.status, error: r.error, createdAt: r.created_at, decidedAt: r.decided_at, appliedAt: r.applied_at,
      adsManagerUrl: adsManagerUrl(a?.external_id ?? r.account_id, r.level, r.entity_external_id),
    };
  }
  private async row(id: number): Promise<ActRow> {
    const r = (await this.db.prepare('SELECT * FROM mkt_ad_actions WHERE id = ?').get(id)) as ActRow | undefined;
    if (!r) throw new MarketingError('Không tìm thấy thao tác.', 404);
    return r;
  }

  async list(f: { accountId?: string; status?: string } = {}): Promise<MktAdOp[]> {
    const where: string[] = []; const args: (string | number)[] = [];
    if (f.accountId) { where.push('account_id = ?'); args.push(f.accountId); }
    if (f.status) { where.push('status = ?'); args.push(f.status); }
    args.push(100);
    const rows = (await this.db.prepare(`SELECT * FROM mkt_ad_actions ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC, id DESC LIMIT ?`).all(...args)) as ActRow[];
    return await seqMap(rows, async (r) => await this.toOp(r));
  }
  async get(id: number): Promise<MktAdOp> { return await this.toOp(await this.row(id)); }

  // ── Trạng thái hiện tại của đối tượng ────────────────────────────────────
  private async current(a: AccRow, level: 'campaign' | 'adset', id: string): Promise<Cur> {
    const r = (await this.db.prepare('SELECT name, status, daily_budget FROM mkt_ad_daily WHERE account_id = ? AND level = ? AND external_id = ? ORDER BY day DESC LIMIT 1').get(a.id, level, id)) as { name: string; status: string; daily_budget: number | null } | undefined;
    if (!r) throw new MarketingError(`Không thấy ${level === 'campaign' ? 'chiến dịch' : 'nhóm quảng cáo'} ${id} trong dữ liệu đã đồng bộ. Đồng bộ lại rồi thử lại.`, 404);
    return { name: r.name, status: r.status, budget: r.daily_budget };
  }

  /** Kiểm tra thao tác hợp lệ với trạng thái hiện tại; trả ngân sách hiện tại. */
  private async validate(a: AccRow, level: 'campaign' | 'adset', id: string, kind: MktAdOpCreate['kind'], toBudget: number | undefined): Promise<Cur> {
    if (!/^\d+$/.test(id)) throw new MarketingError('Mã chiến dịch/nhóm quảng cáo không hợp lệ.');
    const cur = await this.current(a, level, id);
    const st = cur.status.toUpperCase();
    if (kind === 'pause' && PAUSED.has(st)) throw new MarketingError(`"${cur.name}" đang tạm dừng rồi.`);
    if (kind === 'resume' && st === 'ACTIVE') throw new MarketingError(`"${cur.name}" đang chạy rồi.`);
    if (kind === 'budget') {
      if (toBudget === undefined || !(toBudget > 0)) throw new MarketingError('Nhập ngân sách ngày mới lớn hơn 0.');
      if (cur.budget === null) throw new MarketingError(`"${cur.name}" không có ngân sách ngày ở cấp này (đang dùng ngân sách trọn đời hoặc ngân sách đặt ở cấp khác) nên không đổi được từ đây.`);
      if (toMinor(toBudget, a.currency) === toMinor(cur.budget, a.currency)) throw new MarketingError('Ngân sách mới trùng ngân sách hiện tại.');
      if (toMinor(toBudget, a.currency) < 1) throw new MarketingError('Ngân sách mới quá nhỏ.');
    }
    return cur;
  }

  private async insert(a: AccRow, level: 'campaign' | 'adset', id: string, cur: Cur, kind: MktAdOpCreate['kind'], toBudget: number | null, reason: string, source: ActRow['source'], botName: string | null, recId: number | null, status: 'pending' | 'applied'): Promise<number> {
    const iso = this.now().toISOString();
    const r = await this.db.prepare(
          `INSERT INTO mkt_ad_actions (account_id, level, entity_external_id, entity_name, kind, from_budget, to_budget, reason, source, bot_name, rec_id, status, created_at, decided_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(a.id, level, id, cur.name, kind, kind === 'budget' ? cur.budget : null, kind === 'budget' ? toBudget : null, reason.slice(0, 1000), source, botName, recId, status, iso, status === 'pending' ? null : iso);
    return Number(r.lastInsertRowid);
  }

  // ── Áp dụng lên Meta (qua Composio) ─────────────────────────────────────
  private async apply(actionId: number): Promise<MktAdOp> {
    const r = await this.row(actionId);
    const a = await this.need(r.account_id);
    const iso = () => this.now().toISOString();
    const fail = async (msg: string) => {
      await this.db.prepare("UPDATE mkt_ad_actions SET status = 'failed', error = ?, decided_at = COALESCE(decided_at, ?) WHERE id = ?").run(msg.slice(0, 400), iso(), actionId);
      return await this.get(actionId);
    };
    if (a.source !== 'composio' || !a.composio_account_id) return await fail('Tài khoản này không ghi được (không nối Composio).');
    const svc = this.composio();
    const client = svc.client();
    if (!client) return await fail('Chưa nhập API key Composio.');
    try {
      const o = { connectedAccountId: a.composio_account_id, userId: await svc.accountUserId(client, a.composio_account_id) };
      if (r.kind === 'budget') {
        if (r.to_budget === null) return await fail('Thiếu ngân sách mới.');
        const minor = toMinor(r.to_budget, a.currency);
        const p = await client.proxy({ ...o, endpoint: `/${r.entity_external_id}?daily_budget=${minor}`, method: 'POST' });
        const err = (p.data as any)?.error;
        if (p.status >= 400 || err) return await fail(`Meta từ chối: ${String(err?.message ?? err ?? `mã ${p.status}`).slice(0, 300)}`);
        if ((p.data as any)?.success === false) return await fail('Meta không nhận thay đổi ngân sách.');
      } else {
        const data: any = await client.execute('METAADS_SET_AD_OBJECT_STATUS', { object_id: r.entity_external_id, status: r.kind === 'pause' ? 'PAUSED' : 'ACTIVE' }, o);
        if (data?.error || data?.success === false) return await fail(`Meta từ chối: ${String(data?.error?.message ?? data?.error ?? 'không rõ lý do').slice(0, 300)}`);
      }
    } catch (e) {
      return await fail(e instanceof ComposioError ? e.message : 'Lỗi không rõ khi gọi Meta qua Composio.');
    }
    const at = iso();
    await this.db.transaction(async () => {
            await this.db.prepare("UPDATE mkt_ad_actions SET status = 'applied', error = NULL, applied_at = ?, decided_at = COALESCE(decided_at, ?) WHERE id = ?").run(at, at, actionId);
            // Cập nhật dòng mới nhất để UI thấy ngay, không đợi lượt đồng bộ.
            const last = (await this.db.prepare('SELECT day FROM mkt_ad_daily WHERE account_id = ? AND level = ? AND external_id = ? ORDER BY day DESC LIMIT 1').get(a.id, r.level, r.entity_external_id)) as { day: string } | undefined;
            if (last) {
              if (r.kind === 'budget') await this.db.prepare('UPDATE mkt_ad_daily SET daily_budget = ? WHERE account_id = ? AND level = ? AND external_id = ? AND day = ?').run(r.to_budget, a.id, r.level, r.entity_external_id, last.day);
              else await this.db.prepare('UPDATE mkt_ad_daily SET status = ? WHERE account_id = ? AND level = ? AND external_id = ? AND day = ?').run(r.kind === 'pause' ? 'PAUSED' : 'ACTIVE', a.id, r.level, r.entity_external_id, last.day);
            }
            if (r.rec_id !== null) await this.db.prepare("UPDATE mkt_ad_recs SET status = 'done', done_at = ?, snoozed_until = NULL, updated_at = ? WHERE id = ? AND status IN ('open','snoozed')").run(at, at, r.rec_id);
          })();
    return await this.get(actionId);
  }

  // ── Chủ thao tác: áp dụng ngay ──────────────────────────────────────────
  async create(accountId: string, input: MktAdOpCreate): Promise<MktAdOp> {
    const a = await this.needWritable(accountId);
    const cur = await this.validate(a, input.level, input.entityExternalId, input.kind, input.toBudget);
    const id = await this.insert(a, input.level, input.entityExternalId, cur, input.kind, input.toBudget ?? null, input.reason, 'owner', null, null, 'pending');
    return this.apply(id);
  }

  // ── Đề xuất từ luật hoặc bot, theo chế độ agent ─────────────────────────
  /** Lý do KHÔNG tự áp dụng được trong chế độ auto; null = được. */
  async autoBlock(a: AccRow, level: 'campaign' | 'adset', id: string, kind: MktAdOpCreate['kind'], from: number | null, to: number | null): Promise<string | null> {
    const pend = await this.db.prepare("SELECT 1 FROM mkt_ad_actions WHERE account_id = ? AND level = ? AND entity_external_id = ? AND status = 'pending' LIMIT 1").get(a.id, level, id);
    if (pend) return 'đối tượng này đã có thao tác đang chờ duyệt';
    if (kind === 'pause') return null;
    if (kind === 'resume') return 'bật lại quảng cáo luôn cần chủ duyệt';
    if (from === null || to === null || from <= 0) return 'không rõ ngân sách hiện tại';
    const pct = (Math.abs(to - from) / from) * 100;
    if (pct > a.max_step_pct + 0.01) return `đổi ${pct.toFixed(0)}% vượt giới hạn ${a.max_step_pct}% mỗi lần`;
    if (a.max_daily_budget !== null && to > a.max_daily_budget + 1e-9) return `ngân sách mới ${fmtMoney(to, a.currency)} vượt trần ${fmtMoney(a.max_daily_budget, a.currency)}`;
    if (to > from) {
      const since = new Date(this.now().getTime() - AUTO_UP_COOLDOWN_MS).toISOString();
      const recent = await this.db.prepare("SELECT 1 FROM mkt_ad_actions WHERE account_id = ? AND level = ? AND entity_external_id = ? AND kind = 'budget' AND status = 'applied' AND source != 'owner' AND to_budget > from_budget AND applied_at >= ? LIMIT 1").get(a.id, level, id, since);
      if (recent) return 'đã tự tăng ngân sách trong 3 ngày qua';
    }
    return null;
  }

  /**
   * source rule/bot. Trả null khi luật gặp chế độ manual (chỉ hiện khuyến nghị, không tạo thao tác).
   * Thao tác pending trùng (cùng đối tượng + loại) thì trả lại cái đang có, không tạo thêm.
   */
  async propose(accountId: string, input: MktAdOpCreate, who: { source: 'rule' | 'bot'; recId?: number | null }): Promise<MktAdOp | null> {
    const a = await this.needWritable(accountId);
    if (who.source === 'rule' && a.agent_mode === 'manual') return null;
    const cur = await this.validate(a, input.level, input.entityExternalId, input.kind, input.toBudget);
    const dup = (await this.db.prepare("SELECT id FROM mkt_ad_actions WHERE account_id = ? AND level = ? AND entity_external_id = ? AND kind = ? AND status = 'pending' LIMIT 1").get(a.id, input.level, input.entityExternalId, input.kind)) as { id: number } | undefined;
    if (dup) return await this.get(dup.id);
    const bot = who.source === 'bot' ? (this.botName(a.agent_bot_id) ?? 'bot') : null;
    const to = input.toBudget ?? null;
    let reason = input.reason;
    let apply = false;
    if (a.agent_mode === 'auto') {
      const why = await this.autoBlock(a, input.level, input.entityExternalId, input.kind, cur.budget, to);
      if (why === null) apply = true;
      else reason = `${reason}${reason ? ' ' : ''}(Chờ chủ duyệt vì ${why}.)`;
    }
    const id = await this.insert(a, input.level, input.entityExternalId, cur, input.kind, to, reason, who.source, bot, who.recId ?? null, 'pending');
    return apply ? this.apply(id) : await this.get(id);
  }

  async decide(id: number, decision: 'approve' | 'reject'): Promise<MktAdOp> {
    const r = await this.row(id);
    if (r.status !== 'pending') throw new MarketingError('Thao tác này đã được xử lý rồi.', 409);
    if (decision === 'reject') {
      await this.db.prepare("UPDATE mkt_ad_actions SET status = 'rejected', decided_at = ? WHERE id = ?").run(this.now().toISOString(), id);
      return await this.get(id);
    }
    await this.needWritable(r.account_id);
    return this.apply(id);
  }

  /** Sau mỗi lượt đồng bộ: khuyến nghị tắt/tăng ngân sách thành thao tác theo chế độ approve/auto. */
  async processRecs(accountId: string): Promise<number> {
    const a = await this.acc(accountId);
    if (!a || a.source !== 'composio' || a.agent_mode === 'manual' || !a.enabled) return 0;
    const recs = (await this.db.prepare("SELECT * FROM mkt_ad_recs WHERE account_id = ? AND status = 'open' AND action IN ('off_now','off','up') ORDER BY id").all(a.id)) as { id: number; level: 'campaign' | 'adset'; entity_external_id: string; action: string; reason: string }[];
    let made = 0;
    for (const rec of recs) {
      if (await this.db.prepare('SELECT 1 FROM mkt_ad_actions WHERE rec_id = ? LIMIT 1').get(rec.id)) continue;
      try {
        let input: MktAdOpCreate;
        if (rec.action === 'up') {
          const cur = await this.current(a, rec.level, rec.entity_external_id);
          if (cur.budget === null) continue;
          const step = Math.min(THRESHOLDS.upStep, a.max_step_pct / 100);
          const off = currencyOffset(a.currency);
          const to = off === 1 ? Math.round(cur.budget * (1 + step)) : Math.round(cur.budget * (1 + step) * 100) / 100;
          input = { level: rec.level, entityExternalId: rec.entity_external_id, kind: 'budget', toBudget: to, reason: rec.reason };
        } else {
          input = { level: rec.level, entityExternalId: rec.entity_external_id, kind: 'pause', reason: rec.reason };
        }
        if (await this.propose(a.id, input, { source: 'rule', recId: rec.id })) made++;
      } catch (e) {
        if (!(e instanceof MarketingError)) this.ctx.log(`ads-actions: ${(e as Error).message}`);
      }
    }
    return made;
  }

  // ── Cấu hình agent ──────────────────────────────────────────────────────
  async patchAgent(accountId: string, p: MktPatchAdAgent): Promise<void> {
    const a = await this.needWritable(accountId);
    if (p.botId !== undefined && p.botId !== null) {
      const bot = botById(this.db, p.botId) as { id: string; bot_id: string } | undefined;
      if (!bot) throw new MarketingError('Không thấy bot này. Chọn lại bot GenBot.', 404);
      // Bot gọi được MCP aios (ads_overview, ads_propose) chỉ khi bật "Acts as me".
      await enableActsAsOwner(bot.bot_id, this.deps().bot ?? {});
    }
    const sets: string[] = []; const args: unknown[] = [];
    if (p.mode !== undefined) { sets.push('agent_mode = ?'); args.push(p.mode); }
    if (p.botId !== undefined) { sets.push('agent_bot_id = ?'); args.push(p.botId); }
    if (p.maxStepPct !== undefined) { sets.push('max_step_pct = ?'); args.push(p.maxStepPct); }
    if (p.maxDailyBudget !== undefined) { sets.push('max_daily_budget = ?'); args.push(p.maxDailyBudget); }
    if (sets.length) await this.db.prepare(`UPDATE mkt_ad_accounts SET ${sets.join(', ')} WHERE id = ?`).run(...args, a.id);
  }

  // ── Giao việc cho bot ───────────────────────────────────────────────────
  reviewMessage(a: AccRow, note?: string): string {
    const m = (n: number) => fmtMoney(n, a.currency);
    const modeText = a.agent_mode === 'auto'
      ? `TỰ ĐỘNG: đề xuất của bạn được áp dụng ngay nếu nằm trong giới hạn, ngoài giới hạn thì chờ chủ duyệt`
      : a.agent_mode === 'approve' ? 'CHỦ DUYỆT: mọi đề xuất của bạn chờ chủ duyệt rồi mới chạy' : 'THỦ CÔNG: đề xuất của bạn chỉ được ghi lại để chủ xem, chưa chạy';
    return [
      `Xem quảng cáo Meta của tài khoản "${a.name}" (${a.id}, tiền tệ ${a.currency}) và đề xuất thao tác nếu cần.`,
      '',
      'Cách làm:',
      `1. Gọi MCP aios: ads_overview {accountId:"${a.id}", days:7} (thêm days:14 hoặc 30 nếu cần so sánh) để xem KPI, từng chiến dịch/nhóm quảng cáo, khuyến nghị đang mở và thao tác đang chờ.`,
      '2. Với đối tượng cần đổi, gọi ads_propose {accountId, level, entityExternalId, kind: pause | resume | budget, toBudget (khi budget), reason}. Lý do ghi bằng tiếng Việt, kèm số liệu lấy từ ads_overview.',
      '3. Báo lại chủ: đã đề xuất gì, vì sao, và kết quả (đã chạy hay chờ duyệt).',
      '',
      `Chế độ hiện tại: ${modeText}. Chế độ do chủ quyết định, ads_propose không phải lệnh chắc chắn chạy.`,
      `Giới hạn khi chạy tự động: tăng/giảm ngân sách tối đa ${a.max_step_pct}% mỗi lần${a.max_daily_budget !== null ? `, ngân sách ngày không vượt ${m(a.max_daily_budget)}` : ''}; mỗi đối tượng chỉ tự tăng ngân sách 1 lần mỗi 3 ngày; bật lại (resume) luôn cần chủ duyệt.`,
      a.target_cpa ? `Mục tiêu chi phí mỗi kết quả (CPA): ${m(a.target_cpa)}.` : 'Chủ chưa đặt mục tiêu CPA: đừng tự suy ra mục tiêu, chỉ nêu nhận xét.',
      '',
      'Lưu ý: không bịa số liệu, chỉ dùng số từ ads_overview. Không xoá hay lưu trữ gì. Chưa đủ dữ liệu (ít chi tiêu, ít kết quả, mới chạy dưới 3 ngày) thì không đề xuất tắt.',
      note?.trim() ? `\nGhi chú của chủ: ${note.trim().slice(0, 1000)}` : '',
    ].filter((x, i, arr) => x !== '' || arr[i - 1] !== '').join('\n');
  }

  /** Giao bot xem quảng cáo ngay (nút tay hoặc lượt hằng ngày). */
  async review(accountId: string, note?: string): Promise<AgentTask> {
    const a = await this.needWritable(accountId);
    if (!a.agent_bot_id) throw new MarketingError('Chưa chọn bot phân tích quảng cáo cho tài khoản này. Chọn bot ở phần Agent trước.');
    let task: AgentTask;
    try {
      task = await dispatchAgentTask(this.ctx, {
        kind: 'ads-review', subjectId: a.id, botId: a.agent_bot_id, note: note?.trim() ?? '', message: this.reviewMessage(a, note),
      }, this.deps().agent);
    } catch (e) {
      if (e instanceof AgentTaskError) throw new MarketingError(e.message, e.status);
      throw e;
    }
    if (task.status !== 'error') await this.db.prepare('UPDATE mkt_ad_accounts SET agent_last_review_day = ? WHERE id = ?').run(dayIn(this.now(), a.timezone), a.id);
    return task;
  }

  /** Sau lượt đồng bộ: mỗi ngày (giờ tài khoản) giao bot xem một lần khi chế độ ≠ manual và đã chọn bot. */
  async dailyReview(accountId: string): Promise<AgentTask | null> {
    const a = await this.acc(accountId);
    if (!a || a.source !== 'composio' || !a.enabled || a.agent_mode === 'manual' || !a.agent_bot_id) return null;
    if (a.agent_last_review_day === dayIn(this.now(), a.timezone)) return null;
    try { return await this.review(a.id, 'Lượt xem hằng ngày tự động.'); } catch (e) {
      this.ctx.log(`ads-actions: không giao được việc xem quảng cáo (${(e as Error).message})`);
      return null;
    }
  }

  /** Gộp bước sau đồng bộ cho một tài khoản. */
  async afterSync(accountId: string): Promise<void> {
    try { await this.processRecs(accountId); } catch (e) { this.ctx.log(`ads-actions: ${(e as Error).message}`); }
    await this.dailyReview(accountId);
  }
}
