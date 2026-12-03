import { describe, expect, it } from 'vitest';
import type { AuditTags } from '@aios/shared';
import type { PostFact, Snap } from '../channel/data.js';
import { executionDrafts, tagKeys } from './execution.js';
import { GROWTH_PRIOR, MATURE_AGE_H, growthAt, growthFactor, mediaClassOf, metricOf, scorePosts, valueAt, matureValue } from './score.js';
import { bucketStats, normal, ridge, rng, thompsonPick } from './stats.js';

const snap = (ageHours: number | null, views: number | null, reach: number | null = null): Snap => ({
  capturedAt: '2026-01-01T00:00:00Z', ageHours, milestone: null, views, reach, reactions: null, comments: null, shares: null,
});
const fact = (id: string, publishedAt: string, snaps: Snap[], over: Partial<PostFact> = {}): PostFact => ({
  id, title: id, postType: 'reel', permalink: null, thumb: null, publishedAt, vertical: true, lengthS: 30, mediaCount: 1,
  snaps, extra: null, pillar: null, hookType: null, formula: null, ...over,
});
const tags = (o: Partial<AuditTags> = {}): AuditTags => ({ storyFormat: null, topic: null, hook: null, tactics: [], pillar: null, ...o });

describe('valueAt', () => {
  it('nội suy theo log thời gian', () => {
    const v = valueAt([snap(24, 100), snap(288, 1000)], 72, 'views')!;
    const t = (Math.log(72) - Math.log(24)) / (Math.log(288) - Math.log(24));
    expect(v).toBeCloseTo(100 + 900 * t, 6);
  });
  it('chọn ảnh gần nhất trong cửa sổ [0,8T; 1,5T]', () => {
    expect(valueAt([snap(60, 5), snap(80, 7), snap(300, 99)], 72, 'views')).toBe(7);
    expect(valueAt([snap(50, 5), snap(200, 9)], 72, 'views')).not.toBe(5); // 50 < 57,6: ngoài cửa sổ
  });
  it('null khi không kẹp được hoặc thiếu số đo', () => {
    expect(valueAt([snap(10, 1)], 72, 'views')).toBeNull();
    expect(valueAt([snap(null, 1), snap(72, null)], 72, 'views')).toBeNull();
  });
  it('matureValue lấy ảnh mới nhất ≥ 28 ngày', () => {
    expect(matureValue([snap(MATURE_AGE_H, 10), snap(MATURE_AGE_H + 100, 20), snap(100, 3)], 'views')).toBe(20);
  });
});

describe('growthFactor', () => {
  const mk = (n: number) => Array.from({ length: n }, (_, i) => fact(`p${i}`, '2026-01-01T00:00:00Z', [snap(72, 100), snap(MATURE_AGE_H, 300)]));
  it('cần ≥ 5 bài', () => {
    expect(growthFactor(mk(4))).toBeNull();
    expect(growthFactor(mk(5))).toBeCloseTo(3);
  });
});

