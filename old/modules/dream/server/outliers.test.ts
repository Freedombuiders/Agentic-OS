// Outliers: medians per age group, the 48-hour rule, the 5-video minimum, the top 10, and the fix for old videos frozen
// at their early view counts.
import { describe, expect, it } from 'vitest';
import { ageBucket, channelMedians, engagementScore, headlineMedian, median, pickOutliers, scoreChannel, type AgeBucket, type TrackedVideo } from './outliers.js';

const DAY_H = 24;
let seq = 0;
function video(views: number, ageH: number, over: Partial<TrackedVideo> = {}, readings?: { bucket: AgeBucket; views: number }[]): TrackedVideo {
  const b = ageBucket(ageH);
  return {
    id: `v${++seq}`, channelId: 'c1', postedAt: 1_000_000_000_000 - ageH * 3_600_000, views, ageH,
    readings: readings ?? (b ? [{ bucket: b, views }] : []), picked: false, fresh: true, ...over,
  };
}

describe('age groups and medians', () => {
  it('no reading under 48 hours; groups at 2–4, 4–10, 10–30 and 30+ days', () => {
    expect(ageBucket(12)).toBeNull();
    expect(ageBucket(47.9)).toBeNull();
    expect(ageBucket(48)).toBe('2-4d');
    expect(ageBucket(5 * DAY_H)).toBe('4-10d');
    expect(ageBucket(20 * DAY_H)).toBe('10-30d');
    expect(ageBucket(60 * DAY_H)).toBe('30d+');
    expect(ageBucket(null)).toBeNull();
    expect(median([5, 1, 3, 9])).toBe(4);
  });

  it('a channel with 4 videos has no median; a 12-hour-old video is in no median', () => {
    const four = [1, 2, 3, 4].map((i) => video(1000 * i, 5 * DAY_H));
    expect(channelMedians(four)).toEqual({});
    const young = video(1_000_000, 12);
    const m = channelMedians([...four, young]);
    expect(m).toEqual({});
    // and it is not scored
    expect(scoreChannel([...four, video(5000, 5 * DAY_H), young], channelMedians([...four, video(5000, 5 * DAY_H)])).map((s) => s.videoId)).not.toContain(young.id);
  });

  it('uses at most the 30 most recent videos of the age group', () => {
    const recent = Array.from({ length: 30 }, (_, i) => video(100, 31 * DAY_H + i));
    const old = Array.from({ length: 20 }, (_, i) => video(1_000_000, 200 * DAY_H + i));
    expect(channelMedians([...recent, ...old])['30d+']).toEqual({ median: 100, n: 30 });
  });
});

describe('same-age comparison', () => {
  it('old videos frozen at their 2-day numbers do not fake a low median for a 7-day-old video', () => {
    // 12 older videos last read when they were 2–3 days old (low numbers), 6 videos read at 4–10 days (~10,000)
    const frozen = Array.from({ length: 12 }, () => video(1500, 40 * DAY_H, {}, [{ bucket: '2-4d', views: 1500 }]));
    const grown = Array.from({ length: 6 }, (_, i) => video(9000 + i * 400, 7 * DAY_H));
    const candidate = video(12000, 7 * DAY_H);
    const all = [...frozen, ...grown, candidate];
    const medians = channelMedians(all);
    const score = scoreChannel(all, medians).find((s) => s.videoId === candidate.id)!;
    expect(score.bucket).toBe('4-10d');
    expect(score.ratio).toBeLessThan(3); // a normal video for its age
    // what a median over the latest numbers of mixed ages would have said
    const naive = median(all.map((v) => v.views!))!;
    expect(12000 / naive).toBeGreaterThan(3);
  });
});

