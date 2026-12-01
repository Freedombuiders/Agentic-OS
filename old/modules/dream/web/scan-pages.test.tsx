// Dream 100 pages for the daily scan: the schedule and budget panel, the channel table with medians and errors, and
// the outliers the scan picked.
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
});
import { invalidateFetchCache } from '@/lib/useFetch';
import { ChannelsPage } from './ChannelsPage';
import type { Channel, FeedDto, FeedItem, ScanDto } from './lib';
import { VideosPage } from './VideosPage';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let calls: Array<{ url: string; method: string; body: unknown }> = [];

function serve(routes: Record<string, unknown>) {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const key = Object.keys(routes).sort((a, b) => b.length - a.length).find((k) => String(url).includes(k));
    return new Response(JSON.stringify(key ? routes[key] : {}), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
}

async function mount(node: preact.ComponentChildren) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  await act(() => render(node, el));
  for (let i = 0; i < 30 && /Đang tải/.test(el.textContent ?? ''); i++) await act(async () => { await wait(30); });
  await act(async () => { await wait(30); });
  return el;
}

const click = async (el: Element) => act(async () => { (el as HTMLElement).click(); await wait(30); });
const button = (root: Element, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;

afterEach(() => {
  vi.unstubAllGlobals();
  invalidateFetchCache();
  document.body.innerHTML = '';
});

const overview = { folder: 'b1', folderError: null, channels: 2, maxChannels: 100, agent: null, agents: [], tools: [] };
const scanDto = (over: Partial<ScanDto> = {}): ScanDto => ({
  settings: { enabled: true, budgetUsd: 20, reserveUsd: 0.5, tregBudgetUsd: 0, sources: { tiktok: 'apify', instagram: 'apify', youtube: 'rss' }, threshold: 3, minViews: 1000, minEngagementPct: 0, maxPerDay: 10, hour: 6, timezone: 'Asia/Ho_Chi_Minh' },
  today: '2026-11-27', running: false, run: null, runs: [],
  apify: { tokens: 1, spentUsd: 1.5 },
  treg: { chosen: [], ok: false, reason: null, link: '/connections?service=treg', spentUsd: 0, endpoints: {} },
  spend: { month: '2026-11', totalUsd: 4.5, lines: [{ provider: 'apify', module: 'dream', usd: 1.5, runs: 3 }, { provider: 'apify', module: 'radar', usd: 3, runs: 3 }], unknown: 1, open: 0, runs: 6 },
  channels: { active: 2, paused: 0, error: 1, needApify: 2, needTreg: 0 },
  ...over,
});
const channel = (o: Partial<Channel>): Channel => ({
  id: 'ch_1', platform: 'tiktok', url: 'https://www.tiktok.com/@bepnhamoc', handle: 'bepnhamoc', why: 'Mở đầu bằng câu hỏi', folder_id: 'b1', note_path: 'dream-100/kenh/bepnhamoc.md',
  created_at: 1, videos: 2, status: 'active', source: 'apify', last_error: null, fail_days: 0, last_scan_at: Date.UTC(2026, 10, 26, 23, 2), median_views: 66000,
  tracked: 12, outliers: 2, perWeek: 6, ...o,
});

describe('Kênh theo dõi and the daily scan', () => {
  it('shows the schedule, the month spend shared with Radar, and each channel’s median, outliers and errors', async () => {
    serve({
      '/api/m/dream/overview': overview, '/api/brain/folders': { items: [] },
      '/api/m/dream/channels': { max: 100, items: [channel({}), channel({ id: 'ch_2', handle: 'shopquaque', status: 'error', fail_days: 3, last_error: 'Trang yêu cầu đăng nhập', median_views: null, tracked: 0, outliers: 0 })] },
      '/api/m/dream/scan': scanDto({ run: { day: '2026-11-27', trigger: 'schedule', status: 'ok', channels: 2, scanned: 1, failed: 1, skipped: 0, new_videos: 7, outliers: 1, cost_usd: 0.5, cost_unknown: 1, log: 'shopquaque: Trang yêu cầu đăng nhập', started_at: 1, finished_at: 2 } }),
    });
    const el = await mount(<ChannelsPage />);
    const text = el.textContent ?? '';
    expect(text).toContain('Quét mỗi ngày lúc 06:00');
    expect(text).toContain('quét 1/2 kênh, 7 video mới, 1 video nổi bật, 1 kênh lỗi');
    expect(text).toContain('không báo chi phí, tính bằng số giữ trước');
    expect(text).toContain('Radar (Apify) 3,00 USD');
    expect(text).toContain('cả app 4,50 USD');
    expect(text).toContain('66.000');
    expect(text).toContain('Lỗi 3 ngày liền, đã ngừng quét: Trang yêu cầu đăng nhập');
    expect(text).not.toMatch(/cho mỗi 1\.000/);
    expect(button(el, 'Quét ngay').disabled).toBe(true); // today already ran
    await click(button(el, 'Bật lại'));
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({ url: '/api/m/dream/channels/ch_2/status', body: { status: 'active' } });
  });

  it('off by default: says nothing is scanned or spent, and the owner can run today’s scan', async () => {
    serve({
      '/api/m/dream/overview': overview, '/api/brain/folders': { items: [] }, '/api/m/dream/channels': { max: 100, items: [] },
      '/api/m/dream/scan': scanDto({ settings: { enabled: false, budgetUsd: 0, reserveUsd: 0.5, tregBudgetUsd: 0, sources: { tiktok: 'apify', instagram: 'apify', youtube: 'rss' }, threshold: 3, minViews: 1000, minEngagementPct: 0, maxPerDay: 10, hour: 6, timezone: 'Asia/Ho_Chi_Minh' } }),
    });
    const el = await mount(<ChannelsPage />);
    expect(el.textContent).toContain('Đang tắt: máy không quét kênh nào và không tốn tiền Apify');
    await click(button(el, 'Quét ngay'));
    expect(calls.find((c) => c.method === 'POST')!.url).toBe('/api/m/dream/scan/run');
  });
});

describe('Nguồn dữ liệu: Apify or Treg per platform', () => {
  const treg = { tiktok: 'treg', instagram: 'apify', youtube: 'rss' } as const;

  it('the owner picks Treg for TikTok; the choice is saved as a setting', async () => {
    serve({ '/api/m/dream/overview': overview, '/api/brain/folders': { items: [] }, '/api/m/dream/channels': { max: 100, items: [] }, '/api/m/dream/scan': scanDto() });
    const el = await mount(<ChannelsPage />);
    expect(el.textContent).toContain('Đọc TikTok qua Apify, Instagram qua Apify, YouTube qua RSS (miễn phí), Facebook qua Apify');
    const select = el.querySelector('[aria-label="Nguồn dữ liệu"] select') as HTMLSelectElement;
    await act(async () => {
      select.value = 'treg';
      select.dispatchEvent(new Event('change'));
      await wait(30);
    });
    expect(calls.find((c) => c.method === 'PUT' && c.url.includes('/scan/'))).toMatchObject({ url: '/api/m/dream/scan/settings', body: { sources: { tiktok: 'treg' } } });
  });

  it('Treg chosen but Dream 100 not allowed: says so with a link to Kết nối › Treg, and that nothing falls back to Apify', async () => {
    serve({
      '/api/m/dream/overview': overview, '/api/brain/folders': { items: [] }, '/api/m/dream/channels': { max: 100, items: [] },
      '/api/m/dream/scan': scanDto({
        settings: { ...scanDto().settings, sources: treg, tregBudgetUsd: 2 },
        treg: { chosen: ['tiktok'], ok: false, reason: 'Module "dream" chưa được chủ cho dùng Treg. Chủ thêm tên module vào ô "Module được dùng" ở Kết nối › Treg.', link: '/connections?service=treg', spentUsd: 0, endpoints: {} },
        channels: { active: 2, paused: 0, error: 0, needApify: 0, needTreg: 2 },
      }),
    });
    const el = await mount(<ChannelsPage />);
    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('chưa được chủ cho dùng Treg');
    expect(alert.textContent).toContain('không chuyển sang Apify');
    expect(alert.querySelector('a')!.getAttribute('href')).toBe('/connections?service=treg');
    expect(el.textContent).toContain('Ngân sách Treg mỗi tháng (USD)');
  });

  it('Treg allowed but no Treg budget: the channels wait, and the panel says why', async () => {
    serve({
      '/api/m/dream/overview': overview, '/api/brain/folders': { items: [] }, '/api/m/dream/channels': { max: 100, items: [] },
      '/api/m/dream/scan': scanDto({
        settings: { ...scanDto().settings, sources: treg },
        treg: { chosen: ['tiktok'], ok: true, reason: null, link: '/connections?service=treg', spentUsd: 0, endpoints: {} },
        channels: { active: 2, paused: 0, error: 0, needApify: 0, needTreg: 2 },
      }),
    });
    const el = await mount(<ChannelsPage />);
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.textContent).toContain('Chưa đặt ngân sách Treg: 2 kênh đọc qua Treg sẽ chưa được quét.');
  });
});

