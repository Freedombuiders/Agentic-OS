// Đồng bộ quảng cáo Meta qua Composio (toolkit metaads) vào cùng bảng với Rocket: mkt_ad_accounts, mkt_ad_daily, mkt_ad_days.
// Chỉ gọi tool ĐỌC. Ghi (tắt/bật, đổi ngân sách) nằm ở ads-actions.ts.
import type { ServerContext } from '../context.js';
import { ComposioError, type ComposioClient } from '../composio/client.js';
import type { ComposioService } from '../composio/service.js';
import { addDays, arr, dayIn, dayRange, DEFAULT_TZ, num, numOrNull } from './util.js';

export const COMPOSIO_HISTORY_DAYS = 30;
export const COMPOSIO_ADSET_DAYS = 7;
export const COMPOSIO_REFRESH_DAYS = 3;

/** Tiền tệ không có đơn vị nhỏ: Graph trả ngân sách đúng bằng số tiền. Còn lại Graph dùng đơn vị nhỏ (1/100). */
const ZERO_DECIMAL = new Set(['VND', 'JPY', 'KRW', 'IDR', 'TWD', 'CLP', 'COP', 'CRC', 'HUF', 'ISK', 'PYG']);
export const currencyOffset = (currency: string): number => (ZERO_DECIMAL.has(String(currency).toUpperCase()) ? 1 : 100);
export const fromMinor = (v: unknown, currency: string): number | null => {
  const n = numOrNull(v);
  return n === null || n <= 0 ? null : n / currencyOffset(currency);
};
export const toMinor = (amount: number, currency: string): number => Math.round(amount * currencyOffset(currency));

const OBJECTIVE_ALIAS: Record<string, string> = {
  LEAD_GENERATION: 'OUTCOME_LEADS', CONVERSIONS: 'OUTCOME_SALES', PRODUCT_CATALOG_SALES: 'OUTCOME_SALES',
  MESSAGES: 'OUTCOME_MESSAGES', LINK_CLICKS: 'OUTCOME_TRAFFIC', POST_ENGAGEMENT: 'OUTCOME_ENGAGEMENT',
};
const RESULT_TYPES: Record<string, string[]> = {
  OUTCOME_LEADS: ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead', 'complete_registration', 'offsite_conversion.fb_pixel_complete_registration'],
  OUTCOME_SALES: ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'],
  OUTCOME_ENGAGEMENT: ['onsite_conversion.messaging_conversation_started_7d'],
  OUTCOME_MESSAGES: ['onsite_conversion.messaging_conversation_started_7d'],
  OUTCOME_TRAFFIC: ['landing_page_view', 'link_click'],
};

/** Kết quả của một dòng insights: ưu tiên loại kết quả của tài khoản, rồi theo mục tiêu (objective), lấy loại đầu tiên có mặt. */
export function pickResult(actions: unknown, objective: unknown, preferred: string | null): { n: number; type: string | null } {
  const by = new Map<string, number>();
  for (const a of arr(actions)) if (a?.action_type) by.set(String(a.action_type), num(a.value));
  if (preferred && by.has(preferred)) return { n: by.get(preferred)!, type: preferred };
  const obj = String(objective ?? '').toUpperCase();
  const list = RESULT_TYPES[OBJECTIVE_ALIAS[obj] ?? obj] ?? ['link_click'];
  for (const t of list) if (by.has(t)) return { n: by.get(t)!, type: t };
  return { n: 0, type: null };
}

const digits = (s: string) => String(s).replace(/\D/g, '');

/** Gọi tool đọc; lỗi mạng (timeout) thì thử lại một lần. */
export async function execRetry(client: ComposioClient, slug: string, args: Record<string, unknown>, o: { connectedAccountId: string; userId?: string }): Promise<any> {
  try {
    return await client.execute(slug, args, o);
  } catch (e) {
    if (e instanceof ComposioError && e.kind === 'network') return client.execute(slug, args, o);
    throw e;
  }
}

