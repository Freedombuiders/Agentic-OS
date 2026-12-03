import { describe, expect, it } from 'vitest';
import { checkFacebookUrl, facebookStatus, normaliseFbItems } from './facebook.js';

describe('normaliseFbItems', () => {
  it('ép kiểu số/chuỗi và bỏ dòng hỏng', () => {
    const rows = normaliseFbItems(
      [
        { postId: 123, url: 'https://www.facebook.com/123', timestamp: '1796238111000', likes: '42', comments: null, shares: 'x', viewsCount: 3300.4, reactions: { like: 5, love: 'a' }, isVideo: true, media: [{ type: 'video', url: 'u', thumbnail: null }, null] },
        { postId: '', url: 'x' },
        { postId: 'None', url: 'x' },
        { postId: '9' },
        'rác',
      ],
      'https://facebook.com/p',
      'in',
    );
    expect(rows).toHaveLength(1);
    const r = rows[0]!;
    expect(r.postId).toBe('123');
    expect(r.likes).toBe(42);
    expect(r.shares).toBeNull();
    expect(r.viewsCount).toBe(3300);
    expect(r.time).toBe(new Date(1796238111000).toISOString());
    expect(r.reactions).toEqual({ like: 5 });
    expect(r.media).toHaveLength(1);
    expect(r.pageUrl).toBe('https://facebook.com/p');
    expect(r.platform).toBe('facebook');
  });
  it('đầu vào không phải mảng trả rỗng', () => {
    expect(normaliseFbItems(null, 'a', 'b')).toEqual([]);
  });
});

describe('checkFacebookUrl', () => {
  it('nhận các dạng link trang', () => {
    for (const u of ['https://www.facebook.com/GaryVee/', 'm.facebook.com/x', 'https://web.facebook.com/profile.php?id=1'])
      expect(() => checkFacebookUrl(u)).not.toThrow();
  });
  it('từ chối link sai', () => {
    expect(() => checkFacebookUrl('https://example.com/a')).toThrow(/facebook/);
    expect(() => checkFacebookUrl('https://facebook.com/')).toThrow(/tên trang/);
  });
});

describe('facebookStatus', () => {
  it('có platform và trạng thái', () => {
    const s = facebookStatus();
    expect(s.platform).toBe('facebook');
    expect(typeof s.ready).toBe('boolean');
  });
});