describe('scorePosts', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString();
  const posts = Array.from({ length: 8 }, (_, i) => fact(`p${i}`, day(i), [snap(MATURE_AGE_H, i === 7 ? 1000 : 100)]));
  it('baseline loại chính nó và tương lai', () => {
    const r = scorePosts(new Map([['c', posts]]), { now });
    expect(r[7]!.baseline).toBe(100);
    expect(r[7]!.ratio).toBe(10);
    expect(r[7]!.s).toBeCloseTo(Math.log(10));
    // bài đầu: không có bài trước, dùng mọi bài khác (có 1000 nhưng trung vị vẫn 100)
    expect(r[0]!.baseline).toBe(100);
    // bài 5 có 5 bài trước: baseline không bị bài 7 (tương lai) ảnh hưởng
    const alt = posts.map((p, i) => (i === 7 ? fact('p7', day(7), [snap(MATURE_AGE_H, 1e9)]) : p));
    expect(scorePosts(new Map([['c', alt]]), { now })[5]!.baseline).toBe(100);
  });
  it('bài chưa đủ tuổi: không đủ cặp để học thì dùng hệ số mặc định; dưới 72h thì null', () => {
    const young = fact('y', new Date(now.getTime() - 5 * 86400000).toISOString(), [snap(72, 50)]);
    const baby = fact('b', new Date(now.getTime() - 30 * 3600000).toISOString(), [snap(24, 50)]);
    const r = scorePosts(new Map([['c', [...posts, young, baby]]]), { now });
    const y = r.find((x) => x.id === 'y')!;
    expect(y.estimated).toBe(true);
    expect(y.value).toBeCloseTo(50 * GROWTH_PRIOR[72]!);
    expect(r.find((x) => x.id === 'b')!.value).toBeNull();
  });
  it('đường tăng trưởng: nội suy log giữa 72h và 7 ngày, ≥ 28 ngày là 1', () => {
    const c = [{ a: 72, g: 1.4 }, { a: 168, g: 1.1 }, { a: 672, g: 1 }];
    expect(growthAt(c, 72)).toBe(1.4);
    expect(growthAt(c, 120)!).toBeGreaterThan(1.1);
    expect(growthAt(c, 120)!).toBeLessThan(1.4);
    expect(growthAt(c, 400)!).toBeLessThan(1.1);
    expect(growthAt(c, 700)).toBe(1);
    expect(growthAt(c, 30)).toBeNull();
  });
  it('bài đã quá 28 ngày nhưng chỉ có ảnh chụp lúc 9 ngày tuổi: vẫn chấm, ước lượng', () => {
    const old = fact('o', new Date(now.getTime() - 40 * 86400000).toISOString(), [snap(216, 80)]);
    const o = scorePosts(new Map([['c', [...posts, old]]]), { now }).find((x) => x.id === 'o')!;
    expect(o.value).not.toBeNull();
    expect(o.estimated).toBe(true);
  });
  it('YouTube coi là video', () => {
    const yt = fact('yt', day(0), [snap(72, 10, null)], { postType: null, lengthS: null, vertical: null, mediaCount: null, erBase: 'views' });
    expect(mediaClassOf(yt)).toBe('video');
    expect(metricOf(yt)).toBe('views');
    const photo = fact('ph', day(0), [snap(72, null, 5)], { postType: 'photo' });
    expect(mediaClassOf(photo)).toBe('static');
    expect(metricOf(photo)).toBe('reach');
  });
});

describe('bucketStats', () => {
  const rep = (key: string, s: number, n: number, d = 0.3) => Array.from({ length: n }, (_, i) => ({ keys: [key], s: s + (i % 2 ? d : -d) }));
  // Nhiều nhóm nhiễu quanh 0 làm τ² nhỏ, k lớn: nhóm 2 bài bị co mạnh.
  const fill = ['f1', 'f2', 'f3', 'f4'].flatMap((k, i) => rep(k, (i - 1.5) * 0.1, 8));
  const base = [...rep('lucky', Math.log(4), 2), ...rep('steady', Math.log(3), 12, 0.1), ...rep('low', Math.log(0.3), 10, 0.1), ...fill];
  it('co Bayes: 2 bài 4× xếp dưới 12 bài 3×', () => {
    const r = bucketStats(base);
    const idx = (k: string) => r.findIndex((b) => b.key === k);
    expect(idx('steady')).toBeLessThan(idx('lucky'));
    expect(r.find((b) => b.key === 'lucky')!.verdict).toBe('thin');
    expect(r.find((b) => b.key === 'steady')!.verdict).toBe('win');
    expect(r.find((b) => b.key === 'low')!.verdict).toBe('lose');
  });
  it('CI lặp lại với cùng seed', () => {
    expect(bucketStats(base, { seed: 7 })).toEqual(bucketStats(base, { seed: 7 }));
  });
  it('không NaN với một nhóm hoặc giá trị giống hệt', () => {
    const r = bucketStats([{ keys: ['a'], s: 0.3 }, { keys: ['a'], s: 0.3 }, { keys: ['a'], s: 0.3 }]);
    for (const v of Object.values(r[0]!)) if (typeof v === 'number') expect(Number.isNaN(v)).toBe(false);
  });
  it('nhiều nhãn: bài góp vào mọi nhãn', () => {
    const r = bucketStats([{ keys: ['a', 'b'], s: 0 }, { keys: ['a'], s: 0 }]);
    expect(r.find((b) => b.key === 'a')!.n).toBe(2);
    expect(r.find((b) => b.key === 'b')!.n).toBe(1);
  });
});

