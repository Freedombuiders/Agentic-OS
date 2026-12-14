// Bảng bài đăng (có chỉ số so nền kênh), xuất CSV và đường cong theo mốc.
import type { ChannelCurve, ChannelPostRow, ChannelPosts } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { gradeOf, metricsFor } from '../insights/index.js';
import { loadTaxonomy } from '../analysis/taxonomy.js';
import { addDays } from '../util.js';
import { buildKpis, windowOf } from './dashboard.js';
import { erOf, formatOf, latestSnap, loadFacts, median, milestoneSnap, type PostFact, type Snap } from './data.js';

export type MilestoneSel = '24h' | '7d' | '28d' | 'latest';
export const MILESTONES = ['1h', '6h', '24h', '3d', '7d', '28d'] as const;

const snapFor = (p: PostFact, m: MilestoneSel): Snap | null => (m === 'latest' ? latestSnap(p) : milestoneSnap(p, m));

export function buildRows(
  facts: PostFact[], m: MilestoneSel,
  labels: { hooks: Record<string, string>; formulas: Record<string, string> } = { hooks: {}, formulas: {} },
  gradeOfPost: (id: string) => 'A' | 'B' | 'C' | null = () => null,
): ChannelPostRow[] {
  const base = facts.map((p) => ({ p, s: snapFor(p, m) }));
  const med = median(base.map((x) => erOf(x.s, x.p.erBase)).filter((x): x is number => x !== null));
  return base.map(({ p, s }) => {
    const er = erOf(s, p.erBase);
    return {
      postId: p.id, title: p.title, format: formatOf(p), pillar: p.pillar,
      hookType: p.hookType ? (labels.hooks[p.hookType] ?? p.hookType) : null, formula: p.formula ? (labels.formulas[p.formula] ?? p.formula) : null,
      publishedAt: p.publishedAt, views: s?.views ?? null, reach: s?.reach ?? null, er, index: er !== null && med !== null && med > 0 ? er / med : null,
      reactions: s?.reactions ?? null, comments: s?.comments ?? null, shares: s?.shares ?? null,
      clicks: p.extra?.clicks ?? null, avgWatchS: p.extra?.avgWatchS ?? null, views3s: p.extra?.views3s ?? null, grade: gradeOfPost(p.id),
    };
  }).sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
}

const HEAD: Array<[keyof ChannelPostRow, string]> = [
  ['postId', 'Mã bài'], ['title', 'Tiêu đề'], ['format', 'Định dạng'], ['pillar', 'Trụ nội dung'], ['hookType', 'Kiểu hook'], ['formula', 'Công thức'],
  ['publishedAt', 'Đăng lúc'], ['views', 'Lượt xem'], ['reach', 'Tiếp cận'], ['er', 'ER (%)'], ['index', 'Chỉ số so nền'],
  ['reactions', 'Phản ứng'], ['comments', 'Bình luận'], ['shares', 'Chia sẻ'], ['clicks', 'Click'], ['avgWatchS', 'Xem TB (giây)'], ['views3s', 'Xem 3 giây'], ['grade', 'Hạng'],
];

/** Một ô CSV: bọc ngoặc kép khi có dấu phẩy/ngoặc kép/xuống dòng; chặn công thức Excel (=, +, -, @ ở đầu). */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function rowsToCsv(rows: ChannelPostRow[]): string {
  const lines = [HEAD.map(([, h]) => csvCell(h)).join(',')];
  for (const r of rows) lines.push(HEAD.map(([k]) => csvCell(r[k])).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}

// ── đường cong ────────────────────────────────────────────────────────

export function buildCurve(post: PostFact, others: PostFact[]): ChannelCurve {
  const pts = (p: PostFact) => MILESTONES.map((m) => ({ m, s: milestoneSnap(p, m) }));
  const curve = pts(post).filter((x) => x.s).map(({ m, s }) => ({ milestone: m, views: s!.views, reach: s!.reach }));
  const pool = others.filter((o) => o.id !== post.id && o.vertical === post.vertical).slice(-30);
  const medianCurve = MILESTONES.map((m) => {
    const ss = pool.map((o) => milestoneSnap(o, m)).filter((s): s is Snap => !!s);
    if (!ss.length) return null;
    const v = ss.map((s) => s.views).filter((x): x is number => x !== null);
    const r = ss.map((s) => s.reach).filter((x): x is number => x !== null);
    return { milestone: m, views: median(v), reach: median(r) };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const s = latestSnap(post);
  return {
    curve, medianCurve,
    stats: { views3s: post.extra?.views3s ?? null, avgWatchS: post.extra?.avgWatchS ?? null, lengthS: post.lengthS, follows: post.extra?.follows ?? null, clicks: post.extra?.clicks ?? null, comments: s?.comments ?? null, shares: s?.shares ?? null },
  };
}

// ── đọc DB ────────────────────────────────────────────────────────────

export async function readPosts(ctx: ServerContext, channelId: string, days: number, m: MilestoneSel, now = new Date()): Promise<ChannelPosts> {
  const win = windowOf(now, days);
  const from = new Date(Date.parse(`${addDays(win.prevStart, -1)}T00:00:00Z`)).toISOString();
  const facts = await loadFacts(ctx, channelId, from, new Date(now.getTime() + 86400_000).toISOString());
  const daily = ((await ctx.db.prepare('SELECT day, followers, follows_gained, reach FROM mkt_channel_daily WHERE channel_id = ? AND day >= ? ORDER BY day').all(channelId, addDays(win.prevStart, -3))) as Array<{ day: string; followers: number | null; follows_gained: number | null; reach: number | null }>)
    .map((d) => ({ day: d.day, followers: d.followers, followsGained: d.follows_gained, reach: d.reach }));
  const t = await loadTaxonomy(ctx);
  const startMs = Date.parse(`${win.start}T00:00:00+07:00`);
  const inWin = facts.filter((p) => Date.parse(p.publishedAt) >= startMs);
  const g = await metricsFor(ctx, inWin.map((p) => p.id));
  return {
    rows: buildRows(inWin, m, { hooks: t.hookTypes, formulas: t.formulas }, (id) => g.get(id)?.grade ?? gradeOf(null)),
    kpis: buildKpis({ facts, daily, win }),
  };
}

export async function readCurve(ctx: ServerContext, postId: string): Promise<ChannelCurve | null> {
  const row = (await ctx.db.prepare('SELECT channel_id, published_at FROM mkt_posts WHERE id = ?').get(postId)) as { channel_id: string; published_at: string | null } | undefined;
  if (!row || !row.published_at) return null;
  const facts = await loadFacts(ctx, row.channel_id, '2000-01-01T00:00:00Z', '2100-01-01T00:00:00Z');
  const post = facts.find((f) => f.id === postId);
  if (!post) return null;
  const idx = facts.findIndex((f) => f.id === postId);
  return buildCurve(post, facts.slice(0, idx).concat(facts.slice(idx + 1)).filter((f) => f.snaps.length));
}