async function paged(call: (after?: string) => Promise<any>, limit: number): Promise<any[]> {
  const out: any[] = [];
  let after: string | undefined;
  for (let i = 0; i < 30; i++) {
    const r = await call(after);
    const rows = arr(r, 'data');
    out.push(...rows);
    const cur = r?.paging?.cursors?.after ? String(r.paging.cursors.after) : undefined;
    if (!cur || cur === after || !(r?.paging?.next || rows.length >= limit)) break;
    after = cur;
  }
  return out;
}

/** Tài khoản Rocket trùng với tài khoản Composio (cùng mã Meta): chuyển mục tiêu/ngân sách sang bản Composio rồi bỏ bản Rocket. */
export async function dropRocketDuplicates(ctx: ServerContext): Promise<void> {
  const db = ctx.db;
  const comp = (await db.prepare("SELECT id, external_id, target_cpa, monthly_budget FROM mkt_ad_accounts WHERE source = 'composio'").all()) as { id: string; external_id: string; target_cpa: number | null; monthly_budget: number | null }[];
  if (!comp.length) return;
  const rocket = (await db.prepare("SELECT id, external_id, target_cpa, monthly_budget FROM mkt_ad_accounts WHERE source = 'rocket'").all()) as { id: string; external_id: string; target_cpa: number | null; monthly_budget: number | null }[];
  await db.transaction(async () => {
        for (const r of rocket) {
          const c = comp.find((x) => digits(x.external_id) === digits(r.external_id) && digits(r.external_id) !== '');
          if (!c) continue;
          if (c.target_cpa === null && r.target_cpa !== null) await db.prepare('UPDATE mkt_ad_accounts SET target_cpa = ? WHERE id = ?').run(r.target_cpa, c.id);
          if (c.monthly_budget === null && r.monthly_budget !== null) await db.prepare('UPDATE mkt_ad_accounts SET monthly_budget = ? WHERE id = ?').run(r.monthly_budget, c.id);
          for (const t of ['mkt_ad_accounts WHERE id', 'mkt_ad_daily WHERE account_id', 'mkt_ad_days WHERE account_id', 'mkt_ad_recs WHERE account_id']) await db.prepare(`DELETE FROM ${t} = ?`).run(r.id);
        }
      })();
}

interface AccRow { id: string; external_id: string; currency: string; timezone: string; result_type: string | null; enabled: number }
interface Ent { id: string; name: string; status: string; budget: number | null; lifetime: number | null; parent: string | null }
interface Out {
  level: 'campaign' | 'adset'; id: string; day: string; name: string; parent: string | null; parentName: string | null; status: string;
  budget: number | null; lifetime: number | null; spend: number; impressions: number; clicks: number; results: number;
}

export interface ComposioSyncResult { accounts: number; campaigns: number; adsets: number; errors: string[]; syncedIds: string[] }

export class ComposioAdsSync {
  constructor(private ctx: ServerContext, private now: () => Date, private composio: () => ComposioService) {}
  private get db() { return this.ctx.db; }

  /** Có khoá Composio (chưa biết có tài khoản metaads hay không; việc đó biết khi đồng bộ). */
  available(): boolean { return !!this.composio().client(); }

  async sync(): Promise<ComposioSyncResult> {
    const res: ComposioSyncResult = { accounts: 0, campaigns: 0, adsets: 0, errors: [], syncedIds: [] };
    const svc = this.composio();
    const client = svc.client();
    if (!client) return res;
    let conns;
    try {
      conns = (await client.listConnectedAccounts(['metaads'])).filter((a) => String(a.status ?? '').toUpperCase() === 'ACTIVE');
    } catch (e) {
      throw new Error(e instanceof ComposioError ? e.message : 'Không lấy được danh sách kết nối Composio.');
    }
    for (const ca of conns) {
      let userId: string | undefined;
      let list: any[] = [];
      try {
        userId = await svc.accountUserId(client, ca.id);
        list = await paged((after) => execRetry(client, 'METAADS_GET_AD_ACCOUNTS', { fields: 'id,name,currency,timezone_name,account_status', ...(after ? { after } : {}) }, { connectedAccountId: ca.id, userId }), 25);
      } catch (e) {
        res.errors.push(e instanceof ComposioError ? e.message : 'Không lấy được tài khoản quảng cáo từ Composio.');
        continue;
      }
      for (const a of list) {
        const id = String(a?.id ?? '');
        if (!/^act_\d+$/.test(id)) continue;
        await this.upsertAccount(id, ca.id, a);
        res.accounts++;
        const row = (await this.db.prepare('SELECT * FROM mkt_ad_accounts WHERE id = ?').get(id)) as AccRow;
        if (!row.enabled) continue;
        try {
          const n = await this.syncOne(client, row, ca.id, userId);
          res.campaigns += n.campaigns; res.adsets += n.adsets; res.syncedIds.push(id);
          await this.db.prepare('UPDATE mkt_ad_accounts SET last_synced_at = ?, sync_error = NULL WHERE id = ?').run(this.now().toISOString(), id);
        } catch (e) {
          const msg = e instanceof ComposioError ? e.message : `Đồng bộ lỗi: ${(e as Error).message}`;
          res.errors.push(msg);
          await this.db.prepare('UPDATE mkt_ad_accounts SET sync_error = ? WHERE id = ?').run(msg, id);
        }
      }
    }
    await dropRocketDuplicates(this.ctx);
    return res;
  }

