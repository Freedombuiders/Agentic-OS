// Theo dõi thực thi giữa hai audit (docs/CONTENT-AUDIT.md §6): server chọn nhóm và bài, bot chỉ viết câu từ `facts`.
import { AUDIT_DIMENSIONS, type AuditDimension, type AuditExecutionItem, type AuditTags, type AuditVerdict } from '@aios/shared';
import { median } from '../channel/data.js';

export interface ExecPost { postId: string; publishedAt: string; ratio: number | null; tags: AuditTags }
export interface PrevBucket { dimension: AuditDimension; key: string; verdict: AuditVerdict }
export type ExecDraft = Omit<AuditExecutionItem, 'text'> & { facts: string };

const MAX_ITEMS = 6;

export function tagKeys(tags: AuditTags, dim: AuditDimension): string[] {
  if (dim === 'tactic') return tags.tactics;
  const v = tags[dim];
  return v ? [v] : [];
}

const fmt = (x: number) => x.toFixed(1).replace('.', ',') + '×';

export function executionDrafts(input: { prevBuckets: PrevBucket[]; prevTo: string | null; posts: ExecPost[] }): ExecDraft[] {
  const valid = input.posts.filter((p): p is ExecPost & { ratio: number } => p.ratio !== null);
  const byDate = (a: ExecPost, b: ExecPost) => b.publishedAt.localeCompare(a.publishedAt);
  const fresh = input.prevTo === null
    ? [...valid].sort(byDate).slice(0, 10)
    : valid.filter((p) => p.publishedAt > input.prevTo!);
  const dimOrder = (d: AuditDimension) => AUDIT_DIMENSIONS.indexOf(d);
  const buckets = input.prevBuckets
    .filter((b) => b.verdict === 'win' || b.verdict === 'lose')
    .sort((a, b) => dimOrder(a.dimension) - dimOrder(b.dimension));

  const keep: ExecDraft[] = [];
  const drop: ExecDraft[] = [];
  const invest = new Map<string, ExecDraft>();
  for (const b of buckets) {
    const inB = fresh.filter((p) => tagKeys(p.tags, b.dimension).includes(b.key)).sort((x, y) => y.ratio - x.ratio);
    if (!inB.length) continue;
    const med = median(inB.map((p) => p.ratio))!;
    const name = `${b.dimension}=${b.key}`;
    if (b.verdict === 'win' && med >= 1) {
      keep.push({ kind: 'keep', dimension: b.dimension, key: b.key, postIds: inB.map((p) => p.postId), facts: `Nhóm ${name} (thắng ở audit trước): ${inB.length} bài mới, trung vị ${fmt(med)}` });
    } else if (b.verdict === 'lose' && inB.length >= 2 && med < 1) {
      drop.push({ kind: 'drop', dimension: b.dimension, key: b.key, postIds: inB.map((p) => p.postId), facts: `Nhóm ${name} (thua ở audit trước): ${inB.length} bài mới, trung vị ${fmt(med)}` });
    }
    for (const p of inB) {
      if (invest.has(p.postId)) continue;
      if (b.verdict === 'win' && p.ratio < 0.7) {
        invest.set(p.postId, { kind: 'investigate', dimension: b.dimension, key: b.key, postIds: [p.postId], facts: `Bài ${p.postId} thuộc nhóm ${name} (thắng ở audit trước) nhưng chỉ đạt ${fmt(p.ratio)} so với mức nền` });
      } else if (b.verdict === 'lose' && p.ratio >= 2) {
        invest.set(p.postId, { kind: 'investigate', dimension: b.dimension, key: b.key, postIds: [p.postId], facts: `Bài ${p.postId} thuộc nhóm ${name} (thua ở audit trước) nhưng đạt ${fmt(p.ratio)} so với mức nền` });
      }
    }
  }
  return [...invest.values(), ...keep, ...drop].slice(0, MAX_ITEMS);
}
