import { render } from 'preact';
import { act } from 'preact/test-utils';
import { Router } from 'wouter-preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
});
import { invalidateFetchCache } from '@/lib/useFetch';
import { moduleInfos } from '@/module-host';
import type { ModuleInfo } from '@/lib/api-types';
import { SocialOverview } from '@modules/marketing/web/pages/social/SocialOverview';
import type { ChannelPageDto, ConnectionsDto, OverviewDto, PostRowDto } from '@modules/social/server/types';
import { InstagramPage, YoutubePage } from './pages/ChannelPage';

// ── fake API ──────────────────────────────────────────────────────────────

interface Api {
  channel?: (platform: string, milestone: string) => ChannelPageDto;
  overview?: OverviewDto;
  connections?: ConnectionsDto;
  fbPages?: unknown[];
}
interface Calls { gets: string[]; posts: { path: string; body: unknown }[] }

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function install(api: Api): Calls {
  const calls: Calls = { gets: [], posts: [] };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace(/^\/api/, '');
    if (init?.method && init.method !== 'GET') {
      calls.posts.push({ path, body: init.body ? JSON.parse(String(init.body)) : null });
      return json({ ok: true }, 201);
    }
    calls.gets.push(`${path}${url.search}`);
    const m = path.match(/^\/m\/social\/channel\/(\w+)$/);
    if (m && api.channel) return json(api.channel(m[1]!, url.searchParams.get('milestone') ?? 'latest'));
    if (path === '/m/social/overview' && api.overview) return json(api.overview);
    if (path === '/m/social/connections' && api.connections) return json(api.connections);
    if (path === '/m/marketing/settings') return json({ composioKeyConfigured: true, enabled: true });
    if (path === '/m/marketing/pages') return json({ pages: api.fbPages ?? [] });
    return json({ error: { message: 'không có' } }, 404);
  }));
  return calls;
}

const account = (platform: 'youtube' | 'instagram', over = {}) => ({
  id: `acc-${platform}`, platform, externalId: platform === 'youtube' ? 'UC1' : '1784', handle: '@trasen', displayName: 'Trà Sen Việt', pictureUrl: '',
  status: 'ACTIVE' as const, lastError: '', followers: 1120, posts: 24, views: platform === 'youtube' ? 86300 : null, statsAt: 1, lastSyncAt: 1790000000, ...over,
});

const COMPOSIO = { id: 'composio' as const, label: 'Composio', note: '', problem: null, link: null };

const row = (over: Partial<PostRowDto> = {}): PostRowDto => ({
  id: 1, externalId: 'v1', title: 'Cách ướp trà sen Tây Hồ', permalink: 'https://www.youtube.com/watch?v=v1', thumbUrl: '', format: 'video', durationS: 65,
  publishedAt: 1789000000, capturedAt: 1789100000, views: 9800, likes: 402, comments: 57, shares: null, saves: null, reach: null, er: null, viewRate: 4.7, vsMedian: null, ...over,
});

function youtube(milestone: string, over: Partial<ChannelPageDto> = {}): ChannelPageDto {
  return {
    platform: 'youtube', label: 'YouTube', state: 'connected', stateText: 'Đã kết nối', help: '', account: account('youtube'), source: COMPOSIO,
    days: 28, milestone: milestone as ChannelPageDto['milestone'], mainMetric: 'views', median: milestone === 'latest' ? null : 3100, medianPosts: milestone === 'latest' ? 0 : 5,
    kpis: [
      { key: 'followers', label: 'Người đăng ký', value: 1120, unit: 'count', note: 'Số công khai của kênh', delta: 12 },
      { key: 'views', label: 'Tổng lượt xem', value: 86300, unit: 'count', note: 'Từ khi lập kênh' },
      { key: 'avgViews', label: 'Xem trung bình mỗi video', value: 3596, unit: 'count', note: '86.300 lượt chia 24 video' },
      { key: 'viewRate', label: 'Tương tác trên lượt xem', value: null, unit: 'pct', note: 'Chưa có video nào có lượt xem.' },
      { key: 'cadence', label: 'Nhịp đăng', value: 1, unit: 'perWeek', note: 'Tính trên 12 video gần nhất' },
    ],
    bars: [{ id: 2, title: 'Mở hộp ô long sen', publishedAt: 1788000000, value: null }, { id: 1, title: 'Cách ướp trà sen Tây Hồ', publishedAt: 1789000000, value: 9800 }],
    rows: [row({ vsMedian: milestone === 'latest' ? null : 3.16 }), row({ id: 2, title: 'Mở hộp ô long sen', views: null, likes: null, comments: null, viewRate: null, capturedAt: milestone === 'latest' ? 1 : null })],
    lastSyncAt: 1790000000, refreshWaitSec: 0, budgetStoppedUntil: null,
    ...over,
  };
}