  private async upsertAccount(id: string, caId: string, a: any) {
    await this.db.prepare(
            `INSERT INTO mkt_ad_accounts (id, external_id, name, currency, timezone, source, composio_account_id) VALUES (@id,@id,@name,@cur,@tz,'composio',@ca)
       ON CONFLICT(id) DO UPDATE SET external_id=excluded.external_id, name=excluded.name, currency=excluded.currency, timezone=excluded.timezone, source='composio', composio_account_id=excluded.composio_account_id`,
          ).run({ id, name: String(a.name ?? id), cur: String(a.currency || 'VND').toUpperCase(), tz: String(a.timezone_name || DEFAULT_TZ), ca: caId });
  }

  private async syncOne(client: ComposioClient, a: AccRow, caId: string, userId: string | undefined): Promise<{ campaigns: number; adsets: number }> {
    const o = { connectedAccountId: caId, userId };
    const today = dayIn(this.now(), a.timezone);
    const cur = a.currency;
    const toEnt = (r: any, parent: string | null): Ent => ({
      id: String(r.id), name: String(r.name ?? r.id), status: String(r.effective_status ?? r.status ?? ''),
      budget: fromMinor(r.daily_budget, cur), lifetime: fromMinor(r.lifetime_budget, cur), parent,
    });
    const campRaw = await paged((after) => execRetry(client, 'METAADS_LIST_CAMPAIGNS', { ad_account_id: a.id, fields: ['id', 'name', 'status', 'effective_status', 'objective', 'daily_budget', 'lifetime_budget'], limit: 100, ...(after ? { after } : {}) }, o), 100);
    const setRaw = await paged((after) => execRetry(client, 'METAADS_READ_ADSETS', { ad_account_id: a.id, fields: ['id', 'name', 'campaign_id', 'effective_status', 'daily_budget', 'lifetime_budget'], limit: 100, ...(after ? { after } : {}) }, o), 100);
    const camps = new Map(campRaw.filter((r) => r?.id).map((r) => [String(r.id), toEnt(r, null)]));
    const sets = new Map(setRaw.filter((r) => r?.id).map((r) => [String(r.id), toEnt(r, r.campaign_id ? String(r.campaign_id) : null)]));

    // Ngày cần tải: 3 ngày gần nhất luôn tải lại; ngày cũ hơn chỉ tải khi chưa chốt.
    const closed = new Set(((await this.db.prepare('SELECT day FROM mkt_ad_days WHERE account_id = ? AND closed = 1').all(a.id)) as { day: string }[]).map((r) => r.day));
    const fresh = new Set(dayRange(addDays(today, -(COMPOSIO_REFRESH_DAYS - 1)), today));
    const wanted = dayRange(addDays(today, -(COMPOSIO_HISTORY_DAYS - 1)), today).filter((d) => fresh.has(d) || !closed.has(d));
    const adsetFrom = addDays(today, -(COMPOSIO_ADSET_DAYS - 1));
    const wantedSets = wanted.filter((d) => d >= adsetFrom);
    const wantedSet = new Set(wanted);

    const insights = async (level: 'campaign' | 'adset', days: string[]): Promise<any[]> => {
      if (!days.length) return [];
      const fields = level === 'campaign'
        ? ['campaign_id', 'campaign_name', 'objective', 'spend', 'impressions', 'clicks', 'actions']
        : ['campaign_id', 'campaign_name', 'adset_id', 'adset_name', 'objective', 'spend', 'impressions', 'clicks', 'actions'];
      return paged((after) => execRetry(client, 'METAADS_GET_INSIGHTS', {
        object_id: a.id, level, time_range: { since: days[0], until: days[days.length - 1] }, time_increment: 1, limit: 500, fields, ...(after ? { after } : {}),
      }, o), 500);
    };
    const campIns = await insights('campaign', wanted);
    const setIns = await insights('adset', wantedSets);

    const tally = new Map<string, number>();
    const out = new Map<string, Out>();
    const put = (r: Out) => out.set(`${r.level}:${r.id}:${r.day}`, r);
    const build = (level: 'campaign' | 'adset', rows: any[], dayOk: (d: string) => boolean) => {
      for (const r of rows) {
        const id = String(level === 'campaign' ? r.campaign_id : r.adset_id ?? '');
        const day = String(r.date_start ?? '');
        if (!id || !dayOk(day)) continue;
        const ent = (level === 'campaign' ? camps : sets).get(id);
        const res = pickResult(r.actions, r.objective, a.result_type);
        if (res.type && res.n > 0) tally.set(res.type, (tally.get(res.type) ?? 0) + res.n);
        const parent = level === 'adset' ? (ent?.parent ?? (r.campaign_id ? String(r.campaign_id) : null)) : null;
        put({
          level, id, day, name: ent?.name ?? String((level === 'campaign' ? r.campaign_name : r.adset_name) ?? id), parent,
          parentName: parent ? (camps.get(parent)?.name ?? (r.campaign_name ? String(r.campaign_name) : null)) : null,
          status: ent?.status ?? '', budget: ent?.budget ?? null, lifetime: ent?.lifetime ?? null,
          spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), results: res.n,
        });
      }
    };
    build('campaign', campIns, (d) => wantedSet.has(d));
    build('adset', setIns, (d) => wantedSet.has(d) && d >= adsetFrom);
    // Chiến dịch/nhóm chi 0 vẫn phải có dòng "hôm nay" để danh sách luôn đủ.
    for (const [level, m] of [['campaign', camps], ['adset', sets]] as const) {
      for (const e of m.values()) {
        if (out.has(`${level}:${e.id}:${today}`)) continue;
        put({
          level, id: e.id, day: today, name: e.name, parent: e.parent, parentName: e.parent ? (camps.get(e.parent)?.name ?? null) : null,
          status: e.status, budget: e.budget, lifetime: e.lifetime, spend: 0, impressions: 0, clicks: 0, results: 0,
        });
      }
    }

