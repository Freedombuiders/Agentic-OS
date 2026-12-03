import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { linkedinTarget, linkedinIdTime, parseLinkedinCompanyHtml, parseLinkedinProfileHtml } from './linkedin.js';
import { bestLinkedinVideoUrl, scrapeLinkedin } from './linkedin.js';
import { parseDateInput } from './dates.js';
import { ScraperError } from './types.js';

const html = fs.readFileSync(new URL('./fixtures/linkedin-company.html', import.meta.url), 'utf8');
const profile = fs.readFileSync(new URL('./fixtures/linkedin-profile.html', import.meta.url), 'utf8');

describe('linkedin', () => {
  it('đọc bài từ HTML trang công ty', () => {
    const posts = parseLinkedinCompanyHtml(html, 'https://www.linkedin.com/company/hubspot/');
    expect(posts.length).toBe(4);
    const v = posts.find((p) => p.isVideo)!;
    expect(v.platform).toBe('linkedin');
    expect(v.url).toBe(`https://www.linkedin.com/feed/update/urn:li:activity:${v.postId}/`);
    expect(v.pageName).toBe('HubSpot');
    expect(v.pageFollowers).toBeGreaterThan(1_000_000);
    expect(v.likes).toBeGreaterThan(0);
    expect(v.comments).not.toBeNull();
    expect(v.viewsCount).toBeNull();
    expect(v.timestamp).toBe(linkedinIdTime(v.postId));
    expect(v.media[0]?.type).toBe('video');
    expect(v.media[0]?.thumbnail).toMatch(/^https:\/\//);
    expect(v.media[0]?.url).toMatch(/^https:\/\//);
    expect(v.text).toBeTruthy();
    expect(posts.some((p) => !p.isVideo)).toBe(true);
  });
  it('mã bài → giờ', () => {
    expect(linkedinIdTime('7533919112016797697')).toBe(Number(7533919112016797697n >> 22n));
    expect(linkedinIdTime('12')).toBeNull();
  });
  it('nhận diện company / profile', () => {
    expect(linkedinTarget('linkedin.com/company/hubspot/posts/?x=1')).toEqual({ kind: 'company', slug: 'hubspot', url: 'https://www.linkedin.com/company/hubspot/' });
    expect(linkedinTarget('https://in.linkedin.com/in/vijeth-reddy-933503b2')).toEqual({ kind: 'profile', slug: 'vijeth-reddy-933503b2', url: 'https://www.linkedin.com/in/vijeth-reddy-933503b2/' });
    expect(() => linkedinTarget('https://example.com/company/x')).toThrow(ScraperError);
    expect(() => linkedinTarget('https://www.linkedin.com/feed/')).toThrowError(/không hợp lệ/);
  });
  it('profile: chỉ bài của chính người đó, gom bài lặp', () => {
    const slug = 'vijeth-reddy-933503b2';
    const posts = parseLinkedinProfileHtml(profile, `https://www.linkedin.com/in/${slug}/`, slug);
    expect(posts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(posts.map((p) => p.postId)).size).toBe(posts.length);
    expect(posts.some((p) => p.postId === '7532062615435628544')).toBe(false); // bài của người khác (kots)
    expect(posts.every((p) => p.pageName === 'Vijeth Reddy' && p.pageFollowers === 2000 && p.url.includes('urn:li:activity:'))).toBe(true);
    const top = posts[0]!;
    expect(top.postId).toBe('7533779076268982272');
    expect(top.text).toMatch(/^JP Morgan recently blocked AI agents/);
    expect(top.text).not.toMatch(/\.\.\.more/);
    expect(top.likes).toBe(6);
    expect(top.comments).toBe(1);
    expect(top.timestamp).toBe(linkedinIdTime(top.postId));
    expect(posts.find((p) => p.postId === '7528677314713370624')).toMatchObject({ likes: 31, comments: 6 });
    expect(parseLinkedinProfileHtml('<html></html>', 'x', slug)).toEqual([]);
  });
  it('link ngoài LinkedIn vẫn BAD_URL', async () => {
    await expect(scrapeLinkedin({ url: 'https://example.com/in/x/' })).rejects.toMatchObject({ code: 'BAD_URL' });
  });
  it('mốc ngày kiểu Apify', () => {
    const now = Date.parse('2026-12-03T00:00:00Z');
    expect(parseDateInput('7 days', now)).toBe(now - 7 * 86_400_000);
    expect(parseDateInput('2 months', now)).toBe(now - 60 * 86_400_000);
    expect(parseDateInput('2026-11-01', now)).toBe(Date.parse('2026-11-01'));
    expect(parseDateInput('2026-11-01T10:00:00Z', now)).toBe(Date.parse('2026-11-01T10:00:00Z'));
    expect(parseDateInput('hôm qua', now)).toBeNull();
  });
});

describe('bestLinkedinVideoUrl', () => {
  it('chọn mp4 cao nhất, bỏ định dạng không có link', () => {
    expect(bestLinkedinVideoUrl({ formats: [
      { url: 'https://v/360.mp4', ext: 'mp4', height: 360 },
      { url: 'https://v/720.mp4', ext: 'mp4', height: 720 },
      { ext: 'mp4', height: 1080 },
      { url: 'https://v/a.m3u8', ext: 'm3u8', height: 1080 },
    ] })).toBe('https://v/720.mp4');
  });
  it('không có height thì lấy cái cuối (yt-dlp xếp kém → tốt); rỗng thì null', () => {
    expect(bestLinkedinVideoUrl({ formats: [{ url: 'https://v/0.mp4', ext: 'mp4' }, { url: 'https://v/1.mp4', ext: 'mp4' }] })).toBe('https://v/1.mp4');
    expect(bestLinkedinVideoUrl({})).toBeNull();
    expect(bestLinkedinVideoUrl(null)).toBeNull();
  });
});
