// Quảng cáo (chỉ đọc): tài khoản, số liệu theo ngày, tổng quan, khuyến nghị. Rocket không có công cụ ghi quảng cáo.
import type {
  MktAdAccountFull, MktAdEntity, MktAdKpis, MktAdRecommendation, MktAdsOverview, MktPatchAdAccount,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { RocketClient } from './rocket.js';
import { arr, addDays, dayIn, dayRange, daysInMonth, num, numOrNull, DEFAULT_TZ } from './util.js';
import { evaluate, THRESHOLDS, type RuleObject } from './rules.js';
import { MarketingError } from './util.js';
import type { ComposioService } from '../composio/service.js';
import { ComposioAdsSync, dropRocketDuplicates } from './ads-composio.js';
import { seqMap } from "../lib/seq.js";

const HISTORY_DAYS = 30;
const ADSET_DAYS = 7;
const REFRESH_DAYS = 3;

interface AccRow {
  id: string; external_id: string; name: string; currency: string; timezone: string; result_type: string | null;
  enabled: number; target_cpa: number | null; monthly_budget: number | null; last_synced_at: string | null; sync_error: string | null;
  source: 'rocket' | 'composio'; composio_account_id: string | null; agent_mode: 'manual' | 'approve' | 'auto'; agent_bot_id: string | null;
  max_step_pct: number; max_daily_budget: number | null; agent_last_review_day: string | null;
}
interface DailyRow {
  account_id: string; level: 'campaign' | 'adset'; external_id: string; day: string; name: string; parent_external_id: string | null;
  parent_name: string | null; status: string; daily_budget: number | null; lifetime_budget: number | null;
  spend: number; impressions: number; clicks: number; results: number;
}
interface RecRow {
  id: number; account_id: string; level: 'campaign' | 'adset'; entity_external_id: string; entity_name: string; action: MktAdRecommendation['action'];
  rule: string; reason: string; status: 'open' | 'done' | 'snoozed' | 'expired'; created_at: string; updated_at: string; last_seen_at: string;
  snoozed_until: string | null; done_at: string | null;
}

export function kpisOf(t: { spend: number; impressions: number; clicks: number; results: number }): MktAdKpis {
  return {
    ...t,
    cpa: t.results > 0 ? t.spend / t.results : null,
    ctr: t.impressions > 0 ? (t.clicks / t.impressions) * 100 : null,
    cpc: t.clicks > 0 ? t.spend / t.clicks : null,
    cpm: t.impressions > 0 ? (t.spend / t.impressions) * 1000 : null,
  };
}
const zero = () => ({ spend: 0, impressions: 0, clicks: 0, results: 0 });
const add = (a: Awaited<ReturnType<typeof zero>>, r: { spend: number; impressions: number; clicks: number; results: number }) => {
  a.spend += r.spend; a.impressions += r.impressions; a.clicks += r.clicks; a.results += r.results;
  return a;
};

export function adsManagerUrl(externalAccountId: string, level: 'campaign' | 'adset', id: string): string {
  const act = externalAccountId.replace(/\D/g, '');
  return level === 'campaign'
    ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${act}&selected_campaign_ids=${id}`
    : `https://adsmanager.facebook.com/adsmanager/manage/adsets?act=${act}&selected_adset_ids=${id}`;
}

const toAccount = (r: AccRow) => ({
  id: r.id, externalId: r.external_id, name: r.name, currency: r.currency, timezone: r.timezone, resultType: r.result_type,
  enabled: !!r.enabled, targetCpa: r.target_cpa, monthlyBudget: r.monthly_budget, lastSyncedAt: r.last_synced_at, syncError: r.sync_error,
});

export class AdsSync {
  readonly composioSync: ComposioAdsSync;
  /** Chạy sau khi đánh giá khuyến nghị của một tài khoản Composio (tạo thao tác theo chế độ agent, giao bot). Do MarketingService gắn. */
  afterEvaluate: ((accountId: string) => Promise<void>) | null = null;
  /** Cho biết agent của tài khoản (do AdsActions cung cấp, gắn bởi MarketingService). */
  agentOf: ((a: AccRow) => MktAdAccountFull['agent']) | null = null;
  pendingOf: ((accountId: string) => Promise<number>) | null = null;

  constructor(private ctx: ServerContext, private now: () => Date, private client: () => RocketClient | null, private composio: () => ComposioService) {
    this.composioSync = new ComposioAdsSync(ctx, now, composio);
  }
  private get db() { return this.ctx.db; }

  /** Có nguồn quảng cáo nào dùng được: token Rocket hoặc API key Composio. */
  hasSource(): boolean { return !!this.client() || this.composioSync.available(); }

  // ── Tài khoản ────────────────────────────────────────────────────────────
  private async toFull(r: AccRow): Promise<MktAdAccountFull> {
    return {
      ...toAccount(r), source: r.source, canWrite: r.source === 'composio',
      agent: this.agentOf?.(r) ?? { mode: r.agent_mode, botId: r.agent_bot_id, botName: null, maxStepPct: r.max_step_pct, maxDailyBudget: r.max_daily_budget, lastReviewDay: r.agent_last_review_day },
      pendingActions: await this.pendingOf?.(r.id) ?? 0,
    };
  }
  async fullAccount(id: string): Promise<MktAdAccountFull> {
    const r = await this.acc(id);
    if (!r) throw new MarketingError('Không tìm thấy tài khoản quảng cáo.', 404);
    return await this.toFull(r);
  }

  /** Composio trước, rồi tài khoản chi nhiều trong 30 ngày trước. Chỉ hiện nguồn đang có khoá. */
  async listAccounts(): Promise<MktAdAccountFull[]> {
    const rocket = !!this.client();
    const comp = this.composioSync.available();
    const from = addDays(dayIn(this.now(), DEFAULT_TZ), -29);
    const spend = new Map(((await this.db.prepare("SELECT account_id, SUM(spend) AS s FROM mkt_ad_daily WHERE level = 'campaign' AND day >= ? GROUP BY account_id").all(from)) as { account_id: string; s: number }[]).map((r) => [r.account_id, r.s]));
    return await seqMap(((await this.db.prepare('SELECT * FROM mkt_ad_accounts').all()) as AccRow[])
              .filter((r) => (r.source === 'composio' ? comp : rocket))
              .sort((x, y) => (x.source === y.source ? 0 : x.source === 'composio' ? -1 : 1) || (spend.get(y.id) ?? 0) - (spend.get(x.id) ?? 0) || x.name.localeCompare(y.name)), async (r) => await this.toFull(r));
  }
  private async acc(id: string): Promise<AccRow | undefined> {
    return (await this.db.prepare('SELECT * FROM mkt_ad_accounts WHERE id = ?').get(id)) as AccRow | undefined;
  }

  async patchAccount(id: string, p: MktPatchAdAccount): Promise<MktAdAccountFull> {
    if (!await this.acc(id)) throw new MarketingError('Không tìm thấy tài khoản quảng cáo.', 404);
    if (p.enabled !== undefined) await this.db.prepare('UPDATE mkt_ad_accounts SET enabled = ? WHERE id = ?').run(p.enabled ? 1 : 0, id);
    if (p.targetCpa !== undefined) await this.db.prepare('UPDATE mkt_ad_accounts SET target_cpa = ? WHERE id = ?').run(p.targetCpa, id);
    if (p.monthlyBudget !== undefined) await this.db.prepare('UPDATE mkt_ad_accounts SET monthly_budget = ? WHERE id = ?').run(p.monthlyBudget, id);
    if (p.targetCpa !== undefined || p.enabled !== undefined) await this.evaluateAccount(id);
    return await this.toFull((await this.acc(id))!);
  }

  async syncAccounts(c: RocketClient): Promise<void> {
    let list: any[] = [];
    try {
      const r: any = await c.rest('/ads/accounts');
      list = arr(r, 'data', 'items');
    } catch (e) {
      if ((e as any)?.kind === 'auth') throw e;
    }
    if (!list.length) {
      const s: any = await c.callTool('get_ads_summary', { from: addDays(dayIn(this.now(), DEFAULT_TZ), -1), to: dayIn(this.now(), DEFAULT_TZ) });
      list = arr(s?.dateContexts).map((d) => ({ id: d.adAccountId, externalAccountId: d.adAccountId, name: d.adAccountId, timezoneName: d.timezoneName }));
    }
    const up = this.db.prepare(
      `INSERT INTO mkt_ad_accounts (id, external_id, name, currency, timezone, result_type) VALUES (@id,@ext,@name,@currency,@tz,@rt)
       ON CONFLICT(id) DO UPDATE SET external_id=excluded.external_id, name=excluded.name, currency=excluded.currency, timezone=excluded.timezone, result_type=excluded.result_type`,
    );
    await this.db.transaction(async () => {
            for (const a of list) {
              if (!a?.id) continue;
              if ((await this.acc(String(a.id)))?.source === 'composio') continue;
              await up.run({ id: String(a.id), ext: String(a.externalAccountId ?? a.id), name: String(a.name ?? a.id), currency: a.currency || 'VND', tz: a.timezoneName || DEFAULT_TZ, rt: a.conversionActionType ?? null });
            }
          })();
    await dropRocketDuplicates(this.ctx);
  }

  // ── Đồng bộ số liệu ──────────────────────────────────────────────────────
  private async fetchEntities(c: RocketClient, level: 'campaign' | 'adset', day: string, ids: string[]): Promise<any[]> {
    const out: any[] = [];
    for (let page = 1; page <= 50; page++) {
      const r: any = await c.callTool('list_ad_entities', { from: day, to: day, level, adAccountIds: ids, page, pageSize: 100 });
      const rows = arr(r, 'data');
      out.push(...rows);
      if (!rows.length || out.length >= num(r?.total) || rows.length < 100) break;
    }
    return out;
  }

  /** Chạy phần Rocket (nếu có token) và phần Composio (nếu có khoá); lỗi một nguồn không chặn nguồn kia, báo lỗi đầu tiên sau cùng. */
  async sync(): Promise<void> {
    const errors: Error[] = [];
    const c = this.client();
    if (c) {
      try { await this.syncRocket(c); } catch (e) { errors.push(e as Error); }
    }
    if (this.composioSync.available()) {
      try {
        const r = await this.composioSync.sync();
        errors.push(...r.errors.map((m) => new MarketingError(m, 500)));
        for (const id of r.syncedIds) {
          await this.evaluateAccount(id);
          await this.afterEvaluate?.(id);
        }
      } catch (e) { errors.push(e as Error); }
    }
    if (errors.length) throw errors[0]!;
  }

  private async syncRocket(c: RocketClient): Promise<void> {
    await this.syncAccounts(c);
    const accounts = ((await this.db.prepare("SELECT * FROM mkt_ad_accounts WHERE enabled = 1 AND source = 'rocket'").all()) as AccRow[]);
    // Nhóm theo "hôm nay" của tài khoản để một lần gọi phục vụ nhiều tài khoản.
    const groups = new Map<string, AccRow[]>();
    for (const a of accounts) {
      const t = dayIn(this.now(), a.timezone);
      groups.set(t, [...(groups.get(t) ?? []), a]);
    }
    const errors = new Map<string, string>();
    const nowIso = this.now().toISOString();
    for (const [today, accs] of groups) {
      const done = new Map<string, Set<string>>(); // accountId -> ngày đã chốt
      for (const a of accs) {
        done.set(a.id, new Set(((await this.db.prepare('SELECT day FROM mkt_ad_days WHERE account_id = ? AND closed = 1').all(a.id)) as { day: string }[]).map((r) => r.day)));
      }
      const fresh = new Set(dayRange(addDays(today, -(REFRESH_DAYS - 1)), today));
      const wanted = dayRange(addDays(today, -(HISTORY_DAYS - 1)), today)
        .filter((d) => fresh.has(d) || accs.some((a) => !done.get(a.id)!.has(d)))
        .reverse(); // mới trước
      const ids = accs.map((a) => a.id);
      const adsetFrom = addDays(today, -(ADSET_DAYS - 1));
      try {
        for (const day of wanted) {
          const camps = await this.fetchEntities(c, 'campaign', day, ids);
          const sets = day >= adsetFrom ? await this.fetchEntities(c, 'adset', day, ids) : null;
          await this.store(accs, day, today, camps, sets);
        }
        for (const a of accs) await this.db.prepare('UPDATE mkt_ad_accounts SET last_synced_at = ?, sync_error = NULL WHERE id = ?').run(nowIso, a.id);
      } catch (e) {
        for (const a of accs) { errors.set(a.id, (e as Error).message); await this.db.prepare('UPDATE mkt_ad_accounts SET sync_error = ? WHERE id = ?').run((e as Error).message, a.id); }
      }
      for (const a of accs) if (!errors.has(a.id)) await this.evaluateAccount(a.id);
    }
    if (errors.size) throw new MarketingError([...new Set(errors.values())][0]!, 500);
  }

  private async store(accs: AccRow[], day: string, today: string, camps: any[], sets: any[] | null) {
    const ins = this.db.prepare(
      `INSERT OR REPLACE INTO mkt_ad_daily (account_id, level, external_id, day, name, parent_external_id, parent_name, status, daily_budget, lifetime_budget, spend, impressions, clicks, results)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    await this.db.transaction(async () => {
            for (const a of accs) {
              for (const [level, rows] of [['campaign', camps], ['adset', sets]] as const) {
                if (!rows) continue;
                await this.db.prepare('DELETE FROM mkt_ad_daily WHERE account_id = ? AND level = ? AND day = ?').run(a.id, level, day);
                for (const r of rows) {
                  if (String(r.adAccountId) !== a.id) continue;
                  await ins.run(a.id, level, String(r.externalId), day, String(r.name ?? r.externalId), r.parentExternalId ?? null, r.parentName ?? null,
                                  String(r.effectiveStatus ?? ''), numOrNull(r.dailyBudget), numOrNull(r.lifetimeBudget), num(r.spend), num(r.impressions), num(r.clicks), num(r.conversions));
                }
              }
              await this.db.prepare('INSERT INTO mkt_ad_days (account_id, day, closed) VALUES (?,?,?) ON CONFLICT(account_id, day) DO UPDATE SET closed = excluded.closed')
                          .run(a.id, day, day < today ? 1 : 0);
            }
          })();
  }

  // ── Tổng quan ────────────────────────────────────────────────────────────
  private latest(rows: DailyRow[]): Map<string, DailyRow> {
    const m = new Map<string, DailyRow>();
    for (const r of rows) { const o = m.get(r.external_id); if (!o || r.day > o.day) m.set(r.external_id, r); }
    return m;
  }

  private async entities(a: AccRow, level: 'campaign' | 'adset', from: string, to: string, parent?: string): Promise<MktAdEntity[]> {
    const rows = (await this.db.prepare('SELECT * FROM mkt_ad_daily WHERE account_id = ? AND level = ? AND day >= ? AND day <= ?').all(a.id, level, from, to)) as DailyRow[];
    const latest = this.latest(rows);
    const totals = new Map<string, Awaited<ReturnType<typeof zero>>>();
    for (const r of rows) totals.set(r.external_id, add(totals.get(r.external_id) ?? zero(), r));
    return [...latest.values()]
      .filter((r) => !parent || r.parent_external_id === parent)
      .map((r) => ({
        id: `${a.id}:${level}:${r.external_id}`, accountId: a.id, level, externalId: r.external_id, parentExternalId: r.parent_external_id,
        parentName: r.parent_name, name: r.name, status: r.status, dailyBudget: r.daily_budget, lifetimeBudget: r.lifetime_budget,
        kpis: kpisOf(totals.get(r.external_id)!), adsManagerUrl: adsManagerUrl(a.external_id, level, r.external_id),
      }))
      .sort((x, y) => y.kpis.spend - x.kpis.spend);
  }

  async overview(accountId: string, days: number, hasSource: boolean): Promise<MktAdsOverview> {
    const a = await this.acc(accountId);
    if (!a) {
      if (hasSource) throw new MarketingError('Không tìm thấy tài khoản quảng cáo.', 404);
      const t = dayIn(this.now(), DEFAULT_TZ);
      return { accountId, currency: 'VND', from: addDays(t, -(days - 1)), to: t, kpis: kpisOf(zero()), previous: null, daily: dayRange(addDays(t, -(days - 1)), t).map((day) => ({ day, spend: 0, results: 0, cpa: null })), budget: null, campaigns: [], closedThrough: null };
    }
    const today = dayIn(this.now(), a.timezone);
    const from = addDays(today, -(days - 1));
    const prevFrom = addDays(from, -days);
    const rows = (await this.db.prepare("SELECT day, spend, impressions, clicks, results FROM mkt_ad_daily WHERE account_id = ? AND level = 'campaign' AND day >= ? AND day <= ?")
          .all(a.id, addDays(prevFrom, 0) < `${today.slice(0, 7)}-01` ? prevFrom : `${today.slice(0, 7)}-01`, today)) as { day: string; spend: number; impressions: number; clicks: number; results: number }[];
    const sumRange = (f: string, t: string) => rows.filter((r) => r.day >= f && r.day <= t).reduce((x, r) => add(x, r), zero());
    const prevRows = rows.filter((r) => r.day >= prevFrom && r.day < from);
    const daily = dayRange(from, today).map((day) => {
      const s = sumRange(day, day);
      return { day, spend: s.spend, results: s.results, cpa: s.results > 0 ? s.spend / s.results : null };
    });
    const monthStart = `${today.slice(0, 7)}-01`;
    const mtd = sumRange(monthStart, today).spend;
    const elapsed = Number(today.slice(8, 10));
    const projected = (mtd / elapsed) * daysInMonth(today);
    const closed = ((await this.db.prepare('SELECT MAX(day) AS d FROM mkt_ad_days WHERE account_id = ? AND closed = 1').get(a.id)) as { d: string | null }).d;
    return {
      accountId: a.id, currency: a.currency, from, to: today,
      kpis: kpisOf(sumRange(from, today)),
      previous: prevRows.length ? kpisOf(sumRange(prevFrom, addDays(from, -1))) : null,
      daily,
      budget: a.monthly_budget ? { monthlyBudget: a.monthly_budget, spentMonthToDate: mtd, projectedMonth: projected, pacePct: (projected / a.monthly_budget) * 100 } : null,
      campaigns: await this.entities(a, 'campaign', from, today),
      closedThrough: closed,
    };
  }

  async adsets(accountId: string, days: number, campaignId?: string): Promise<MktAdEntity[]> {
    const a = await this.acc(accountId);
    if (!a) return [];
    const today = dayIn(this.now(), a.timezone);
    return await this.entities(a, 'adset', addDays(today, -(days - 1)), today, campaignId);
  }

  // ── Khuyến nghị ──────────────────────────────────────────────────────────
  private async toRec(r: RecRow): Promise<MktAdRecommendation> {
    const a = await this.acc(r.account_id);
    return {
      id: r.id, accountId: r.account_id, level: r.level, entityExternalId: r.entity_external_id, entityName: r.entity_name, action: r.action,
      rule: r.rule, reason: r.reason, status: r.status === 'expired' ? 'open' : r.status, createdAt: r.created_at, updatedAt: r.updated_at,
      snoozedUntil: r.snoozed_until, adsManagerUrl: adsManagerUrl(a?.external_id ?? r.account_id, r.level, r.entity_external_id),
    };
  }

  async listRecommendations(accountId: string, status?: 'open' | 'done' | 'snoozed'): Promise<MktAdRecommendation[]> {
    const rows = (status
      ? await this.db.prepare('SELECT * FROM mkt_ad_recs WHERE account_id = ? AND status = ? ORDER BY updated_at DESC, id DESC').all(accountId, status)
      : await this.db.prepare("SELECT * FROM mkt_ad_recs WHERE account_id = ? AND status IN ('open','snoozed') ORDER BY CASE action WHEN 'off_now' THEN 0 WHEN 'off' THEN 1 ELSE 2 END, updated_at DESC, id DESC").all(accountId)) as RecRow[];
    return await seqMap(rows, async (r) => await this.toRec(r));
  }

  async actOnRecommendation(id: number, action: 'done' | 'snooze' | 'reopen'): Promise<MktAdRecommendation> {
    const r = (await this.db.prepare('SELECT * FROM mkt_ad_recs WHERE id = ?').get(id)) as RecRow | undefined;
    if (!r || r.status === 'expired') throw new MarketingError('Không tìm thấy khuyến nghị.', 404);
    const nowD = this.now();
    const iso = nowD.toISOString();
    if (action === 'done') await this.db.prepare("UPDATE mkt_ad_recs SET status='done', done_at=?, snoozed_until=NULL, updated_at=? WHERE id=?").run(iso, iso, id);
    else if (action === 'snooze') await this.db.prepare("UPDATE mkt_ad_recs SET status='snoozed', snoozed_until=?, updated_at=? WHERE id=?").run(new Date(nowD.getTime() + THRESHOLDS.snoozeSec * 1000).toISOString(), iso, id);
    else await this.db.prepare("UPDATE mkt_ad_recs SET status='open', done_at=NULL, snoozed_until=NULL, last_seen_at=?, updated_at=? WHERE id=?").run(iso, iso, id);
    return await this.toRec((await this.db.prepare('SELECT * FROM mkt_ad_recs WHERE id = ?').get(id)) as RecRow);
  }

  async evaluateAccount(accountId: string): Promise<void> {
    const a = await this.acc(accountId);
    if (!a) return;
    const nowD = this.now();
    const nowMs = nowD.getTime();
    const iso = nowD.toISOString();
    const today = dayIn(nowD, a.timezone);
    const upd = this.db.prepare("UPDATE mkt_ad_recs SET status = 'expired' WHERE account_id = ? AND status = 'open' AND last_seen_at < ?");
    const stale = new Date(nowMs - THRESHOLDS.staleSec * 1000).toISOString();

    const rows = (await this.db.prepare('SELECT * FROM mkt_ad_daily WHERE account_id = ? AND day >= ?').all(a.id, addDays(today, -9))) as DailyRow[];
    const objs = new Map<string, RuleObject>();
    for (const r of rows) {
      const k = `${r.level}:${r.external_id}`;
      let o = objs.get(k);
      if (!o) { o = { level: r.level, id: r.external_id, name: r.name, parentId: r.parent_external_id, status: r.status, dailyBudget: r.daily_budget, days: [] }; objs.set(k, o); }
      o.days.push({ day: r.day, spend: r.spend, results: r.results });
    }
    for (const o of objs.values()) {
      const l = rows.filter((r) => r.level === o.level && r.external_id === o.id).sort((x, y) => y.day.localeCompare(x.day))[0]!;
      o.status = l.status; o.dailyBudget = l.daily_budget; o.name = l.name; o.parentId = l.parent_external_id;
    }

    // Lần tăng ngân sách gần nhất của từng đối tượng, đọc trước để luật chạy đồng bộ.
    const ups = (await this.db.prepare("SELECT level, entity_external_id, MAX(done_at) AS done_at FROM mkt_ad_recs WHERE account_id = ? AND action = 'up' AND done_at IS NOT NULL GROUP BY level, entity_external_id").all(a.id)) as { level: string; entity_external_id: string; done_at: string }[];
    const upAt = new Map(ups.map((u) => [`${u.level}:${u.entity_external_id}`, new Date(u.done_at).getTime() / 1000]));
    const lastUp = (level: string, id: string): number | null => upAt.get(`${level}:${id}`) ?? null;
    const cands = a.target_cpa && a.enabled ? evaluate([...objs.values()], { today, targetCpa: a.target_cpa, currency: a.currency, nowSec: nowMs / 1000, lastUpAt: lastUp }) : [];

    await this.db.transaction(async () => {
            for (const c of cands) {
              const ex = (await this.db.prepare("SELECT * FROM mkt_ad_recs WHERE account_id = ? AND level = ? AND entity_external_id = ? AND status IN ('open','snoozed') ORDER BY id DESC LIMIT 1").get(a.id, c.level, c.id)) as RecRow | undefined;
              if (ex) {
                const snoozing = ex.status === 'snoozed' && ex.snoozed_until && new Date(ex.snoozed_until).getTime() > nowMs;
                await this.db.prepare('UPDATE mkt_ad_recs SET action=?, rule=?, reason=?, entity_name=?, updated_at=?, last_seen_at=?, status=?, snoozed_until=? WHERE id=?')
                              .run(c.action, c.rule, c.reason, c.name, iso, iso, snoozing ? 'snoozed' : 'open', snoozing ? ex.snoozed_until : null, ex.id);
                continue;
              }
              const done = (await this.db.prepare("SELECT done_at FROM mkt_ad_recs WHERE account_id = ? AND level = ? AND entity_external_id = ? AND status = 'done' AND done_at IS NOT NULL ORDER BY done_at DESC LIMIT 1").get(a.id, c.level, c.id)) as { done_at: string } | undefined;
              if (done && nowMs - new Date(done.done_at).getTime() < THRESHOLDS.doneCooldownSec * 1000) continue;
              await this.db.prepare('INSERT INTO mkt_ad_recs (account_id, level, entity_external_id, entity_name, action, rule, reason, status, created_at, updated_at, last_seen_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
                          .run(a.id, c.level, c.id, c.name, c.action, c.rule, c.reason, 'open', iso, iso, iso);
            }
            await upd.run(a.id, stale);
          })();
  }
}
