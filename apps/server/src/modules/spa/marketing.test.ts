import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { marketingReport } from './marketing.js';

const P = { from: '2026-12-01', to: '2026-12-07' };

function aiosDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE mkt_ad_accounts (id TEXT PRIMARY KEY, currency TEXT, enabled INTEGER, monthly_budget REAL, last_synced_at TEXT);
    CREATE TABLE mkt_ad_daily (account_id TEXT, level TEXT, external_id TEXT, day TEXT, name TEXT, status TEXT,
      spend REAL, impressions REAL, clicks REAL, results REAL, PRIMARY KEY (account_id, level, external_id, day));
    CREATE TABLE mkt_posts (id TEXT PRIMARY KEY, platform TEXT, channel_name TEXT, title TEXT, text TEXT, permalink TEXT, published_at TEXT);
    CREATE TABLE mkt_post_metrics (post_id TEXT, captured_at TEXT, views INTEGER, reach INTEGER, reactions INTEGER, comments INTEGER, shares INTEGER);
  `);
  db.exec(`
    INSERT INTO mkt_ad_accounts VALUES ('a1','VND',1,30000000,'2026-12-07T01:00:00Z'), ('a2','VND',0,NULL,NULL);
    INSERT INTO mkt_ad_daily VALUES
      ('a1','campaign','c1','2026-12-02','Tin nhắn spa','ACTIVE',600000,20000,400,6),
      ('a1','campaign','c1','2026-12-03','Tin nhắn spa (mới)','PAUSED',400000,10000,100,4),
      ('a1','adset','s1','2026-12-02','x','ACTIVE',600000,20000,400,6),
      ('a1','campaign','c2','2026-11-30','Ngoài kỳ','ACTIVE',999,1,1,1),
      ('a2','campaign','c9','2026-12-02','Tài khoản tắt','ACTIVE',5000000,1,1,1);
    INSERT INTO mkt_posts VALUES
      ('p1','facebook','Lenxy','', 'Dòng đầu\nthân bài','https://fb/1','2026-12-02T03:00:00Z'),
      ('p2','instagram','Lenxy IG','Reel','', NULL,'2026-12-05T03:00:00Z'),
      ('p3','facebook','Lenxy','Cũ','', NULL,'2026-11-01T03:00:00Z');
    INSERT INTO mkt_post_metrics VALUES
      ('p1','2026-12-02T10:00:00Z',100,80,5,1,0), ('p1','2026-12-04T10:00:00Z',1000,800,50,10,5),
      ('p2','2026-12-06T10:00:00Z',3000,1200,20,2,1);
  `);
  return db;
}

const src = {
  period: P,
  items: [
    { source_id: 'cs_facebook', name: 'Facebook', new_customers: 4, buyers: 2, orders: 3, paid: 3_000_000 },
    { source_id: null, name: 'Chưa ghi nguồn', new_customers: 1, buyers: 1, orders: 1, paid: 1_000_000 },
  ],
};

describe('marketingReport', () => {
  it('chỉ tính chiến dịch của tài khoản đang bật, trong kỳ; ghép ROAS/CAC với doanh thu spa', () => {
    const r = marketingReport(aiosDb(), src);
    expect(r.ads).toMatchObject({ connected: true, spend: 1_000_000, results: 10, clicks: 500, cpa: 100_000, monthly_budget: 30_000_000 });
    expect(r.ads.ctr).toBeCloseTo(500 / 30000 * 100);
    expect(r.ads.by_day).toEqual([{ day: '2026-12-02', spend: 600000, results: 6 }, { day: '2026-12-03', spend: 400000, results: 4 }]);
    expect(r.ads.campaigns).toEqual([{ id: 'c1', name: 'Tin nhắn spa (mới)', status: 'PAUSED', spend: 1_000_000, results: 10, clicks: 500, cpa: 100_000 }]);
    expect(r.sales).toMatchObject({ new_customers: 5, buyers: 3, paid: 4_000_000 });
    expect(r.kpi).toEqual({ roas: 4, cac: 200_000, roas_facebook: 3, cac_facebook: 250_000 });
  });

  it('bài đăng: số đo mới nhất mỗi bài, xếp theo tương tác', () => {
    const c = marketingReport(aiosDb(), src).content;
    expect(c).toMatchObject({ posts: 2, measured: 2, views: 4000, reach: 2000, engagements: 88 });
    expect(c.engagement_rate).toBeCloseTo(4.4);
    expect(c.top.map((t) => [t.id, t.title, t.engagements])).toEqual([['p1', 'Dòng đầu', 65], ['p2', 'Reel', 23]]);
    expect(c.by_platform.map((b) => b.platform)).toEqual(['instagram', 'facebook']);
  });

  it('AIOS chưa có bảng marketing: trả rỗng, không lỗi', () => {
    const r = marketingReport(new Database(':memory:'), src);
    expect(r.ads.connected).toBe(false);
    expect(r.content.posts).toBe(0);
    expect(r.kpi.roas).toBeNull();
  });
});
