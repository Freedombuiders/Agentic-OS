// Gộp số đo thành bảng điều khiển kênh. Phần tính là hàm thuần (nhận PostFact), phần đọc DB ở cuối file.
import type { ChannelDashboard, ChannelInsight, ChannelKpi, PillarVerdict } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { gradeOf, metricsFor } from '../insights/index.js';
import { addDays, dayRange } from '../util.js';
import { loadTaxonomy } from '../analysis/taxonomy.js';
import {
  erOf, formatOf, interactions, latestSnap, loadFacts, localParts, median, refSnap, TZ, type Format, type PostFact,
} from './data.js';

export interface DailyRow { day: string; followers: number | null; followsGained: number | null; reach: number | null }

const sum = (xs: Array<number | null>): number | null => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};
const nz = (xs: Array<number | null>): number[] => xs.filter((x): x is number => x !== null);
const pctDelta = (cur: number | null, prev: number | null): number | null => (cur !== null && prev !== null && prev > 0 ? ((cur - prev) / prev) * 100 : null);
const diff = (cur: number | null, prev: number | null): number | null => (cur !== null && prev !== null ? cur - prev : null);

export interface Window { start: string; end: string; prevStart: string; prevEnd: string }
/** Cửa sổ `days` ngày kết thúc ở ngày hiện tại (giờ Việt Nam) và cửa sổ liền trước cùng độ dài. */
export function windowOf(now: Date, days: number): Window {
  const end = localParts(now).day;
  const start = addDays(end, -(days - 1));
  return { start, end, prevStart: addDays(start, -days), prevEnd: addDays(start, -1) };
}
export const inDays = (p: PostFact, a: string, b: string): boolean => { const d = localParts(p.publishedAt).day; return d >= a && d <= b; };

// ── ER theo kỳ ────────────────────────────────────────────────────────

export const postEr = (p: PostFact): number | null => erOf(refSnap(p));
export const erMedianOf = (ps: PostFact[]): number | null => median(nz(ps.map(postEr)));

// ── KPI ───────────────────────────────────────────────────────────────

interface PeriodStats { reach: number | null; er: number | null; inter: number | null; shareRate: number | null; cpp: number | null }
function stats(ps: PostFact[]): PeriodStats {
  const snaps = ps.map(refSnap);
  const withReach = snaps.filter((s) => s && s.reach !== null && s.reach > 0);
  const reach = sum(snaps.map((s) => s?.reach ?? null));
  const sharesOnReach = sum(withReach.map((s) => s!.shares));
  const reachOnShares = sum(withReach.filter((s) => s!.shares !== null).map((s) => s!.reach));
  const comments = nz(snaps.map((s) => s?.comments ?? null));
  return {
    reach, er: erMedianOf(ps), inter: sum(snaps.map(interactions)),
    shareRate: sharesOnReach !== null && reachOnShares ? (sharesOnReach / reachOnShares) * 1000 : null,
    cpp: comments.length ? comments.reduce((a, b) => a + b, 0) / comments.length : null,
  };
}

const dayOfEach = (ps: PostFact[], days: string[], f: (x: PostFact[]) => number | null): number[] =>
  days.map((d) => f(ps.filter((p) => localParts(p.publishedAt).day === d))).filter((x): x is number => x !== null);

/** Ngưỡng đủ số kỳ trước để tính delta. */
export const MIN_DAY_COVERAGE = 0.5;
export const MIN_PREV_POSTS = 3;

