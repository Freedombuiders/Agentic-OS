// Gộp số đo thành bảng điều khiển kênh. Phần tính là hàm thuần (nhận PostFact), phần đọc DB ở cuối file.
import type { ChannelDashboard, ChannelInsight, ChannelKpi, PillarVerdict } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { isOwnChannel } from '../../channels/profiles.js';
import { gradeOf, metricsFor } from '../insights/index.js';
import { addDays, dayRange } from '../util.js';
import { loadTaxonomy } from '../analysis/taxonomy.js';
import {
  erOf, formatOf, hasOnTimeSnap, interactions, latestSnap, loadFacts, localParts, median, refSnap, TZ, type Format, type PostFact,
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

export const postEr = (p: PostFact): number | null => erOf(refSnap(p), p.erBase);
export const erMedianOf = (ps: PostFact[]): number | null => median(nz(ps.map(postEr)));

// ── KPI ───────────────────────────────────────────────────────────────

interface PeriodStats { reach: number | null; er: number | null; inter: number | null; shareRate: number | null; cpp: number | null }
function stats(ps: PostFact[], yt = false): PeriodStats {
  const snaps = ps.map(refSnap);
  const withReach = snaps.filter((s) => s && s.reach !== null && s.reach > 0);
  const reach = yt ? sum(snaps.map((s) => s?.views ?? null)) : sum(snaps.map((s) => s?.reach ?? null)); // YouTube không có reach: dùng lượt xem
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

export type Platform = 'facebook' | 'youtube' | 'instagram' | string;

export function buildKpis(a: { facts: PostFact[]; daily: DailyRow[]; win: Window; platform?: Platform }): ChannelKpi[] {
  const { facts, daily, win } = a;
  const yt = a.platform === 'youtube';
  const cur = facts.filter((p) => inDays(p, win.start, win.end));
  const prev = facts.filter((p) => inDays(p, win.prevStart, win.prevEnd));
  const sc = stats(cur, yt); const sp = stats(prev, yt);
  // Chỉ bài có ảnh chụp đúng mốc mới đáng so; ảnh chụp lần đầu thấy bài là số cộng dồn cả đời nên không so kỳ với kỳ.
  const prevMeasured = prev.filter(hasOnTimeSnap).length;
  // YouTube chỉ có số cộng dồn cả đời của từng video (chụp lúc thấy lần đầu), so kỳ với kỳ là so các video khác tuổi: không so.
  const thin = yt || prevMeasured < MIN_PREV_POSTS;
  const days = dayRange(win.start, win.end);

  const byDay = new Map(daily.map((d) => [d.day, d]));
  const dailyReach = (from: string, to: string) => sum(dayRange(from, to).map((d) => byDay.get(d)?.reach ?? null));
  const coverage = (from: string, to: string) => { const ds = dayRange(from, to); return ds.filter((d) => byDay.get(d)?.reach != null).length / (ds.length || 1); };
  const reachCur = dailyReach(win.start, win.end) ?? sc.reach;
  // Chỉ so kỳ trước khi đủ số: ≥ 50% số ngày có số theo ngày (cả hai kỳ), hoặc cùng dựa trên reach bài với ≥ 3 bài đã đo.
  const dailyOk = coverage(win.prevStart, win.prevEnd) >= MIN_DAY_COVERAGE && dailyReach(win.start, win.end) !== null;
  const postsOk = !thin && dailyReach(win.start, win.end) === null;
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
    k('reach', yt ? 'Lượt xem' : 'Tiếp cận', reachCur, 'count', pctDelta(reachCur, reachPrev), 'pct', null, reachSpark),
    k('er', yt ? 'ER trung vị (trên lượt xem)' : 'ER trung vị', sc.er, 'pct', thin ? null : diff(sc.er, sp.er), 'pt', null, dayOfEach(cur, days, erMedianOf)),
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
    const avg = (f: (s: NonNullable<Awaited<ReturnType<typeof refSnap>>>) => number | null) => {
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
  const cards = ps.map((p) => ({ p, s: refSnap(p) })).filter((x) => x.s && (x.s.ageHours ?? 0) >= 24 && erOf(x.s, x.p.erBase) !== null)
    .map(({ p, s }) => ({
      postId: p.id, title: p.title, thumbnailUrl: p.thumb, publishedAt: p.publishedAt, er: erOf(s, p.erBase), views: s!.views, reach: s!.reach,
      reactions: s!.reactions, comments: s!.comments, shares: s!.shares, grade: gradeOfPost(p.id),
    }));
  cards.sort((a, b) => b.er! - a.er!);
  const top = cards.slice(0, 3);
  const bottom = cards.slice(top.length).slice(-3).reverse();
  return { top, bottom };
}

// ── bài theo ngày, bài gần đây ────────────────────────────────────────

/** Giá trị đại diện của một ảnh chụp: video/YouTube dùng lượt xem, bài khác dùng tiếp cận. */
const valueOf = (p: PostFact, s: { views: number | null; reach: number | null } | null, yt: boolean): number | null => {
  if (!s) return null;
  const f = formatOf(p);
  return yt || f === 'reel' || f === 'video' ? (s.views ?? s.reach) : (s.reach ?? s.views);
};

/** Bài nổi nhất mỗi ngày (theo giá trị của ảnh chụp tham chiếu) trong khoảng [from, to]. */
export function buildDayPosts(ps: PostFact[], from: string, to: string, yt = false): ChannelDashboard['dayPosts'] {
  const best = new Map<string, { p: PostFact; v: number }>();
  for (const p of ps) {
    const day = localParts(p.publishedAt).day;
    if (day < from || day > to) continue;
    const v = valueOf(p, refSnap(p), yt);
    if (v === null) continue;
    const b = best.get(day);
    if (!b || v > b.v) best.set(day, { p, v });
  }
  return [...best].sort((a, b) => a[0].localeCompare(b[0])).map(([day, { p, v }]) => ({ day, postId: p.id, title: p.title, thumbnailUrl: p.thumb, value: v }));
}

/** Giá trị lúc `target` giờ tuổi: ảnh chụp gần nhất trong [36, 72]; không có thì nội suy theo log thời gian giữa hai ảnh kẹp; không thì null. */
export function valueAtAge(p: PostFact, yt: boolean, target = 48): number | null {
  const pts = p.snaps.filter((s) => s.ageHours !== null && valueOf(p, s, yt) !== null).map((s) => ({ h: s.ageHours!, v: valueOf(p, s, yt)! })).sort((a, b) => a.h - b.h);
  const near = pts.filter((x) => x.h >= 36 && x.h <= 72).sort((a, b) => Math.abs(a.h - target) - Math.abs(b.h - target))[0];
  if (near) return near.v;
  const lo = [...pts].reverse().find((x) => x.h < target);
  const hi = pts.find((x) => x.h > target);
  if (!lo || !hi) return null;
  const t = (Math.log(target + 1) - Math.log(lo.h + 1)) / (Math.log(hi.h + 1) - Math.log(lo.h + 1));
  return Math.round(lo.v + (hi.v - lo.v) * t);
}

export function buildRecent(ps: PostFact[], now: Date, yt = false, limit = 8): ChannelDashboard['recent'] {
  const picked = [...ps].filter((p) => Date.parse(p.publishedAt) <= now.getTime()).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit);
  const rows = picked.map((p, i) => ({
    postId: p.id, title: p.title, thumbnailUrl: p.thumb, permalink: p.permalink, publishedAt: p.publishedAt,
    ageHours: Math.max(0, (now.getTime() - Date.parse(p.publishedAt)) / 3600_000),
    value48h: valueAtAge(p, yt), current: valueOf(p, latestSnap(p), yt), isNewest: i === 0,
  }));
  return rows.sort((a, b) => (a.value48h === null ? 1 : 0) - (b.value48h === null ? 1 : 0) || (b.value48h ?? 0) - (a.value48h ?? 0));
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
  platform?: Platform;
}

export function buildDashboard(i: DashboardInput): ChannelDashboard {
  const win = windowOf(i.now, i.days);
  const cur = i.facts.filter((p) => inDays(p, win.start, win.end));
  const days = dayRange(win.start, win.end);
  const pdays = dayRange(win.prevStart, win.prevEnd);
  const by = new Map(i.daily.map((d) => [d.day, d]));
  const platform = i.platform ?? 'facebook';
  const yt = platform === 'youtube';
  const fb = platform === 'facebook';
  const kpis = buildKpis({ facts: i.facts, daily: i.daily, win, platform });
  const { pillars, winner } = i.isTony ? buildPillars(cur, i.labels.pillars) : { pillars: [], winner: null };
  const built = buildFunnel(cur);
  const funnel = yt ? built.funnel.filter((f) => f.key !== 'reach') : built.funnel; // YouTube không có tiếp cận
  const mix = built.mix;
  const measured = cur.filter((p) => p.snaps.length > 0);
  const last = i.facts.flatMap((p) => p.snaps.map((s) => s.capturedAt)).sort().pop() ?? null;

  const notes: string[] = [];
  if (fb && !i.connected) notes.push('Page chưa nối Facebook qua Composio nên chưa có số đo.');
  else if (cur.length && measured.length < cur.length) notes.push(`Mới đo ${measured.length}/${cur.length} bài, số liệu còn thiếu và sẽ đầy dần.`);
  if (fb && cur.length && !cur.some((p) => p.extra)) notes.push('Chưa có số click / xem 3 giây (chờ đồng bộ số đo phụ).');
  const hasDaily = i.daily.some((d) => d.reach !== null);
  if (!hasDaily) notes.push(yt ? 'Chưa có lượt xem theo ngày (YouTube Analytics chưa cấp quyền hoặc chưa đồng bộ); thẻ Lượt xem cộng từ số đo từng video.'
    : platform === 'instagram' ? 'Chưa có tiếp cận theo ngày của tài khoản; thẻ Tiếp cận cộng từ số đo từng bài.' : 'Chưa có số theo ngày của Page.');
  if (yt) notes.push('Lượt xem của từng video là số cộng dồn tại lúc đo; ER = (like + bình luận) / lượt xem.');
  const er = kpis.find((k) => k.key === 'er');
  if (!fb && er && er.value !== null && er.delta === null) notes.push(yt ? 'Không so ER, tương tác, bình luận với kỳ trước vì đó là số cộng dồn của từng video.' : 'Chưa so với kỳ trước vì kỳ trước thiếu số đo đúng mốc.');
  if (fb && i.isTony && !pillars.length && cur.length) notes.push('Chưa có bài nào được phân tích trụ nội dung.');

  return {
    page: i.page, days: i.days, posts: cur.length, kpis,
    dailyMetric: yt ? 'views' : 'reach',
    reachDaily: days.map((day) => ({ day, reach: by.get(day)?.reach ?? null })),
    followsDaily: days.map((day) => ({ day, newFollows: by.get(day)?.followsGained ?? null, followers: by.get(day)?.followers ?? null })),
    reachDailyPrev: pdays.map((day) => ({ day, reach: by.get(day)?.reach ?? null })),
    followsDailyPrev: pdays.map((day) => ({ day, newFollows: by.get(day)?.followsGained ?? null, followers: by.get(day)?.followers ?? null })),
    dayPosts: buildDayPosts(i.facts, win.prevStart, win.end, yt),
    recent: buildRecent(i.facts, i.now, yt),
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

export async function latestInsight(ctx: ServerContext, channelId: string): Promise<ChannelInsight | null> {
  const r = (await ctx.db.prepare('SELECT channel_id, days, created_at, summary_json, actions_json FROM mkt_channel_insight WHERE channel_id = ? ORDER BY created_at DESC LIMIT 1').get(channelId)) as
    | { channel_id: string; days: number; created_at: string; summary_json: string; actions_json: string } | undefined;
  if (!r) return null;
  try { return { channelId: r.channel_id, days: r.days, createdAt: r.created_at, summary: JSON.parse(r.summary_json), actions: JSON.parse(r.actions_json) }; } catch { return null; }
}

export async function readDashboard(ctx: ServerContext, channelId: string, days: number, now = new Date()): Promise<ChannelDashboard | null> {
  const ch = (await ctx.db.prepare('SELECT id, name, avatar_url, external_id FROM mkt_channels WHERE id = ?').get(channelId)) as { id: string; name: string; avatar_url: string | null; external_id: string } | undefined;
  if (!ch) return null;
  const win = windowOf(now, days);
  const facts = await loadFacts(ctx, channelId, new Date(Date.parse(`${win.prevStart}T00:00:00Z`) - 86400_000).toISOString(), new Date(now.getTime() + 86400_000).toISOString());
  const platform = channelId.split(':')[0] ?? 'facebook';
  const daily: DailyRow[] = ((await ctx.db.prepare('SELECT day, followers, follows_gained, reach FROM mkt_channel_daily WHERE channel_id = ? AND day >= ? AND day <= ? ORDER BY day').all(channelId, addDays(win.prevStart, -3), win.end)) as Array<{ day: string; followers: number | null; follows_gained: number | null; reach: number | null }>)
    .map((d) => ({ day: d.day, followers: d.followers, followsGained: d.follows_gained, reach: d.reach }));
  if (platform === 'youtube') {
    // YouTube không có reach: số theo ngày là lượt xem trong mkt_yt_channel_daily.
    const byDay = new Map(daily.map((d) => [d.day, d]));
    const ytRows = (await ctx.db.prepare('SELECT day, views, subscribers_gained FROM mkt_yt_channel_daily WHERE channel_id = ? AND day >= ? AND day <= ? ORDER BY day').all(ch.external_id, addDays(win.prevStart, -3), win.end)) as Array<{ day: string; views: number | null; subscribers_gained: number | null }>;
    for (const r of ytRows) {
      const d = byDay.get(r.day) ?? { day: r.day, followers: null, followsGained: null, reach: null };
      d.reach = r.views; d.followsGained = r.subscribers_gained ?? d.followsGained;
      if (!byDay.has(r.day)) { byDay.set(r.day, d); daily.push(d); }
    }
    daily.sort((a, b) => a.day.localeCompare(b.day));
  }
  const t = await loadTaxonomy(ctx);
  const m = await metricsFor(ctx, facts.map((f) => f.id));
  const ups = (await ctx.db.prepare("SELECT p.id, p.title, p.text, p.post_type, p.permalink, p.scheduled_at, p.sort_at, a.verdict FROM mkt_posts p LEFT JOIN mkt_post_analysis a ON a.post_id = p.id WHERE p.channel_id = ? AND p.status IN ('scheduled','draft') ORDER BY p.sort_at LIMIT 5").all(channelId)) as Array<{ id: string; title: string | null; text: string; post_type: string | null; permalink: string | null; scheduled_at: string | null; sort_at: string; verdict: string | null }>;
  const connected = platform !== 'facebook' || !!await ctx.db.prepare('SELECT 1 FROM mkt_fb_page_accounts WHERE page_id = ? AND connected_account_id IS NOT NULL').get(ch.external_id);
  const lastFol = [...daily].reverse().find((d) => d.followers !== null)?.followers ?? null;
  return buildDashboard({
    now, days, facts, daily, connected, platform, isTony: await isOwnChannel(ctx, ch),
    page: { id: ch.external_id, channelId: ch.id, name: ch.name, avatarUrl: ch.avatar_url, followers: lastFol },
    labels: { pillars: t.pillars, hooks: t.hookTypes, formulas: t.formulas },
    upcoming: ups.map((u) => ({
      postId: u.id, title: (u.title?.trim() || u.text.split('\n').find((l) => l.trim())?.trim() || '').slice(0, 90), scheduledAt: u.scheduled_at ?? u.sort_at,
      format: formatOf({ postType: u.post_type, permalink: u.permalink, vertical: null, lengthS: null, mediaCount: null }), verdict: u.verdict ?? 'chua-kiem',
    })),
    insight: await latestInsight(ctx, channelId),
    gradeOfPost: (id) => m.get(id)?.grade ?? gradeOf(null),
  });
}
