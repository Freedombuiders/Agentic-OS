// Lenxy SMP — số liệu sale & marketing cho dashboard spa.
// Quảng cáo và bài đăng không nằm trong dữ liệu spa: AIOS đã đồng bộ chúng vào SQLite chính (ctx.db)
// ở module Marketing (mkt_ad_daily, mkt_posts, mkt_post_metrics). Ở đây chỉ đọc, không gọi mạng.
// Phần khách/doanh thu theo nguồn đi qua store spa (SQLite hoặc Postgres) như các báo cáo khác.
import type Database from 'better-sqlite3';
import type { SpaMarketingReport, SpaSourceReport } from '@aios/shared';

type Db = Database.Database;
type Row = Record<string, unknown>;

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const has = (db: Db, t: string): boolean => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(t);
const div = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export function adsBlock(db: Db, from: string, to: string): SpaMarketingReport['ads'] {
  const empty: SpaMarketingReport['ads'] = {
    connected: false, currency: 'VND', mixed_currency: false, last_synced_at: null,
    spend: 0, impressions: 0, clicks: 0, results: 0, cpa: null, ctr: null, cpc: null, cpm: null,
    monthly_budget: null, by_day: [], campaigns: [],
  };
  if (!has(db, 'mkt_ad_accounts') || !has(db, 'mkt_ad_daily')) return empty;
  const accs = db.prepare('SELECT id, currency, monthly_budget, last_synced_at FROM mkt_ad_accounts WHERE enabled = 1').all() as Row[];
  if (!accs.length) return empty;
  const ids = accs.map((a) => String(a.id));
  const inAcc = `account_id IN (${ids.map(() => '?').join(',')})`;
  const where = `level = 'campaign' AND ${inAcc} AND day BETWEEN ? AND ?`;
  const args = [...ids, from, to];

  const t = db.prepare(`SELECT SUM(spend) s, SUM(impressions) i, SUM(clicks) c, SUM(results) r FROM mkt_ad_daily WHERE ${where}`).get(...args) as Row;
  const spend = num(t.s), impressions = num(t.i), clicks = num(t.c), results = num(t.r);
  const by_day = (db.prepare(`SELECT day, SUM(spend) s, SUM(results) r FROM mkt_ad_daily WHERE ${where} GROUP BY day ORDER BY day`).all(...args) as Row[])
    .map((r) => ({ day: String(r.day), spend: num(r.s), results: num(r.r) }));
  // Trạng thái/tên lấy theo ngày mới nhất của chiến dịch trong kỳ.
  const campaigns = (db.prepare(
    `SELECT external_id, SUM(spend) s, SUM(results) r, SUM(clicks) c,
            (SELECT d2.name FROM mkt_ad_daily d2 WHERE d2.account_id = d.account_id AND d2.level = 'campaign' AND d2.external_id = d.external_id ORDER BY d2.day DESC LIMIT 1) AS name,
            (SELECT d2.status FROM mkt_ad_daily d2 WHERE d2.account_id = d.account_id AND d2.level = 'campaign' AND d2.external_id = d.external_id ORDER BY d2.day DESC LIMIT 1) AS status
       FROM mkt_ad_daily d WHERE ${where} GROUP BY account_id, external_id HAVING SUM(spend) > 0 ORDER BY s DESC LIMIT 8`,
  ).all(...args) as Row[]).map((r) => ({
    id: String(r.external_id), name: String(r.name ?? r.external_id), status: String(r.status ?? ''),
    spend: num(r.s), results: num(r.r), clicks: num(r.c), cpa: div(num(r.s), num(r.r)),
  }));

  const currencies = new Set(accs.map((a) => String(a.currency || 'VND')));
  const budgets = accs.map((a) => a.monthly_budget).filter((b) => b !== null && b !== undefined).map(num);
  const synced = accs.map((a) => a.last_synced_at).filter(Boolean).map(String).sort();
  return {
    connected: true,
    currency: currencies.size === 1 ? ([...currencies][0] ?? 'VND') : 'VND',
    mixed_currency: currencies.size > 1,
    last_synced_at: synced.at(-1) ?? null,
    spend, impressions, clicks, results,
    cpa: div(spend, results),
    ctr: impressions > 0 ? (clicks / impressions) * 100 : null,
    cpc: div(spend, clicks),
    cpm: impressions > 0 ? (spend / impressions) * 1000 : null,
    monthly_budget: budgets.length ? budgets.reduce((a, b) => a + b, 0) : null,
    by_day, campaigns,
  };
}

