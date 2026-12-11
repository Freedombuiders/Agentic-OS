// Mission Control: một endpoint gom số liệu cả hệ thống để vẽ dashboard. Chỉ đọc.
import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import { settings as crmSettings, stats as crmStats } from '../crm/repo.js';
import { overview as ktOverview } from '../ke-toan/finance.js';
import { receivables as ktReceivables } from '../ke-toan/receivables.js';
import { settingRow } from '../pg/settings.js';
import { sql } from 'kysely';
import { corePgOf } from '../pg/core.js';
import { listBots } from '../bots/store.js';

/** Ước tính thời gian người làm tương đương: mỗi lượt chạy thành công tiết kiệm 4 phút + 1 phút cho mỗi 300 ký tự bot viết. */
const MIN_PER_RUN = 4;
const CHARS_PER_MIN = 300;
/** Đơn giá giờ công để quy ra tiền (VND). */
const HOURLY_VND = 150_000;

const p2 = (n: number) => String(n).padStart(2, '0');
const dayStr = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const daysAgo = (n: number) => dayStr(new Date(Date.now() - n * 864e5));

export function missionControlRoutes(ctx: ServerContext): Hono {
  const app = new Hono();
  const db = ctx.db;
  const all = async <T>(sql: string, ...a: unknown[]): Promise<T[]> => {
    try {
      return (await db.prepare(sql).all(...a)) as T[];
    } catch {
      return [];
    }
  };
  const one = async <T>(sql: string, ...a: unknown[]): Promise<T | null> => (await all<T>(sql, ...a))[0] ?? null;
  const safe = async <T,>(f: () => T | Promise<T>): Promise<T | null> => {
    try {
      return await f();
    } catch {
      return null;
    }
  };


  app.get('/overview', async (c) => {
    const days = Math.min(90, Math.max(1, Number(c.req.query('days')) || 7));
    const from = daysAgo(days - 1);
    const today = dayStr(new Date());

    // Bot runs theo ngày (14 ngày hoặc kỳ dài hơn)
    const span = Math.max(14, days);
    // bot_runs nằm ở Postgres (pg/), phần còn lại của màn này vẫn đọc SQLite.
    const pg = await corePgOf(db);
    const pgAll = async <T,>(q: ReturnType<typeof sql<T>>) => (await q.execute(pg)).rows;
    const runRows = await pgAll(sql<{ day: string; ok: number; fail: number }>`SELECT day, SUM(ok)::int ok, SUM(1-ok)::int fail FROM bot_runs WHERE day >= ${daysAgo(span - 1)} GROUP BY day`);
    const runMap = new Map(runRows.map((r) => [r.day, r]));
    const runsByDay = Array.from({ length: span }, (_, i) => {
      const d = daysAgo(span - 1 - i);
      const r = runMap.get(d);
      return { day: d, ok: r?.ok ?? 0, fail: r?.fail ?? 0 };
    });
    const topBots = await pgAll(sql<{ botId: string; runs: number }>`SELECT bot_id "botId", COUNT(*)::int runs FROM bot_runs WHERE day >= ${from} GROUP BY bot_id ORDER BY runs DESC LIMIT 6`);
    const botNames = new Map(listBots(db).map((b) => [b.id, b.name]));

    // Hiệu quả từng agent: kỳ này so với kỳ trước cùng độ dài.
    const prevFrom = daysAgo(days * 2 - 1);
    const runAgg = async (a: string, b: string) => new Map((await pgAll(sql<{ botId: string; runs: number; ok: number; chars: number; lastAt: string | null }>`
      SELECT bot_id "botId", COUNT(*)::int runs, SUM(ok)::int ok, SUM(chars)::bigint::float8 chars, MAX(at) "lastAt" FROM bot_runs WHERE day BETWEEN ${a} AND ${b} GROUP BY bot_id`)).map((r) => [r.botId, r]));
    const cur = await runAgg(from, today);
    const prev = await runAgg(prevFrom, daysAgo(days));
    const lastEver = new Map((await pgAll(sql<{ botId: string; lastAt: string }>`SELECT bot_id "botId", MAX(at) "lastAt" FROM bot_runs GROUP BY bot_id`)).map((r) => [r.botId, r.lastAt]));
    const taskAgg = new Map((await all<{ botId: string; total: number; done: number; pending: number; failed: number }>(
              `SELECT bot_id botId, COUNT(*) total, SUM(status = 'done') done, SUM(status IN ('sent','needs_approval')) pending, SUM(status = 'error') failed
       FROM agent_tasks WHERE substr(created_at,1,10) >= ? GROUP BY bot_id`, from)).map((r) => [r.botId, r]));
    // Doanh số do agent đứng tên (owner của cơ hội = tên bot).
    const kindOf = new Map(((await safe(async () => (await crmSettings(db)).stages)) ?? []).map((s) => [s.id, s.kind]));
    const deals = await all<{ owner: string; stage: string; value: number | null; closedAt: string | null }>(
          `SELECT lower(owner) owner, stage, value_vnd value, closed_at closedAt FROM crm_deals WHERE deleted_at IS NULL AND owner <> ''`);
    const botList = listBots(db).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const agents = botList.map((b) => {
      const r = cur.get(b.id);
      const pr = prev.get(b.id);
      const tk = taskAgg.get(b.id);
      const mine = deals.filter((d) => d.owner === b.name.toLowerCase());
      const won = mine.filter((d) => kindOf.get(d.stage) === 'won' && d.closedAt && dayStr(new Date(d.closedAt)) >= from);
      const open = mine.filter((d) => (kindOf.get(d.stage) ?? 'open') === 'open');
      const ok = r?.ok ?? 0;
      const minutesSaved = Math.round(ok * MIN_PER_RUN + (r?.chars ?? 0) / CHARS_PER_MIN);
      return {
        id: b.id, name: b.name, role: b.role, paused: !!b.paused,
        runs: r?.runs ?? 0, ok, successRate: r?.runs ? ok / r.runs : null,
        prevRuns: pr?.runs ?? 0, prevSuccessRate: pr?.runs ? pr.ok / pr.runs : null,
        chars: r?.chars ?? 0,
        tasks: { total: tk?.total ?? 0, done: tk?.done ?? 0, pending: tk?.pending ?? 0, failed: tk?.failed ?? 0 },
        wonCount: won.length, wonVnd: won.reduce((a, d) => a + (d.value ?? 0), 0),
        openCount: open.length, openVnd: open.reduce((a, d) => a + (d.value ?? 0), 0),
        minutesSaved, valueSavedVnd: Math.round((minutesSaved / 60) * HOURLY_VND),
        lastAt: lastEver.get(b.id) ?? null,
      };
    }).sort((a, b) => b.wonVnd - a.wonVnd || b.runs - a.runs);
    const sum = (f: (a: (typeof agents)[number]) => number) => agents.reduce((a, x) => a + f(x), 0);
    const totRuns = sum((a) => a.runs);
    const totPrev = sum((a) => a.prevRuns);
    const prevOk = [...prev.values()].reduce((a, r) => a + r.ok, 0);
    const succByDay = runsByDay.slice(-Math.max(days, 14)).map((r) => ({ day: r.day, rate: r.ok + r.fail ? Math.round((r.ok / (r.ok + r.fail)) * 1000) / 10 : null, runs: r.ok + r.fail }));
    const agentSummary = {
      active: agents.filter((a) => a.runs > 0).length,
      total: agents.length,
      runs: totRuns,
      prevRuns: totPrev,
      successRate: totRuns ? sum((a) => a.ok) / totRuns : null,
      prevSuccessRate: totPrev ? prevOk / totPrev : null,
      minutesSaved: sum((a) => a.minutesSaved),
      valueSavedVnd: sum((a) => a.valueSavedVnd),
      wonVnd: sum((a) => a.wonVnd),
      wonCount: sum((a) => a.wonCount),
      openVnd: sum((a) => a.openVnd),
      tasksDone: sum((a) => a.tasks.done),
      tasksTotal: sum((a) => a.tasks.total),
      hourlyVnd: HOURLY_VND,
      successByDay: succByDay,
    };

    const tasksByStatus = await all<{ status: string; n: number }>('SELECT status, COUNT(*) n FROM agent_tasks GROUP BY status');
    const tasksByKind = await all<{ kind: string; n: number }>('SELECT kind, COUNT(*) n FROM agent_tasks GROUP BY kind ORDER BY n DESC');

    // Chăm sóc
    const careByStatus = await all<{ status: string; n: number }>('SELECT status, COUNT(*) n FROM care_conversations GROUP BY status');
    const needsHuman = (await one<{ n: number }>('SELECT COUNT(*) n FROM care_conversations WHERE needs_human = 1'))?.n ?? 0;
    const careByMode = await all<{ mode: string; n: number }>('SELECT ai_mode mode, COUNT(*) n FROM care_conversations GROUP BY ai_mode');

    // Nội dung
    const contentByStage = await all<{ stage: string; n: number }>('SELECT stage, COUNT(*) n FROM kane_jobs GROUP BY stage');
    const dream = await one<{ videos: number; channels: number; topRatio: number | null }>(
          `SELECT COUNT(*) videos, COUNT(DISTINCT channel_id) channels, MAX(ratio) topRatio FROM dream_videos`);
    const dreamTop = await all<{ title: string; views: number | null; ratio: number | null; url: string }>(
          `SELECT title, views, ratio, url FROM dream_videos WHERE ratio IS NOT NULL ORDER BY ratio DESC LIMIT 3`);

    // Kênh xã hội
    const chans = await all<{ id: string; platform: string }>('SELECT id, platform FROM mkt_channels WHERE enabled = 1');
    const plat = new Map(chans.map((c2) => [c2.id, c2.platform]));
    const daily = await all<{ channel_id: string; day: string; followers: number | null; views: number | null; reach: number | null }>(
          `SELECT channel_id, day, followers, views, reach FROM mkt_channel_daily WHERE day >= ?`, daysAgo(Math.max(days, 14) + 30));
    const platforms = new Map<string, { platform: string; channels: number; followers: number; views: number; reach: number }>();
    for (const ch of chans) {
      const p = platforms.get(ch.platform) ?? { platform: ch.platform, channels: 0, followers: 0, views: 0, reach: 0 };
      p.channels += 1;
      const rows = daily.filter((r) => r.channel_id === ch.id).sort((a, b) => a.day.localeCompare(b.day));
      const lastF = [...rows].reverse().find((r) => r.followers != null);
      p.followers += lastF?.followers ?? 0;
      for (const r of rows) if (r.day >= from) { p.views += r.views ?? 0; p.reach += r.reach ?? 0; }
      platforms.set(ch.platform, p);
    }
    const viewsMap = new Map<string, number>();
    for (const r of daily) if (plat.has(r.channel_id) && r.day >= daysAgo(Math.max(days, 14) - 1)) viewsMap.set(r.day, (viewsMap.get(r.day) ?? 0) + (r.views ?? 0));
    const viewsByDay = Array.from({ length: Math.max(days, 14) }, (_, i) => {
      const d = daysAgo(Math.max(days, 14) - 1 - i);
      return { day: d, views: viewsMap.get(d) ?? 0 };
    });

    const subs = (() => {
      const row = settingRow(ctx.db, 'subscriptions.list');
      try {
        const list = row ? (JSON.parse(row.value) as { service: string; monthlyUsd: number }[]) : [];
        return { count: list.length, monthlyUsd: list.reduce((a, s) => a + (s.monthlyUsd || 0), 0) };
      } catch {
        return { count: 0, monthlyUsd: 0 };
      }
    })();

    const kt = await safe(async () => await ktOverview(db));
    // Doanh thu cùng kỳ tháng trước (ngày 1 → cùng ngày) để so công bằng với tháng đang chạy.
    const revenueBetween = async (a: string, b: string) =>
      ((await one<{ v: number }>(`SELECT COALESCE(SUM(COALESCE(p.paid_vnd, p.amount_vnd)),0) v FROM crm_payments p JOIN crm_contracts c ON c.id = p.contract_id
        WHERE c.deleted_at IS NULL AND c.status != 'huy' AND p.paid_at IS NOT NULL AND substr(p.paid_at,1,10) BETWEEN ? AND ?`, a, b))?.v ?? 0) +
      ((await one<{ v: number }>(`SELECT COALESCE(SUM(t.amount_vnd),0) v FROM kt_transactions t LEFT JOIN crm_payments p ON p.id = t.crm_payment_id
        WHERE t.deleted_at IS NULL AND t.direction = 'thu' AND t.category IN ('doanh-thu','thu-khac') AND (t.crm_payment_id IS NULL OR p.paid_at IS NULL) AND t.date BETWEEN ? AND ?`, a, b))?.v ?? 0);
    const now = new Date();
    const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const pmLast = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const revenuePrevMtdVnd = await revenueBetween(dayStr(pm), dayStr(new Date(pm.getFullYear(), pm.getMonth(), Math.min(now.getDate(), pmLast))));
    const rc = await safe(async () => await ktReceivables(db));
    const crm = await safe(async () => await crmStats(db, from, today));

    return c.json({
      days,
      generatedAt: new Date().toISOString(),
      crm,
      finance: kt && { cashVnd: kt.cashVnd, cashChangePct: kt.cashChangePct, revenueVnd: kt.revenueVnd, revenuePrevVnd: kt.revenuePrevVnd, revenuePrevMtdVnd,
        costVnd: kt.costVnd, profitVnd: kt.profitVnd, runwayMonths: kt.runwayMonths, monthly: kt.monthly },
      receivables: rc && { totalVnd: rc.totalVnd, overdueVnd: rc.overdueVnd, buckets: rc.buckets },
      care: { byStatus: careByStatus, needsHuman, byMode: careByMode,
        threads: (await one<{ n: number }>('SELECT COUNT(*) n FROM zalo_threads'))?.n ?? 0 },
      content: { byStage: contentByStage, dream: { ...(dream ?? { videos: 0, channels: 0, topRatio: null }), top: dreamTop } },
      social: { platforms: [...platforms.values()], viewsByDay },
      ai: {
        runsByDay,
        runsInPeriod: runsByDay.filter((r) => r.day >= from).reduce((a, r) => a + r.ok + r.fail, 0),
        runsToday: runsByDay.find((r) => r.day === today)?.ok ?? 0,
        failedInPeriod: runsByDay.filter((r) => r.day >= from).reduce((a, r) => a + r.fail, 0),
        topBots: topBots.map((b) => ({ name: botNames.get(b.botId) ?? b.botId, runs: b.runs })),
        tasksByStatus, tasksByKind,
      },
      agents: { summary: agentSummary, list: agents },
      brain: { notes: (await one<{ n: number }>('SELECT COUNT(*) n FROM brain_docs'))?.n ?? 0, folders: (await one<{ n: number }>('SELECT COUNT(DISTINCT folder_id) n FROM brain_docs'))?.n ?? 0 },
      subscriptions: subs,
    });
  });
  return app;
}
