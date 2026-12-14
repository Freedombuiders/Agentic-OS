import { describe, expect, it } from 'vitest';
import { matchesThreadFilter, parseThreadFilter } from './thread-filters.js';
import type { ThreadExtras } from './tags.js';

const ex = (o: { tags?: number[]; assignees?: string[]; ad?: boolean; post?: boolean; hasPhone?: boolean } = {}): ThreadExtras => ({
  tags: (o.tags ?? []).map((id) => ({ id, name: `t${id}`, color: null })),
  pancake: { conversationId: 'c', assignees: (o.assignees ?? []).map((id) => ({ id, name: id })), unreadOnPancake: 0, lastSentBy: null, hasPhone: !!o.hasPhone, postId: o.post ? 'p1' : null, adIds: o.ad ? ['a1'] : [] },
});
const row = (o: Partial<{ last_message_at: string; last_sender: string; phone: string | null }> = {}) => ({ last_message_at: '2026-12-10T05:00:00.000Z', last_sender: 'customer', phone: null, ...o });
const q = (m: Record<string, string>) => parseThreadFilter((k) => m[k]);

describe('bộ lọc hội thoại', () => {
  it('kênh: Zalo gộp nick Zalo + Zalo OA qua Pancake; Facebook riêng', () => {
    expect(matchesThreadFilter(row(), ex(), q({ channel: 'zalo' }))).toBe(true);
    expect(matchesThreadFilter({ ...row(), pk_platform: 'zalo_oa' }, ex(), q({ channel: 'zalo' }))).toBe(true);
    expect(matchesThreadFilter({ ...row(), pk_platform: 'facebook' }, ex(), q({ channel: 'zalo' }))).toBe(false);
    expect(matchesThreadFilter({ ...row(), pk_platform: 'facebook' }, ex(), q({ channel: 'facebook,instagram' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex(), q({ channel: 'facebook' }))).toBe(false);
  });
  it('chưa trả lời = khách nhắn cuối', () => {
    expect(matchesThreadFilter(row(), ex(), q({ unreplied: '1' }))).toBe(true);
    expect(matchesThreadFilter(row({ last_sender: 'operator' }), ex(), q({ unreplied: '1' }))).toBe(false);
  });
  it('SĐT: số ở hội thoại hoặc Pancake báo có', () => {
    expect(matchesThreadFilter(row({ phone: '0912345678' }), ex(), q({ phone: 'yes' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex({ hasPhone: true }), q({ phone: 'yes' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex(), q({ phone: 'yes' }))).toBe(false);
    expect(matchesThreadFilter(row(), ex(), q({ phone: 'no' }))).toBe(true);
  });
  it('thẻ: có một / có đủ / chưa gắn thẻ; ?tag= cũ vẫn chạy', () => {
    const e = ex({ tags: [1, 2] });
    expect(matchesThreadFilter(row(), e, q({ tags: '2,9' }))).toBe(true);
    expect(matchesThreadFilter(row(), e, q({ tags: '2,9', tagMode: 'all' }))).toBe(false);
    expect(matchesThreadFilter(row(), e, q({ tags: '1,2', tagMode: 'all' }))).toBe(true);
    expect(matchesThreadFilter(row(), e, q({ notag: '1' }))).toBe(false);
    expect(matchesThreadFilter(row(), ex(), q({ notag: '1' }))).toBe(true);
    expect(matchesThreadFilter(row(), e, q({ tag: '1' }))).toBe(true);
  });
  it('nhân viên phụ trách và chưa phân công', () => {
    expect(matchesThreadFilter(row(), ex({ assignees: ['u1'] }), q({ assignee: 'u1' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex({ assignees: ['u1'] }), q({ assignee: 'u2' }))).toBe(false);
    expect(matchesThreadFilter(row(), ex(), q({ assignee: 'none' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex({ assignees: ['u1'] }), q({ assignee: 'none' }))).toBe(false);
  });
  it('nguồn quảng cáo / bài viết, khoảng thời gian', () => {
    expect(matchesThreadFilter(row(), ex({ ad: true }), q({ source: 'ad' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex(), q({ source: 'ad' }))).toBe(false);
    expect(matchesThreadFilter(row(), ex({ post: true }), q({ source: 'post' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex(), q({ from: '2026-12-11T00:00:00Z' }))).toBe(false);
    expect(matchesThreadFilter(row(), ex(), q({ from: '2026-12-09T00:00:00Z', to: '2026-12-10T23:59:59Z' }))).toBe(true);
    expect(matchesThreadFilter(row(), ex(), q({ from: 'rác' }))).toBe(true);
  });
});
