import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdAccountDto, AdsDashboardDto, AdsRecommendationDto } from './lib/fbstudio';

const state = vi.hoisted(() => ({ writeEnabled: false }));
const api = vi.hoisted(() => ({ apiPost: vi.fn(async () => ({ ok: true })), apiPut: vi.fn(async () => ({})), apiPatch: vi.fn(async () => ({})) }));

vi.mock('@/lib/useFetch', () => ({
  useFetch: (path: string | null) => ({
    data: path?.startsWith('/api/m/ads/settings')
      ? { writeEnabled: state.writeEnabled, minResultsPerWeek: 10, rulesDisabled: [], scopes: 'ads_read', toggleableRules: ['R1', 'R2', 'R3', 'R4', 'CLONE'] }
      : path?.startsWith('/api/m/ads/actions') ? { actions: [] } : null,
    loading: false, error: null, refresh: vi.fn(),
  }),
  invalidateFetchCache: vi.fn(),
}));
vi.mock('@/lib/api', () => api);
vi.mock('@/lib/toasts', () => ({ pushToast: vi.fn() }));

import { AdsManage } from './components/fb/ads/AdsManage';
import { AdsSummary } from './components/fb/ads/AdsSummary';

const account: AdAccountDto = { id: 'act_1', name: 'Trà Sen', currency: 'VND', enabled: true, resultType: 'lead', targetCpa: 100_000, monthlyBudget: 9_000_000, status: 'ACTIVE', syncedAt: 1 };

const rec = (over: Partial<AdsRecommendationDto>): AdsRecommendationDto => ({
  id: 1, level: 'campaign', objectId: '120001', objectName: 'Thử nghiệm · Quà doanh nghiệp', action: 'off_now', rule: 'R1',
  reason: 'Đã chi gấp 2,4 lần giá mục tiêu mà chưa có khách nào.', state: 'open', createdAt: 1, updatedAt: 1,
  metrics: { spend7: 240_000, results7: 0, cpa7: null, dailyBudget: null, spendPerDay: 15_000 }, apply: 'pause', proposedBudget: null, ...over,
});

function dto(queue: AdsRecommendationDto[], roas: number | null = null): AdsDashboardDto {
  return {
    account, connection: 'ACTIVE', days: 7, range: { from: '2026-11-21', to: '2026-11-27' }, suggestedTargetCpa: null, lastSnapshotAt: 1,
    queue, impact: { savingsPerDay: null, extraResultsPerDay: null },
    kpis: { spend: 2_000_000, spendPrev: 1_800_000, results: 20, resultsPrev: 18, cpa: 100_000, cpaPrev: 100_000, purchases: null, roas, ctr: 1.6, ctrPrev: 1.5, cpm: 54_000, cpmPrev: 50_000, frequency: 2.1, pacing: { spentPct: 77, elapsedPct: 87 }, spendToday: 285_000, spendMonth: 6_900_000 },
    daily: [{ day: '2026-11-26', spend: 300_000, cpa: 90_000 }, { day: '2026-11-27', spend: 285_000, cpa: null }],
    tree: [{ level: 'campaign', id: '120001', parentId: null, name: 'Quà Tết · Combo 3 hộp', status: 'ACTIVE', dailyBudget: 140_000, spend: 3_900_000, spendToday: 120_000, results: 52, cpa: 75_000, ctr: 2.1, cpm: 49_000, frequency: 1.8, recommendation: { action: 'up', reason: 'Rẻ' } }],
    funnel: [], creatives: [], placements: [], organicCandidates: [],
  };
}

const host = document.createElement('div');
document.body.append(host);
beforeEach(() => { state.writeEnabled = false; vi.clearAllMocks(); });
afterEach(() => act(() => render(null, host)));

const button = (text: string) => [...host.querySelectorAll('button, a')].find((b) => b.textContent?.trim().startsWith(text)) as HTMLElement | undefined;