// ── harness ───────────────────────────────────────────────────────────────

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const roots: HTMLElement[] = [];

async function mount(ui: preact.VNode, until: RegExp): Promise<HTMLElement> {
  const el = document.createElement('div');
  document.body.appendChild(el);
  roots.push(el);
  await act(() => render(<Router>{ui}</Router>, el));
  for (let i = 0; i < 40 && !until.test(el.textContent ?? ''); i++) await act(async () => { await wait(25); });
  return el;
}
const button = (el: HTMLElement, text: RegExp) => [...el.querySelectorAll('button')].find((b) => text.test(b.textContent ?? ''));
const until = async (el: HTMLElement, re: RegExp) => { for (let i = 0; i < 40 && !re.test(el.textContent ?? ''); i++) await act(async () => { await wait(25); }); };
const click = (b: Element | undefined) => act(async () => { (b as HTMLElement).click(); await wait(60); });
const POSTS = 'section[aria-labelledby="social-posts"]';
const headers = (el: HTMLElement) => [...el.querySelectorAll(`${POSTS} thead th`)].map((h) => h.textContent);
const bodyRows = (el: HTMLElement) => [...el.querySelectorAll(`${POSTS} tbody tr`)];

beforeEach(() => { try { sessionStorage.clear(); } catch { /* ignore */ } invalidateFetchCache(); });
afterEach(async () => {
  for (const el of roots.splice(0)) { await act(() => render(null, el)); el.remove(); }
  vi.unstubAllGlobals();
  moduleInfos.value = [];
});