describe('picking', () => {
  it('takes exactly the top 10 by ratio, only videos read in this scan and never picked before', () => {
    // 25 ordinary recent videos keep the median at 1,000
    const base = Array.from({ length: 25 }, () => video(1000, 5 * DAY_H));
    const hot = Array.from({ length: 13 }, (_, i) => video(4000 + i * 1000, 6 * DAY_H));
    const stale = video(90_000, 6 * DAY_H, { fresh: false });
    const done = video(80_000, 6 * DAY_H, { picked: true });
    const all = [...base, ...hot, stale, done];
    const scores = scoreChannel(all, channelMedians(all));
    const flags = new Map(all.map((v) => [v.id, v]));
    const picked = pickOutliers(scores, flags, 3, 10);
    expect(picked).toHaveLength(10);
    expect(picked.map((p) => p.ratio)).toEqual([...picked.map((p) => p.ratio)].sort((a, b) => b - a));
    expect(picked.map((p) => p.videoId)).not.toContain(stale.id);
    expect(picked.map((p) => p.videoId)).not.toContain(done.id);
    expect(picked.every((p) => p.ratio >= 3)).toBe(true);
    // the three lowest of the hot ones did not make it
    expect(picked.map((p) => p.videoId)).not.toContain(hot[0].id);
    expect(pickOutliers(scores, flags, 3, 0)).toEqual([]);
  });
});

describe('thin channels, Douyin and small numbers', () => {
  const vid = (id: string, bucket: '2-4d' | '4-10d' | '10-30d' | '30d+', views: number, ageH: number) =>
    ({ id, channelId: 'c', postedAt: 1, views, ageH, readings: [{ bucket, views }], picked: false, fresh: true });

  it('falls back to the merged age group when the video’s own group has fewer than 5 videos', () => {
    const videos = [
      vid('a', '2-4d', 1000, 60), vid('b', '2-4d', 1000, 70), vid('c', '2-4d', 1000, 80),
      vid('d', '4-10d', 1000, 120), vid('e', '4-10d', 1000, 150), vid('hit', '4-10d', 9000, 200),
    ];
    const m = channelMedians(videos);
    expect(m['2-4d']).toBeUndefined();
    expect(m['4-10d']).toBeUndefined();
    expect(m.young).toEqual({ median: 1000, n: 6 });
    const s = scoreChannel(videos, m).find((x) => x.videoId === 'hit')!;
    expect(s).toMatchObject({ bucket: '4-10d', median: 1000, ratio: 9 });
    expect(headlineMedian(m)).toMatchObject({ median: 1000 });
  });

  it('never picks a video under 1,000 views, however high its ratio', () => {
    const scores = [{ videoId: 'small', channelId: 'c', bucket: '4-10d' as const, views: 400, median: 50, ratio: 8 }];
    expect(pickOutliers(scores, new Map([['small', { picked: false, fresh: true }]]))).toEqual([]);
  });

  it('weights comments, shares and saves above likes (Douyin has no views)', () => {
    expect(engagementScore({ likes: 100, comments: 10, shares: 5, saves: 20 })).toBe(100 + 30 + 20 + 40);
    expect(engagementScore({})).toBeNull();
  });
});

describe('the owner’s pick rules', () => {
  const sc = (id: string, ratio: number, views: number, engagementRate: number | null) => ({ videoId: id, channelId: 'c', bucket: '4-10d' as const, views, median: 1000, ratio, engagementRate });
  const flags = (ids: string[]) => new Map(ids.map((id) => [id, { picked: false, fresh: true }]));

  it('ratio, minimum views, minimum engagement and a daily cap, all relative to the channel', () => {
    const scores = [sc('a', 9, 9000, 0.08), sc('b', 6, 6000, 0.01), sc('c', 4, 800, 0.2), sc('d', 3.5, 3500, null), sc('e', 2, 2000, 0.3)];
    const ids = (r: Parameters<typeof pickOutliers>[2]) => pickOutliers(scores, flags(['a', 'b', 'c', 'd', 'e']), r).map((s) => s.videoId);
    expect(ids({})).toEqual(['a', 'b', 'd']); // default: ×3, 1.000 views, no engagement rule
    expect(ids({ minEngagementPct: 3 })).toEqual(['a', 'd']); // b is 1 %; d has no views (Douyin) and is not held back
    expect(ids({ minViews: 0 })).toEqual(['a', 'b', 'c', 'd']);
    expect(ids({ threshold: 5, max: 1 })).toEqual(['a']);
    expect(ids(2)).toEqual(['a', 'b', 'd', 'e']); // a bare number is still the ratio threshold
  });
});