export function buildKpis(a: { facts: PostFact[]; daily: DailyRow[]; win: Window }): ChannelKpi[] {
  const { facts, daily, win } = a;
  const cur = facts.filter((p) => inDays(p, win.start, win.end));
  const prev = facts.filter((p) => inDays(p, win.prevStart, win.prevEnd));
  const sc = stats(cur); const sp = stats(prev);
  const prevMeasured = prev.filter((p) => refSnap(p) !== null).length;
  const thin = prevMeasured < MIN_PREV_POSTS; // kỳ trước quá ít bài đã đo thì không so
  const days = dayRange(win.start, win.end);

  const byDay = new Map(daily.map((d) => [d.day, d]));
  const dailyReach = (from: string, to: string) => sum(dayRange(from, to).map((d) => byDay.get(d)?.reach ?? null));
  const coverage = (from: string, to: string) => { const ds = dayRange(from, to); return ds.filter((d) => byDay.get(d)?.reach != null).length / (ds.length || 1); };
  const reachCur = dailyReach(win.start, win.end) ?? sc.reach; // thiếu số theo ngày của Page thì dùng tổng reach của bài
  // Chỉ so kỳ trước khi đủ số: ≥ 50% số ngày có số theo ngày (cả hai kỳ), hoặc cùng dựa trên reach bài với ≥ 3 bài đã đo.
  const dailyOk = coverage(win.prevStart, win.prevEnd) >= MIN_DAY_COVERAGE && dailyReach(win.start, win.end) !== null;
  const postsOk = prevMeasured >= MIN_PREV_POSTS && dailyReach(win.start, win.end) === null;
  const reachPrev = dailyOk ? dailyReach(win.prevStart, win.prevEnd) : postsOk ? sp.reach : null;
  const reachSpark = days.map((d) => byDay.get(d)?.reach ?? null).filter((x): x is number => x !== null);

  const fol = daily.filter((d) => d.followers !== null && d.day <= win.end).sort((x, y) => x.day.localeCompare(y.day));
  const folNow = [...fol].reverse().find((d) => d.day >= win.start) ?? null;
  const folBefore = [...fol].reverse().find((d) => d.day < win.start) ?? fol.find((d) => d.day >= win.start) ?? null;
  const folPrevEnd = [...fol].reverse().find((d) => d.day <= win.prevEnd) ?? null;

  const k = (key: ChannelKpi['key'], label: string, value: number | null, unit: ChannelKpi['unit'], delta: number | null, deltaUnit: ChannelKpi['deltaUnit'], extra: number | null, spark: number[]): ChannelKpi =>
    ({ key, label, value, unit, delta, deltaUnit, extra, spark });
  return [
    k('followers', 'Người theo dõi', folNow?.followers ?? null, 'count', folNow && folPrevEnd ? pctDelta(folNow.followers, folPrevEnd.followers) : null, 'pct',
      folNow && folBefore ? folNow.followers! - folBefore.followers! : null, days.map((d) => byDay.get(d)?.followers ?? null).filter((x): x is number => x !== null)),
    k('reach', 'Tiếp cận', reachCur, 'count', pctDelta(reachCur, reachPrev), 'pct', null, reachSpark),
    k('er', 'ER trung vị', sc.er, 'pct', thin ? null : diff(sc.er, sp.er), 'pt', null, dayOfEach(cur, days, erMedianOf)),
    k('interactions', 'Tương tác', sc.inter, 'count', thin ? null : pctDelta(sc.inter, sp.inter), 'pct', null, dayOfEach(cur, days, (x) => stats(x).inter)),
    k('shareRate', 'Tỷ lệ chia sẻ', sc.shareRate, 'permille', thin ? null : diff(sc.shareRate, sp.shareRate), 'pt', null, dayOfEach(cur, days, (x) => stats(x).shareRate)),
    k('commentsPerPost', 'Bình luận / bài', sc.cpp, 'count', thin ? null : pctDelta(sc.cpp, sp.cpp), 'pct', null, dayOfEach(cur, days, (x) => stats(x).cpp)),
  ];
}

// ── trụ nội dung ──────────────────────────────────────────────────────

type PillarOut = ChannelDashboard['pillars'][number];
/**
 * Luật phán trụ (index = tỷ trọng tương tác ÷ tỷ trọng số bài):
 *   index ≥ 1,3 và ≥ 3 bài → thang (thắng);  index ≥ 1,3 và < 3 bài → hua-hen (hứa hẹn, chưa đủ mẫu)
 *   1,0 ≤ index < 1,3 → tot;  0,8 ≤ index < 1,0 → giu;  0,5 ≤ index < 0,8 → sua
 *   index < 0,5 và ≥ 3 bài → cat (cắt);  index < 0,5 và < 3 bài → sua (ít bài, chưa dám cắt)
 */
export function pillarVerdict(index: number | null, posts: number): PillarVerdict {
  if (index === null) return 'sua';
  if (index >= 1.3) return posts >= 3 ? 'thang' : 'hua-hen';
  if (index >= 1.0) return 'tot';
  if (index >= 0.8) return 'giu';
  if (index >= 0.5) return 'sua';
  return posts >= 3 ? 'cat' : 'sua';
}