    const ins = this.db.prepare(
      `INSERT OR REPLACE INTO mkt_ad_daily (account_id, level, external_id, day, name, parent_external_id, parent_name, status, daily_budget, lifetime_budget, spend, impressions, clicks, results)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    await this.db.transaction(async () => {
            const del = this.db.prepare('DELETE FROM mkt_ad_daily WHERE account_id = ? AND level = ? AND day = ?');
            for (const d of wanted) {
              await del.run(a.id, 'campaign', d);
              if (d >= adsetFrom) await del.run(a.id, 'adset', d);
            }
            for (const r of out.values()) await ins.run(a.id, r.level, r.id, r.day, r.name, r.parent, r.parentName, r.status, r.budget, r.lifetime, r.spend, r.impressions, r.clicks, r.results);
            for (const d of wanted) {
              await this.db.prepare('INSERT INTO mkt_ad_days (account_id, day, closed) VALUES (?,?,?) ON CONFLICT(account_id, day) DO UPDATE SET closed = excluded.closed').run(a.id, d, d < today ? 1 : 0);
            }
            const top = [...tally.entries()].sort((x, y) => y[1] - x[1])[0];
            if (top) await this.db.prepare('UPDATE mkt_ad_accounts SET result_type = ? WHERE id = ?').run(top[0], a.id);
          })();
    return { campaigns: camps.size, adsets: sets.size };
  }
}