describe('Mạng xã hội › YouTube', () => {
  it('shows five KPIs; unknown numbers are "–" with a reason, never 0', async () => {
    install({ channel: (_p, m) => youtube(m) });
    const el = await mount(<YoutubePage />, /Video gần đây/);
    const kpis = el.querySelector('section[aria-label="Chỉ số chính"]')!;
    expect(kpis.children.length).toBe(5);
    expect(kpis.textContent).toMatch(/1\.120/);
    expect(kpis.textContent).toMatch(/\+12 trong 28 ngày/);
    expect(kpis.textContent).toMatch(/Tương tác trên lượt xem–Chưa có video nào có lượt xem/);
    expect(kpis.textContent).toMatch(/1,0 bài\/tuần/);
    const bars = el.querySelector('[role="img"]')!;
    expect(bars.getAttribute('aria-label')).toMatch(/Cao nhất: “Cách ướp trà sen Tây Hồ”, 9\.800 lượt xem/);
    expect(bars.querySelector('div[title="Mở hộp ô long sen: chưa có số"]')).not.toBeNull();
    expect(el.querySelector('.sr-only table caption')!.textContent).toBe('Lượt xem từng video');
    expect(el.textContent).toMatch(/Chưa có ở bản này/);
    expect(el.textContent).toMatch(/Giờ xem, tỷ lệ giữ chân, nguồn truy cập/);
  });

  it('ER is "không biết" on YouTube; the comparison column only appears at a fixed milestone', async () => {
    const calls = install({ channel: (_p, m) => youtube(m) });
    const el = await mount(<YoutubePage />, /Video gần đây/);
    expect(headers(el)).toEqual(['Video', 'Đăng lúc', 'Lượt xem', 'Thích', 'Bình luận', 'Tương tác/lượt xem', 'ER']);
    const cells = bodyRows(el).map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent));
    expect(cells[0]).toEqual([expect.any(String), '9.800', '402', '57', '4,7%', 'không biết']);
    expect(cells[1]!.slice(1)).toEqual(['–', '–', '–', '–', 'không biết']);
    expect(el.textContent).not.toMatch(/×/);

    await click(button(el, /^24 giờ$/));
    expect(calls.gets.some((g) => g === '/m/social/channel/youtube?days=28&milestone=24h')).toBe(true);
    await until(el, /×/);
    expect(headers(el)).toContain('So với trung vị kênh');
    expect(el.textContent).toMatch(/×3,16 · cao hơn trung vị/);
    expect(el.textContent).toMatch(/chỉ so với video cùng kênh YouTube, đo ở cùng mốc 24 giờ/);
    // a video not measured at 24h shows "–", not 0
    const second = bodyRows(el)[1]!;
    expect([...second.querySelectorAll('td')].slice(1, 4).map((c) => c.textContent)).toEqual(['–', '–', '–']);
  });

  it('refresh posts to the social refresh; disabled while the 10-minute wait runs', async () => {
    const calls = install({ channel: (_p, m) => youtube(m) });
    const el = await mount(<YoutubePage />, /Video gần đây/);
    await click(button(el, /Lấy số liệu mới/));
    expect(calls.posts).toEqual([{ path: '/m/social/refresh', body: {} }]);
    invalidateFetchCache();
    install({ channel: (_p, m) => youtube(m, { refreshWaitSec: 300 }) });
    const el2 = await mount(<YoutubePage />, /Video gần đây/);
    expect((button(el2, /Lấy số liệu mới/) as HTMLButtonElement).disabled).toBe(true);
  });

  it('not linked: lists the Composio connections and follows one', async () => {
    const calls = install({
      channel: (_p, m) => youtube(m, { state: 'not-linked', stateText: 'Chưa kết nối', help: 'Nối tài khoản YouTube trong Composio.', account: null, kpis: [], bars: [], rows: [] }),
      connections: { composio: true, connections: [
        { id: 'ca_yt', platform: 'youtube', status: 'ACTIVE', alias: 'Kênh shop', linkedAccountId: null },
        { id: 'ca_old', platform: 'youtube', status: 'EXPIRED', alias: null, linkedAccountId: null },
        { id: 'ca_ig', platform: 'instagram', status: 'ACTIVE', alias: null, linkedAccountId: null },
      ] },
    });
    const el = await mount(<YoutubePage />, /Kênh shop/);
    expect(el.textContent).toMatch(/Chưa kết nối YouTube/);
    expect(el.textContent).not.toMatch(/ca_ig/);
    expect(el.textContent).toMatch(/Nối lại trong Composio trước/);
    expect(button(el, /Lấy số liệu mới/)).toBeUndefined();
    await click(button(el, /Theo dõi kênh này/));
    expect(calls.posts).toEqual([{ path: '/m/social/accounts', body: { platform: 'youtube', connectionId: 'ca_yt' } }]);
  });

  it('no Composio key: says so and links to Kết nối', async () => {
    install({ channel: (_p, m) => youtube(m, { state: 'no-key', stateText: 'Chưa nhập khoá Composio', help: 'Thêm khoá Composio ở Kết nối › Composio.', account: null, kpis: [], bars: [], rows: [] }) });
    const el = await mount(<YoutubePage />, /Chưa nhập khoá Composio/);
    expect(el.querySelector('a[href="/connections"]')).not.toBeNull();
  });
});

describe('Mạng xã hội › YouTube read through Treg', () => {
  const treg = { id: 'treg' as const, label: 'Treg', note: 'Số công khai đọc qua Treg, tính tiền theo lượt. YouTube không có reach nên không có ER.' };

  it('says where the numbers come from and what they cost', async () => {
    install({ channel: (_p, m) => youtube(m, { source: { ...treg, problem: null, link: null } }) });
    const el = await mount(<YoutubePage />, /Video gần đây/);
    expect(el.querySelector('[aria-label="Nguồn số liệu"]')!.textContent).toContain('Số công khai đọc qua Treg');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.textContent).toMatch(/đọc qua Treg tối đa mỗi giờ một lần/);
  });

  it('the module is not allowed in Kết nối › Treg: says so with the link, and that it does not fall back to Composio', async () => {
    const problem = 'Module "social" chưa được chủ cho dùng Treg. Kênh này sẽ không được cập nhật (không chuyển sang Composio) cho tới khi bạn cho phép hoặc chọn lại Composio.';
    install({ channel: (_p, m) => youtube(m, { source: { ...treg, problem, link: '/connections?service=treg' } }) });
    const el = await mount(<YoutubePage />, /Video gần đây/);
    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('chưa được chủ cho dùng Treg');
    expect(alert.querySelector('a')!.getAttribute('href')).toBe('/connections?service=treg');
    expect(alert.textContent).toContain('Mở Kết nối › Treg');
  });
});

