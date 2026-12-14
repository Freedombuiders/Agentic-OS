import { describe, expect, it } from 'vitest';
import type { PostFact } from '../marketing/channel/data.js';
import { buildKolGrowth, type ChannelInput } from './growth.js';

const now = new Date('2026-12-14T05:00:00Z'); // 12:00 giờ Việt Nam
const fact = (id: string, publishedAt: string, snap: Partial<PostFact['snaps'][number]>, postType = 'video'): PostFact => ({
  id, title: `Bài ${id}`, postType, permalink: `https://fb.com/${id}`, thumb: null, publishedAt,
  vertical: null, lengthS: null, mediaCount: null, extra: null, pillar: null, hookType: null, formula: null,
  snaps: [{ capturedAt: '2026-12-14T04:00:00Z', ageHours: 1, milestone: null, views: null, reach: null, reactions: null, comments: null, shares: null, ...snap }],
});
const base = { kol: { id: 'ch_1', name: 'Vân Anh', role: '', hasImage: false }, brands: [{ id: 'b1', name: 'Dr.Maya', main: true }], days: 7, now };

describe('buildKolGrowth', () => {
  const fb: ChannelInput = {
    id: 'facebook:1', platform: 'facebook', name: 'Trang A', brandName: 'Dr.Maya', followers: 1200,
    daily: [
      { day: '2026-12-08', followers: 1000, follows_gained: 5, views: 100, reach: 80, engagements: 10 },
      { day: '2026-12-14', followers: 1200, follows_gained: 7, views: 300, reach: 200, engagements: 30 },
      { day: '2026-12-01', followers: 900, follows_gained: 1, views: 1, reach: 1, engagements: 1 }, // kỳ trước, không vào series
    ],
    facts: [
      fact('p1', '2026-12-10T02:00:00Z', { views: 1000, reach: 500, reactions: 40, comments: 5, shares: 5 }),
      fact('p2', '2026-12-13T13:00:00Z', { views: 200, reach: 100, reactions: 8, comments: 1, shares: 1 }, 'photo'),
      fact('old', '2026-12-03T02:00:00Z', { views: 50, reach: 50, reactions: 4, comments: 0, shares: 1 }),
    ],
  };
  const yt: ChannelInput = {
    id: 'youtube:1', platform: 'youtube', name: 'Kênh YT', brandName: 'Dr.Maya', followers: 500, daily: [],
    facts: [fact('y1', '2026-12-12T02:00:00Z', { views: 400, reactions: 20, comments: 0, shares: 0 })],
  };
  const g = buildKolGrowth({ ...base, channels: [fb, yt] });

  it('kỳ 7 ngày theo giờ Việt Nam, bài kỳ trước tách riêng', () => {
    expect([g.start, g.end]).toEqual(['2026-12-08', '2026-12-14']);
    expect(g.totals.posts).toBe(3);
    expect(g.previous.posts).toBe(1);
    expect(g.totals.videos).toBe(2);
  });

  it('cộng số đo bài; tỉ lệ tương tác chia tiếp cận, YouTube chia lượt xem', () => {
    expect(g.totals.views).toBe(1600);
    expect(g.totals.interactions).toBe(50 + 10 + 20);
    expect(g.totals.engagementRate).toBeCloseTo(80 / (500 + 100 + 400));
  });

  it('số theo ngày lấy từ mkt_channel_daily, người theo dõi chỉ trong kỳ', () => {
    expect(g.daily).toHaveLength(7);
    expect(g.daily.at(-1)).toMatchObject({ day: '2026-12-14', views: 300, followsGained: 7, posts: 0 });
    expect(g.daily.find((d) => d.day === '2026-12-10')?.posts).toBe(1);
    expect(g.channels[0]!.series.map((s) => s.day)).toEqual(['2026-12-08', '2026-12-14']);
  });

  it('bài nổi bật xếp theo lượt xem, giờ đăng theo giờ Việt Nam', () => {
    expect(g.topPosts.map((p) => p.id)).toEqual(['p1', 'y1', 'p2']);
    expect(g.hours[9]!.posts).toBe(2); // 02:00Z = 09:00 VN (p1, y1)
    expect(g.hours[20]!.posts).toBe(1);
    expect(g.platforms[0]!.key).toBe('facebook');
  });

  it('KOL chưa có kênh: số 0, không lỗi', () => {
    const e = buildKolGrowth({ ...base, channels: [] });
    expect(e.totals.posts).toBe(0);
    expect(e.totals.engagementRate).toBeNull();
    expect(e.topPosts).toEqual([]);
  });
});