describe('Video nổi bật', () => {
  it('shows the grid: ratio badge, cover, numbers, filters by platform, and opens a panel to give a bot the video', async () => {
    const item: FeedItem = {
      id: 'tv_1', channel_id: 'ch_1', channel_handle: 'bepnhamoc', platform: 'tiktok', url: 'https://www.tiktok.com/@bepnhamoc/video/1', title: 'Pha trà lạnh 3 bước',
      thumbnail: 'https://p16.tiktokcdn.com/cover.jpg', posted_at: Date.now() - 2 * 86_400_000, duration_s: 31, views: 412000, likes: 9000, comments: 1, shares: 1, saves: 1,
      ratio: 6.2, median_views: 66000, age_bucket: '4-10d', age_label: '4–10 ngày tuổi', picked_day: '2026-11-27', analysis_id: 'vd_1', analysis_status: 'done',
    };
    const feed: FeedDto = { items: [item], kpis: { channels: 10, maxChannels: 100, new24h: 100, outliers7d: 3, strong7d: 2, spentUsd: 0 }, threshold: 3 };
    const bots = { ...overview, agent: { id: 'bot-tro-ly', name: 'Bot Trợ lý', images: false }, agents: [{ id: 'bot-tro-ly', name: 'Bot Trợ lý', images: false }] };
    serve({ '/api/m/dream/overview': bots, '/api/brain/folders': { items: [] }, '/api/m/dream/channels': { items: [] }, '/api/m/dream/videos': { items: [] }, '/api/m/dream/feed': feed, '/api/m/dream/remake': { taskId: 7, agent: { id: 'bot-tro-ly', name: 'Bot Trợ lý' } } });
    const el = await mount(<VideosPage />);
    const text = el.textContent ?? '';
    expect(text).toContain('10 / 100');
    expect(text).toContain('×6,2');
    expect(text).toContain('412 N xem · 9 N thích');
    expect(text).toContain('bepnhamoc · 2 ngày trước');
    expect(el.querySelector('.dfeed-thumb img')?.getAttribute('src')).toBe('https://p16.tiktokcdn.com/cover.jpg');
    expect(calls.some((c) => c.url.includes('/api/m/dream/feed?minRatio=0&days=30'))).toBe(true);

    await click(button(el, 'TikTok'));
    expect(calls.some((c) => c.url.includes('platform=tiktok'))).toBe(true);

    await click(el.querySelector('.dfeed-hit')!);
    const sheet = el.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).toContain('gấp 6,2 lần trung vị 66 N');
    await click(button(sheet, 'Giao bot làm video'));
    await click(button(sheet, 'Giao việc'));
    expect(calls.find((c) => c.url.includes('/api/m/dream/remake'))).toMatchObject({ method: 'POST', body: { outlierId: 'tv_1', agentId: 'bot-tro-ly', note: '' } });
    expect(sheet.textContent).toContain('Đã giao Bot Trợ lý');
  });
});