export function buildPillars(ps: PostFact[], labels: Record<number, string>): { pillars: PillarOut[]; winner: PillarOut | null } {
  const tagged = ps.filter((p) => p.pillar !== null);
  if (!tagged.length) return { pillars: [], winner: null };
  const totalInter = sum(tagged.map((p) => interactions(refSnap(p)))) ?? 0;
  const groups = new Map<number, PostFact[]>();
  for (const p of tagged) groups.set(p.pillar!, [...(groups.get(p.pillar!) ?? []), p]);
  const pillars = [...groups].sort((a, b) => a[0] - b[0]).map(([pillar, g]): PillarOut => {
    const inter = sum(g.map((p) => interactions(refSnap(p)))) ?? 0;
    const postShare = g.length / tagged.length;
    const interactionShare = totalInter > 0 ? inter / totalInter : 0;
    const index = totalInter > 0 ? interactionShare / postShare : null;
    const avg = (f: (s: NonNullable<ReturnType<typeof refSnap>>) => number | null) => {
      const v = nz(g.map((p) => { const s = refSnap(p); return s ? f(s) : null; }));
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    return {
      pillar, label: labels[pillar] ?? `Trụ ${pillar}`, posts: g.length, postShare, interactionShare, index, erMedian: erMedianOf(g),
      commentsPerPost: avg((s) => s.comments), sharesPerPost: avg((s) => s.shares), verdict: pillarVerdict(index, g.length),
    };
  });
  const best = (v: PillarVerdict) => pillars.filter((p) => p.verdict === v).sort((a, b) => (b.index ?? 0) - (a.index ?? 0))[0];
  return { pillars, winner: best('thang') ?? best('hua-hen') ?? null };
}

// ── định dạng, khung giờ, hook ────────────────────────────────────────

export const FORMATS: Format[] = ['reel', 'video', 'photo', 'text', 'link', 'album'];
export function buildFormats(ps: PostFact[]): ChannelDashboard['formats'] {
  return FORMATS.map((format) => {
    const g = ps.filter((p) => formatOf(p) === format);
    return { format, posts: g.length, erMedian: erMedianOf(g), lowSample: g.length < 3 };
  }).filter((f) => f.posts > 0);
}

/** Khung giờ (giờ Việt Nam): 06–09, 09–12, 12–14, 14–18, 18–21, 21–24. Bài đăng 00–06 giờ không thuộc khung nào. */
export function slotOf(hour: number): number | null {
  if (hour >= 6 && hour < 9) return 0;
  if (hour < 12 && hour >= 9) return 1;
  if (hour >= 12 && hour < 14) return 2;
  if (hour >= 14 && hour < 18) return 3;
  if (hour >= 18 && hour < 21) return 4;
  if (hour >= 21 && hour < 24) return 5;
  return null;
}
export function buildHeat(ps: PostFact[]): ChannelDashboard['heat'] {
  const cells = new Map<string, PostFact[]>();
  for (const p of ps) {
    const l = localParts(p.publishedAt);
    const slot = slotOf(l.hour);
    if (slot === null) continue;
    const key = `${l.weekday}:${slot}`;
    cells.set(key, [...(cells.get(key) ?? []), p]);
  }
  const out: ChannelDashboard['heat'] = [];
  for (let weekday = 0; weekday < 7; weekday++) for (let slot = 0; slot < 6; slot++) {
    const g = cells.get(`${weekday}:${slot}`) ?? [];
    out.push({ weekday, slot, erMedian: erMedianOf(g), posts: g.length });
  }
  return out;
}

export function buildBuckets(ps: PostFact[], by: (p: PostFact) => string | null, label: (k: string) => string): ChannelDashboard['hooks'] {
  const m = new Map<string, PostFact[]>();
  for (const p of ps) { const k = by(p); if (k) m.set(k, [...(m.get(k) ?? []), p]); }
  return [...m].map(([hookType, g]) => ({
    hookType, label: label(hookType), posts: g.length, erMedian: erMedianOf(g), viewsMedian: median(nz(g.map((p) => refSnap(p)?.views ?? null))),
  })).sort((a, b) => b.posts - a.posts);
}

// ── phễu, tổng hợp ────────────────────────────────────────────────────

export function buildFunnel(ps: PostFact[]): { funnel: ChannelDashboard['funnel']; mix: ChannelDashboard['mix'] } {
  const snaps = ps.map(refSnap);
  const clicks = sum(ps.map((p) => p.extra?.clicks ?? null));
  const shares = sum(snaps.map((s) => s?.shares ?? null));
  const inter = sum(snaps.map(interactions));
  const actions = clicks !== null || shares !== null ? (clicks ?? 0) + (shares ?? 0) : null;
  return {
    funnel: [
      { key: 'views', label: 'Lượt xem', value: sum(snaps.map((s) => s?.views ?? null)) },
      { key: 'reach', label: 'Tiếp cận', value: sum(snaps.map((s) => s?.reach ?? null)) },
      { key: 'engaged', label: 'Tương tác', value: inter },
      { key: 'actions', label: 'Hành động (click + chia sẻ)', value: actions },
    ],
    mix: [
      { key: 'reaction', value: sum(snaps.map((s) => s?.reactions ?? null)) },
      { key: 'comment', value: sum(snaps.map((s) => s?.comments ?? null)) },
      { key: 'share', value: shares },
      { key: 'click', value: clicks },
    ],
  };
}

// ── bài tốt nhất / kém nhất ───────────────────────────────────────────

export function buildTopBottom(ps: PostFact[], gradeOfPost: (id: string) => 'A' | 'B' | 'C' | null = () => null): { top: ChannelDashboard['top']; bottom: ChannelDashboard['bottom'] } {
  const cards = ps.map((p) => ({ p, s: refSnap(p) })).filter((x) => x.s && (x.s.ageHours ?? 0) >= 24 && x.s.reach !== null && x.s.reach > 0 && erOf(x.s) !== null)
    .map(({ p, s }) => ({
      postId: p.id, title: p.title, thumbnailUrl: p.thumb, publishedAt: p.publishedAt, er: erOf(s), views: s!.views, reach: s!.reach,
      reactions: s!.reactions, comments: s!.comments, shares: s!.shares, grade: gradeOfPost(p.id),
    }));
  cards.sort((a, b) => b.er! - a.er!);
  const top = cards.slice(0, 3);
  const bottom = cards.slice(top.length).slice(-3).reverse();
  return { top, bottom };
}

// ── ghép toàn bộ ──────────────────────────────────────────────────────

export interface DashboardInput {
  now: Date; days: number;
  page: ChannelDashboard['page'];
  facts: PostFact[]; daily: DailyRow[];
  isTony: boolean; connected: boolean;
  labels: { pillars: Record<number, string>; hooks: Record<string, string>; formulas: Record<string, string> };
  upcoming: ChannelDashboard['upcoming'];
  insight: ChannelInsight | null;
  gradeOfPost?: (id: string) => 'A' | 'B' | 'C' | null;
}

export function buildDashboard(i: DashboardInput): ChannelDashboard {
  const win = windowOf(i.now, i.days);
  const cur = i.facts.filter((p) => inDays(p, win.start, win.end));
  const days = dayRange(win.start, win.end);
  const by = new Map(i.daily.map((d) => [d.day, d]));
  const kpis = buildKpis({ facts: i.facts, daily: i.daily, win });
  const { pillars, winner } = i.isTony ? buildPillars(cur, i.labels.pillars) : { pillars: [], winner: null };
  const { funnel, mix } = buildFunnel(cur);
  const measured = cur.filter((p) => p.snaps.length > 0);
  const last = i.facts.flatMap((p) => p.snaps.map((s) => s.capturedAt)).sort().pop() ?? null;

  const notes: string[] = [];
  if (!i.connected) notes.push('Page chưa nối Facebook qua Composio nên chưa có số đo.');
  else if (cur.length && measured.length < cur.length) notes.push(`Mới đo ${measured.length}/${cur.length} bài, số liệu còn thiếu và sẽ đầy dần.`);
  if (cur.length && !cur.some((p) => p.extra)) notes.push('Chưa có số click / xem 3 giây (chờ đồng bộ số đo phụ).');
  if (!i.daily.length) notes.push('Chưa có số theo ngày của Page.');
  if (i.isTony && !pillars.length && cur.length) notes.push('Chưa có bài nào được phân tích trụ nội dung.');

  return {
    page: i.page, days: i.days, posts: cur.length, kpis,
    reachDaily: days.map((day) => ({ day, reach: by.get(day)?.reach ?? null })),
    followsDaily: days.map((day) => ({ day, newFollows: by.get(day)?.followsGained ?? null, followers: by.get(day)?.followers ?? null })),
    funnel, mix, pillars, winner,
    formats: buildFormats(cur), heat: buildHeat(cur),
    hooks: buildBuckets(cur, (p) => p.hookType, (k) => i.labels.hooks[k] ?? k),
    formulas: buildBuckets(cur, (p) => p.formula, (k) => i.labels.formulas[k] ?? k),
    ...buildTopBottom(cur, i.gradeOfPost),
    upcoming: i.upcoming, insight: i.insight, lastSnapshotAt: last,
    coverage: { measuredPosts: measured.length, totalPosts: cur.length, note: notes.join(' ') || 'Đủ số đo cho các bài trong kỳ.' },
  };
}

// ── đọc DB ────────────────────────────────────────────────────────────

export function latestInsight(ctx: ServerContext, channelId: string): ChannelInsight | null {
  const r = ctx.db.prepare('SELECT channel_id, days, created_at, summary_json, actions_json FROM mkt_channel_insight WHERE channel_id = ? ORDER BY created_at DESC LIMIT 1').get(channelId) as
    | { channel_id: string; days: number; created_at: string; summary_json: string; actions_json: string } | undefined;
  if (!r) return null;
  try { return { channelId: r.channel_id, days: r.days, createdAt: r.created_at, summary: JSON.parse(r.summary_json), actions: JSON.parse(r.actions_json) }; } catch { return null; }
}

export function readDashboard(ctx: ServerContext, channelId: string, days: number, now = new Date()): ChannelDashboard | null {
  const ch = ctx.db.prepare('SELECT id, name, avatar_url, external_id FROM mkt_channels WHERE id = ?').get(channelId) as { id: string; name: string; avatar_url: string | null; external_id: string } | undefined;
  if (!ch) return null;
  const win = windowOf(now, days);
  const facts = loadFacts(ctx, channelId, new Date(Date.parse(`${win.prevStart}T00:00:00Z`) - 86400_000).toISOString(), new Date(now.getTime() + 86400_000).toISOString());
  const daily = (ctx.db.prepare('SELECT day, followers, follows_gained, reach FROM mkt_channel_daily WHERE channel_id = ? AND day >= ? AND day <= ? ORDER BY day').all(channelId, addDays(win.prevStart, -3), win.end) as Array<{ day: string; followers: number | null; follows_gained: number | null; reach: number | null }>)
    .map((d) => ({ day: d.day, followers: d.followers, followsGained: d.follows_gained, reach: d.reach }));
  const t = loadTaxonomy(ctx);
  const m = metricsFor(ctx, facts.map((f) => f.id));
  const ups = ctx.db.prepare("SELECT p.id, p.title, p.text, p.post_type, p.permalink, p.scheduled_at, p.sort_at, a.verdict FROM mkt_posts p LEFT JOIN mkt_post_analysis a ON a.post_id = p.id WHERE p.channel_id = ? AND p.status IN ('scheduled','draft') ORDER BY p.sort_at LIMIT 5").all(channelId) as Array<{ id: string; title: string | null; text: string; post_type: string | null; permalink: string | null; scheduled_at: string | null; sort_at: string; verdict: string | null }>;
  const connected = !!ctx.db.prepare('SELECT 1 FROM mkt_fb_page_accounts WHERE page_id = ? AND connected_account_id IS NOT NULL').get(ch.external_id);
  const lastFol = [...daily].reverse().find((d) => d.followers !== null)?.followers ?? null;
  return buildDashboard({
    now, days, facts, daily, connected, isTony: /tony hoang/i.test(ch.name),
    page: { id: ch.external_id, channelId: ch.id, name: ch.name, avatarUrl: ch.avatar_url, followers: lastFol },
    labels: { pillars: t.pillars, hooks: t.hookTypes, formulas: t.formulas },
    upcoming: ups.map((u) => ({
      postId: u.id, title: (u.title?.trim() || u.text.split('\n').find((l) => l.trim())?.trim() || '').slice(0, 90), scheduledAt: u.scheduled_at ?? u.sort_at,
      format: formatOf({ postType: u.post_type, permalink: u.permalink, vertical: null, lengthS: null, mediaCount: null }), verdict: u.verdict ?? 'chua-kiem',
    })),
    insight: latestInsight(ctx, channelId),
    gradeOfPost: (id) => m.get(id)?.grade ?? gradeOf(null),
  });
}