describe('Quản lý', () => {
  it('read-only: the main button opens Ads Manager and nothing calls apply', () => {
    act(() => render(<AdsManage dto={dto([rec({})])} account={account} />, host));
    expect(button('Mở Ads Manager')?.getAttribute('href')).toContain('act=1');
    expect(button('Tắt chiến dịch')).toBeUndefined();
    expect(host.textContent).toContain('Đang ở mức chỉ đọc');
    expect(button('Tôi đã tự xử lý')).toBeDefined();
    expect(button('Bỏ qua 24 giờ')).toBeDefined();
    expect(api.apiPost).not.toHaveBeenCalled();
  });

  it('write mode: the click asks for confirmation before calling apply once', async () => {
    state.writeEnabled = true;
    act(() => render(<AdsManage dto={dto([rec({})])} account={account} />, host));
    act(() => button('Tắt chiến dịch')!.click());
    expect(api.apiPost).not.toHaveBeenCalled();
    expect(host.textContent).toContain('App sẽ tạm dừng chiến dịch “Thử nghiệm · Quà doanh nghiệp” trên Meta');
    await act(async () => { button('Xác nhận')!.click(); });
    expect(api.apiPost).toHaveBeenCalledTimes(1);
    expect(api.apiPost).toHaveBeenCalledWith('/api/m/ads/recommendations/1/apply', {});
  });

  it('write mode: recommendations a click cannot do keep Ads Manager as the main button', () => {
    state.writeEnabled = true;
    act(() => render(<AdsManage dto={dto([rec({ action: 'refresh', rule: 'R3', apply: null })])} account={account} />, host));
    expect(button('Mở Ads Manager')).toBeDefined();
  });

  it('shows the +20% budget the button would set, and the permission picker calls PUT /settings', async () => {
    act(() => render(<AdsManage dto={dto([rec({ id: 2, level: 'adset', action: 'up', rule: 'R4', apply: 'budget', metrics: { spend7: 3_900_000, results7: 52, cpa7: 75_000, dailyBudget: 140_000, spendPerDay: 557_000 }, proposedBudget: 168_000 })])} account={account} />, host));
    expect(host.textContent).toContain('Ngân sách ngày 140k ₫ lên 168k ₫');
    await act(async () => { button('Áp dụng khi tôi bấm')!.click(); });
    expect(api.apiPut).toHaveBeenCalledWith('/api/m/ads/settings', { writeEnabled: true });
  });

  it('without a target: a reminder instead of recommendations', () => {
    act(() => render(<AdsManage dto={dto([])} account={{ ...account, targetCpa: null }} />, host));
    expect(host.textContent).toContain('Chưa đặt giá mục tiêu nên máy luật chưa đề xuất gì');
  });
});

describe('Tổng quan', () => {
  it('eight numbers, ROAS not computable without purchase value, month pace and the campaigns table', () => {
    act(() => render(<AdsSummary dto={dto([rec({})])} account={account} days={7} onOpenManage={vi.fn()} />, host));
    const tiles = host.querySelectorAll('section[aria-label="Chỉ số chính"] > div');
    expect(tiles.length).toBe(8);
    expect(host.textContent).toContain('Chưa có giá trị mua hàng nên chưa tính được');
    expect(host.textContent).toContain('Ngân sách tháng 11');
    expect(host.textContent).toContain('Đã chi 77%, tháng đã qua 87%');
    expect(host.textContent).toContain('Quà Tết · Combo 3 hộp');
    expect(host.textContent).toContain('▼ thấp hơn 25%');
    expect(host.textContent).toContain('Xem 1 đề xuất đang chờ');
  });

  it('shows ROAS when there is purchase value', () => {
    act(() => render(<AdsSummary dto={dto([], 2.4)} account={account} days={7} onOpenManage={vi.fn()} />, host));
    expect(host.textContent).not.toContain('chưa tính được');
    expect(host.textContent).toContain('2,40');
  });
});
