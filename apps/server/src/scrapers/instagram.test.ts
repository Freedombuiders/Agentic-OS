import { describe, expect, it } from 'vitest';
import { checkInstagramUrl, instagramStatus, normaliseIgItems } from './instagram.js';

describe('normaliseIgItems', () => {
  it('ép kiểu và bỏ dòng hỏng', () => {
    const rows = normaliseIgItems(
      [
        { postId: 'AbC', url: 'https://www.instagram.com/reel/AbC/', timestamp: '1796238111000', likes: '7', comments: 2, isVideo: true, durationS: 12.4, viewsCount: null, media: [{ type: 'video', url: 'v', thumbnail: 't' }, 5], pageFollowers: 100 },
        { postId: 'x' },
        { url: 'u' },
        null,
      ],
      'https://www.instagram.com/u/',
    );
    expect(rows).toHaveLength(1);
    const r = rows[0]!;
    expect(r.platform).toBe('instagram');
    expect(r.likes).toBe(7);
    expect(r.durationS).toBe(12);
    expect(r.viewsCount).toBeNull();
    expect(r.time).toBe(new Date(1796238111000).toISOString());
    expect(r.media).toHaveLength(1);
    expect(r.pageUrl).toBe('https://www.instagram.com/u/');
  });
  it('không phải mảng thì rỗng', () => expect(normaliseIgItems({}, 'a')).toEqual([]));
});

describe('checkInstagramUrl', () => {
  it('nhận link trang và @tên', () => {
    for (const u of ['https://www.instagram.com/garyvee/', 'instagram.com/garyvee/reels/', '@gary.vee']) expect(() => checkInstagramUrl(u)).not.toThrow();
  });
  it('từ chối link sai', () => {
    expect(() => checkInstagramUrl('https://facebook.com/a')).toThrow(/instagram/);
    expect(() => checkInstagramUrl('https://www.instagram.com/p/ABC/')).toThrow(/trang cá nhân/);
  });
});

describe('instagramStatus', () => {
  it('có platform', () => expect(instagramStatus().platform).toBe('instagram'));
});
