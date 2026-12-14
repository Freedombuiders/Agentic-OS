// Dựng audit chiến lược nội dung từ dữ liệu bài đăng: chấm điểm, thống kê nhóm, công thức thắng, theo dõi thực thi.
// Toàn bộ số do code tính (score.ts, stats.ts, execution.ts); bot chỉ viết chữ (narrative.ts).
import {
  AUDIT_DIMENSIONS, RECIPE_DIMENSIONS, type AuditBucket, type AuditDimension, type AuditRecipe, type AuditTags, type AuditVideo, type ContentAudit, type RecipeDimension,
} from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { loadTaxonomy } from '../analysis/taxonomy.js';
import { TAG_V, topicLabels } from '../analysis/topics.js';
import { loadFacts, refSnap, type PostFact } from '../channel/data.js';
import { executionDrafts, tagKeys, type ExecDraft, type ExecPost, type PrevBucket } from './execution.js';
import { scorePosts } from './score.js';
import { scopeChannels } from './store.js';
import { bucketStats, rng, ridge, thompsonPick } from './stats.js';
import { seqMap } from "../../lib/seq.js";

export class AuditError extends Error {
  constructor(msg: string, readonly status: 400 | 404 | 409 | 500 = 400) { super(msg); }
}

export interface RidgeFit { intercept: number; coef: Record<string, number> }
export type AuditBuckets = Record<AuditDimension, AuditBucket[]>;
export interface ComputedAudit {
  scope: string;
  basis: ContentAudit['basis'];
  buckets: AuditBuckets;
  videos: AuditVideo[];
  recipe: AuditRecipe | null;
  ridge: RidgeFit | null;
  drafts: ExecDraft[];
}

const MAX_EVIDENCE = 8;
const isKhac = (k: string) => k === 'khac';
const emptyBuckets = (): AuditBuckets => ({ storyFormat: [], topic: [], hook: [], tactic: [], pillar: [] });

export function parseTags(raw: { hook_type: string | null; pillar: number | null; topic: string | null; story_format: string | null; tactics_json: string | null; tag_v: number } | undefined): AuditTags {
  const none: AuditTags = { storyFormat: null, topic: null, hook: null, tactics: [], pillar: null };
  if (!raw || raw.tag_v < TAG_V) return none;
  let tactics: string[] = [];
  try {
    const j = JSON.parse(raw.tactics_json ?? '[]') as unknown;
    if (Array.isArray(j)) tactics = j.filter((x): x is string => typeof x === 'string');
  } catch { /* bỏ */ }
  return { storyFormat: raw.story_format, topic: raw.topic, hook: raw.hook_type, tactics, pillar: raw.pillar === null ? null : String(raw.pillar) };
}

/** Phần chia sẻ: shares ÷ reach × 100 ở ảnh chụp tham chiếu; null khi thiếu. */
export function shareRateOf(p: PostFact): number | null {
  const s = refSnap(p);
  return s && s.shares !== null && s.reach !== null && s.reach > 0 ? (s.shares / s.reach) * 100 : null;
}