describe('ridge', () => {
  it('khôi phục hệ số đã biết', () => {
    const rand = rng(3);
    const rows = Array.from({ length: 200 }, () => {
      const a = rand() < 0.5, b = rand() < 0.5;
      return { features: [...(a ? ['a'] : []), ...(b ? ['b'] : [])], y: 0.5 * Number(a) - 0.3 * Number(b) };
    });
    const m = ridge(rows, { lambda: 0.01 })!;
    expect(m.coef.get('a')!).toBeCloseTo(0.5, 1);
    expect(m.coef.get('b')!).toBeCloseTo(-0.3, 1);
    expect(Math.abs(m.intercept)).toBeLessThan(0.1);
  });
  it('null khi quá ít dòng hoặc không đặc trưng', () => {
    expect(ridge([{ features: ['a'], y: 1 }])).toBeNull();
    expect(ridge(Array.from({ length: 6 }, () => ({ features: [], y: 1 })))).toBeNull();
  });
});

describe('thompsonPick', () => {
  it('chọn ứng viên rõ ràng tốt nhất ≥ 90%', () => {
    const rand = rng(11);
    const cands = [{ key: 'good', logLift: 1.5, se: 0.1 }, { key: 'meh', logLift: 0.2, se: 0.2 }, { key: 'bad', logLift: -0.5, se: 0.2 }];
    let hit = 0;
    for (let i = 0; i < 200; i++) if (thompsonPick(cands, rand) === 'good') hit++;
    expect(hit).toBeGreaterThanOrEqual(180);
    expect(thompsonPick([], rand)).toBeNull();
  });
  it('rng và normal xác định', () => {
    expect(rng(5)()).toBe(rng(5)());
    expect(Number.isFinite(normal(rng(5)))).toBe(true);
  });
});

describe('executionDrafts', () => {
  const post = (postId: string, ratio: number | null, topic: string | null, date = '2026-06-10T00:00:00Z'): { postId: string; publishedAt: string; ratio: number | null; tags: AuditTags } =>
    ({ postId, publishedAt: date, ratio, tags: tags({ topic }) });
  const win = [{ dimension: 'topic' as const, key: 'hook-writing', verdict: 'win' as const }];
  const lose = [{ dimension: 'topic' as const, key: 'misc', verdict: 'lose' as const }];
  it('keep', () => {
    const d = executionDrafts({ prevBuckets: win, prevTo: '2026-06-01T00:00:00Z', posts: [post('a', 2, 'hook-writing'), post('b', 3, 'hook-writing'), post('old', 9, 'hook-writing', '2026-05-01T00:00:00Z')] });
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ kind: 'keep', dimension: 'topic', key: 'hook-writing', postIds: ['b', 'a'] });
    expect(d[0]!.facts).toContain('2 bài mới');
  });
  it('drop cần ≥ 2 bài mới và trung vị < 1', () => {
    const p = [post('a', 0.5, 'misc'), post('b', 0.8, 'misc')];
    expect(executionDrafts({ prevBuckets: lose, prevTo: '2026-06-01T00:00:00Z', posts: p })[0]!.kind).toBe('drop');
    expect(executionDrafts({ prevBuckets: lose, prevTo: '2026-06-01T00:00:00Z', posts: [p[0]!] })).toHaveLength(0);
  });
  it('investigate: bài hụt ở nhóm thắng, bài nổi ở nhóm thua; bỏ ratio null', () => {
    const d = executionDrafts({ prevBuckets: [...win, ...lose], prevTo: null, posts: [post('a', 0.4, 'hook-writing'), post('b', 2.5, 'misc'), post('c', null, 'misc')] });
    expect(d.map((x) => [x.kind, x.postIds[0]])).toEqual([['investigate', 'a'], ['investigate', 'b']]);
  });
  it('prevTo null: lấy 10 bài mới nhất; tối đa 6 mục', () => {
    const many = Array.from({ length: 12 }, (_, i) => post(`p${i}`, 0.3, 'hook-writing', `2026-06-${String(10 + i).padStart(2, '0')}T00:00:00Z`));
    expect(executionDrafts({ prevBuckets: win, prevTo: null, posts: many })).toHaveLength(6);
    const d = executionDrafts({ prevBuckets: win, prevTo: null, posts: many });
    expect(d.every((x) => x.kind === 'investigate')).toBe(true);
    expect(d.some((x) => x.postIds[0] === 'p0')).toBe(false);
  });
  it('tagKeys', () => {
    expect(tagKeys(tags({ tactics: ['x', 'y'] }), 'tactic')).toEqual(['x', 'y']);
    expect(tagKeys(tags({ hook: 'h' }), 'hook')).toEqual(['h']);
    expect(tagKeys(tags(), 'topic')).toEqual([]);
  });
});