describe('Mạng xã hội › Instagram', () => {
  it('reach and ER per post; no reach → ER "không biết"; expired asks for a new connection', async () => {
    install({
      channel: (_p, m) => ({
        ...youtube(m), platform: 'instagram', label: 'Instagram', mainMetric: 'er', state: 'expired', stateText: 'Hết hạn, cần nối lại', help: 'Vào Composio nối lại Instagram.',
        account: account('instagram', { status: 'EXPIRED' }),
        rows: [row({ title: 'Reel ướp trà', format: 'reel', reach: 600, er: 11, views: 900 }), row({ id: 2, title: 'Ảnh hộp quà', format: 'image', reach: null, er: null })],
      }),
      connections: { composio: true, connections: [{ id: 'ca_ig2', platform: 'instagram', status: 'ACTIVE', alias: null, linkedAccountId: null }] },
    });
    const el = await mount(<InstagramPage />, /Bài gần đây/);
    await until(el, /Theo dõi kênh này/);
    expect(headers(el)).toEqual(['Bài', 'Đăng lúc', 'Reach', 'Lượt xem', 'Thích', 'Bình luận', 'ER']);
    const cells = bodyRows(el).map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent));
    expect(cells[0]!.slice(1)).toEqual(['600', '900', '402', '57', '11,0%']);
    expect(cells[1]![1]).toBe('không biết');
    expect(cells[1]![5]).toBe('không biết');
    expect(el.textContent).toMatch(/Hết hạn, cần nối lại/);
    expect(el.textContent).toMatch(/Chọn kết nối Instagram mới/);
    expect(button(el, /Theo dõi kênh này/)).toBeDefined();
  });
});

describe('Mạng xã hội › Tổng quan with module social on', () => {
  const info = (id: string) => ({ manifest: { id }, state: { enabled: true, settings: {} } }) as unknown as ModuleInfo;
  const overviewDto: OverviewDto = {
    days: 28, composio: true, budgetStoppedUntil: null,
    channels: [
      { platform: 'youtube', label: 'YouTube', state: 'connected', stateText: 'Đã kết nối', help: '', account: account('youtube'), source: COMPOSIO, erMedian: null, postsInRange: 4 },
      { platform: 'instagram', label: 'Instagram', state: 'not-linked', stateText: 'Chưa kết nối', help: 'Nối tài khoản Instagram trong Composio.', account: null, source: COMPOSIO, erMedian: null, postsInRange: 0 },
    ],
  };

  it('shows the YouTube and Instagram cards and tabs even when Facebook has no Page', async () => {
    moduleInfos.value = [info('marketing'), info('social')];
    install({ overview: overviewDto });
    const el = await mount(<SocialOverview />, /Đăng ký/);
    expect(el.textContent).toMatch(/Chưa bật Page nào/);
    const cards = el.querySelector('section[aria-label="Các kênh của bạn"]')!;
    const yt = [...cards.children].find((c) => c.textContent?.includes('YouTube'))!;
    expect(yt.getAttribute('href')).toBe('/m/social/youtube');
    expect(yt.textContent).toMatch(/86\.300/);
    expect(yt.textContent).toMatch(/Đã kết nối/);
    const ig = [...cards.children].find((c) => c.textContent?.includes('Instagram'))!;
    expect(ig.textContent).toMatch(/Chưa kết nối/);
    expect(ig.textContent).not.toMatch(/\d/);
    expect([...el.querySelectorAll('nav[aria-label="Kênh"] button')].map((b) => b.textContent)).toEqual(['Tổng quan', 'Facebook', 'YouTube', 'Instagram']);
  });
});