export async function computeAudit(ctx: ServerContext, scope: string, limit: number, now = new Date(), prev?: { buckets: AuditBuckets; to: string | null } | null): Promise<ComputedAudit> {
  const chans = await scopeChannels(ctx, scope);
  const from = new Date(now.getTime() - 365 * 86_400_000).toISOString();
  const to = new Date(now.getTime() + 86_400_000).toISOString();
  const byChannel = new Map<string, PostFact[]>();
  const factOf = new Map<string, PostFact>();
  const chanOf = new Map<string, { name: string; platform: string }>();
  for (const c of chans) {
    const facts = await loadFacts(ctx, c.id, from, to);
    byChannel.set(c.id, facts);
    chanOf.set(c.id, c);
    for (const f of facts) factOf.set(f.id, f);
  }
  const scored = scorePosts(byChannel, { now }).filter((p) => p.ratio !== null)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit);

  const anStmt = ctx.db.prepare("SELECT hook_type, pillar, topic, story_format, tactics_json, tag_v FROM mkt_post_analysis WHERE post_id = ? AND status = 'done'");
  const videos: AuditVideo[] = await seqMap(scored, async (sp) => {
        const f = factOf.get(sp.id)!;
        const ch = chanOf.get(sp.channelId)!;
        return {
          postId: sp.id, channelId: sp.channelId, channelName: ch.name, platform: ch.platform, title: f.title, permalink: f.permalink, thumb: f.thumb,
          publishedAt: sp.publishedAt, value: sp.value, valueKind: sp.metric, estimated: sp.estimated, ratio: sp.ratio, shareRate: shareRateOf(f),
          tags: parseTags((await anStmt.get(sp.id)) as Parameters<typeof parseTags>[0]),
        };
      });
  const sOf = new Map(scored.map((sp) => [sp.id, sp.s as number]));
  const hasTag = (t: AuditTags) => !!(t.storyFormat || t.topic || t.hook || t.pillar || t.tactics.length);
  const dates = videos.map((v) => v.publishedAt).sort();
  const basis = { posts: videos.length, tagged: videos.filter((v) => hasTag(v.tags)).length, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null, limit };

  // Nhãn hiển thị
  const t = await loadTaxonomy(ctx);
  const topics = await topicLabels(ctx);
  const labelOf = (dim: AuditDimension, key: string): string => {
    const m: Record<string, string> | undefined = dim === 'topic' ? topics : dim === 'hook' ? t.hookTypes : dim === 'storyFormat' ? t.storyFormats
      : dim === 'tactic' ? t.tactics : undefined;
    if (dim === 'pillar') return t.pillars[Number(key)] ?? key;
    return m?.[key] ?? key;
  };

  // ridge một lần trên mọi chiều
  const rows = videos.map((v) => ({
    features: AUDIT_DIMENSIONS.flatMap((d) => tagKeys(v.tags, d).filter((k) => !isKhac(k)).map((k) => `${d}:${k}`)),
    y: sOf.get(v.postId)!,
  }));
  const fit = ridge(rows);
  const ridgeFit: RidgeFit | null = fit ? { intercept: fit.intercept, coef: Object.fromEntries(fit.coef) } : null;

  const buckets = emptyBuckets();
  const ratioOf = new Map(videos.map((v) => [v.postId, v.ratio as number]));
  for (const dim of AUDIT_DIMENSIONS) {
    const withTag = videos.filter((v) => tagKeys(v.tags, dim).length);
    const stats = bucketStats(withTag.map((v) => ({ keys: tagKeys(v.tags, dim), s: sOf.get(v.postId)! })));
    buckets[dim] = stats.map((b) => {
      const c = ridgeFit?.coef[`${dim}:${b.key}`];
      const evidence = withTag.filter((v) => tagKeys(v.tags, dim).includes(b.key)).sort((x, y) => ratioOf.get(y.postId)! - ratioOf.get(x.postId)!)
        .slice(0, MAX_EVIDENCE).map((v) => v.postId);
      return {
        key: b.key, label: labelOf(dim, b.key), n: b.n, lift: b.lift, se: b.se, ciLow: b.ciLow, ciHigh: b.ciHigh, medianRatio: b.medianRatio,
        partial: c === undefined || isKhac(b.key) ? null : Math.exp(c), verdict: b.verdict, evidence,
      };
    });
  }

  const recipe = buildRecipe(buckets, ridgeFit, { locks: {} });
  const src = prev ?? { buckets, to: null };
  const prevBuckets: PrevBucket[] = AUDIT_DIMENSIONS.flatMap((d) => src.buckets[d].map((b) => ({ dimension: d, key: b.key, verdict: b.verdict })));
  const posts: ExecPost[] = videos.map((v) => ({ postId: v.postId, publishedAt: v.publishedAt, ratio: v.ratio, tags: v.tags }));
  const drafts = executionDrafts({ prevBuckets, prevTo: src.to, posts });
  return { scope, basis, buckets, videos, recipe, ridge: ridgeFit, drafts };
}

/** Công thức thắng. Mặc định: lift cao nhất (đúng số đang hiện trên màn), hoà thì partial; có seed: Thompson cho phần chưa khoá. locks là mã nhóm. */
export function buildRecipe(buckets: AuditBuckets, fit: RidgeFit | null, opts: { seed?: number; locks: Partial<Record<RecipeDimension, string>> }): AuditRecipe | null {
  // Chỉ nhóm đủ mẫu và không thua: công thức thắng không được ghép từ nhóm đang kéo view xuống.
  const cands = (d: RecipeDimension) => buckets[d].filter((b) => (b.verdict === 'win' || b.verdict === 'ok') && !isKhac(b.key));
  const rand = opts.seed === undefined ? null : rng(opts.seed);
  const parts: AuditRecipe['parts'] = [];
  const picked: Array<[RecipeDimension, AuditBucket]> = [];
  for (const d of RECIPE_DIMENSIONS) {
    const lock = opts.locks[d];
    let b: AuditBucket | undefined;
    if (lock) {
      b = buckets[d].find((x) => x.key === lock);
      if (!b) throw new AuditError(`Nhóm "${lock}" không có trong audit này (${d}).`, 400);
    } else {
      const c = cands(d);
      if (!c.length) return null;
      if (rand) {
        const key = thompsonPick(c.map((x) => ({ key: x.key, logLift: Math.log(x.lift), se: x.se })), rand);
        b = c.find((x) => x.key === key) ?? c[0]!;
      } else {
        // Chọn theo lift (số hiển thị) để "vì sao" luôn khớp lựa chọn; partial (ridge) chỉ để phân xử khi gần bằng nhau.
        b = [...c].sort((x, y) => (Math.abs(y.lift - x.lift) > 0.02 ? y.lift - x.lift : (y.partial ?? y.lift) - (x.partial ?? x.lift)))[0]!;
      }
    }
    picked.push([d, b]);
    parts.push({ dimension: d, key: b.key, label: b.label, lift: b.lift, upliftPct: (b.lift - 1) * 100 });
  }
  const predicted = fit ? Math.exp(fit.intercept + picked.reduce((a, [d, b]) => a + (fit.coef[`${d}:${b.key}`] ?? 0), 0)) : null;
  const options = { topic: [] as string[], storyFormat: [] as string[], hook: [] as string[] };
  for (const d of RECIPE_DIMENSIONS) options[d] = cands(d).sort((a, b) => b.lift - a.lift).map((b) => b.key);
  return { parts, predicted, options, seed: opts.seed ?? 0 };
}