export function contentBlock(db: Db, from: string, to: string): SpaMarketingReport['content'] {
  const empty: SpaMarketingReport['content'] = { posts: 0, measured: 0, views: 0, reach: 0, engagements: 0, engagement_rate: null, by_platform: [], top: [] };
  if (!has(db, 'mkt_posts')) return empty;
  const metrics = has(db, 'mkt_post_metrics');
  // Số đo mới nhất của từng bài (bản chụp cuối cùng).
  const rows = db.prepare(
    `SELECT p.id, p.platform, p.channel_name, p.title, p.text, p.permalink, p.published_at
            ${metrics ? `, m.views, m.reach, m.reactions, m.comments, m.shares, m.captured_at` : ''}
       FROM mkt_posts p
       ${metrics ? `LEFT JOIN mkt_post_metrics m ON m.post_id = p.id
            AND m.captured_at = (SELECT MAX(captured_at) FROM mkt_post_metrics x WHERE x.post_id = p.id)` : ''}
      WHERE p.published_at IS NOT NULL AND substr(p.published_at, 1, 10) BETWEEN ? AND ?`,
  ).all(from, to) as Row[];

  const plat = new Map<string, { platform: string; posts: number; views: number; engagements: number }>();
  let measured = 0, views = 0, reach = 0, eng = 0;
  const items = rows.map((r) => {
    const e = num(r.reactions) + num(r.comments) + num(r.shares);
    const v = num(r.views), rc = num(r.reach);
    if (r.captured_at) measured++;
    views += v; reach += rc; eng += e;
    const k = String(r.platform);
    const pp = plat.get(k) ?? { platform: k, posts: 0, views: 0, engagements: 0 };
    pp.posts++; pp.views += v; pp.engagements += e;
    plat.set(k, pp);
    const text = String(r.text ?? '');
    return {
      id: String(r.id), platform: k, channel_name: String(r.channel_name ?? ''),
      title: (String(r.title ?? '').trim() || text.split('\n').find((l) => l.trim())?.trim() || '').slice(0, 90),
      permalink: r.permalink ? String(r.permalink) : null,
      published_at: r.published_at ? String(r.published_at) : null,
      views: v, reach: rc, engagements: e,
    };
  });
  return {
    posts: rows.length, measured, views, reach, engagements: eng,
    engagement_rate: reach > 0 ? (eng / reach) * 100 : null,
    by_platform: [...plat.values()].sort((a, b) => b.views - a.views || b.posts - a.posts),
    top: items.sort((a, b) => b.engagements - a.engagements || b.views - a.views).slice(0, 5),
  };
}

export function marketingReport(db: Db, src: SpaSourceReport): SpaMarketingReport {
  const { from, to } = src.period;
  const ads = adsBlock(db, from, to);
  const content = contentBlock(db, from, to);
  const sources = src.items;
  const sum = (k: 'new_customers' | 'buyers' | 'paid') => sources.reduce((s, i) => s + i[k], 0);
  const fb = sources.find((i) => i.source_id === 'cs_facebook');
  const paid = sum('paid');
  const newCustomers = sum('new_customers');
  const spend = ads.spend;
  return {
    period: src.period,
    ads,
    content,
    sales: { new_customers: newCustomers, buyers: sum('buyers'), paid, sources },
    kpi: {
      roas: spend > 0 ? paid / spend : null,
      cac: spend > 0 && newCustomers > 0 ? spend / newCustomers : null,
      roas_facebook: spend > 0 && fb ? fb.paid / spend : null,
      cac_facebook: spend > 0 && fb && fb.new_customers > 0 ? spend / fb.new_customers : null,
    },
  };
}
