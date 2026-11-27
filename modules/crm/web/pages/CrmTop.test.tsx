import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toasts } from '@/lib/toasts';
import { fakeApi, TOP_EMPTY, TOP_FULL } from '../lib/fixtures.test-util';
import { fire, mount, q, qa, settle } from '../lib/mount.test-util';
import { emit } from '../lib/sse-mock.test-util';
import { CrmTop } from './CrmTop';

vi.mock('@/lib/sse', () => import('../lib/sse-mock.test-util'));

let cleanup: (() => void) | null = null;
beforeEach(() => { toasts.value = []; });
afterEach(() => { cleanup?.(); cleanup = null; });
const open = async (api = fakeApi({ top: vi.fn(async () => TOP_FULL) })) => {
  const m = await mount(<CrmTop api={api} />);
  cleanup = m.unmount;
  return { ...m, api };
};
const type = async (el: HTMLInputElement, v: string) => { el.value = v; await fire(el, 'input'); };

describe('CrmTop (Khách tốt nhất)', () => {
  it('with no order: says how to record one, shows no ranking, no trait and no number', async () => {
    const { host } = await open(fakeApi({ top: vi.fn(async () => TOP_EMPTY) }));
    expect(q(host, '[data-testid="crm-top-empty"]')!.textContent).toContain('Ghi nhận đơn');
    for (const id of ['crm-ranking', 'crm-traits', 'crm-portrait', 'crm-edit-weights']) expect(q(host, `[data-testid="${id}"]`)).toBeNull();
    expect(host.querySelector('main')!.textContent).not.toMatch(/\d+\/\d+|\d+đ|\d+,\d|Hạng [ABC]/);
    expect(q(host, '[data-testid="crm-tab-top"]')!.getAttribute('aria-current')).toBe('page');
  });

  it('ranks with A/B/C, marks a buyer without the ease rating as missing a criterion', async () => {
    const { host } = await open();
    const rows = qa(host, '[data-testid="crm-rank-row"]');
    expect(rows.map((r) => r.getAttribute('data-rank'))).toEqual(['A', 'B', 'C', '']);
    expect(rows[0]!.textContent).toContain('Trà quán Mộc');
    expect(rows[0]!.textContent).toContain('42.000.000đ');
    expect(rows[0]!.textContent).toContain('9,6');
    expect(rows[3]!.textContent).toContain('thiếu 1 tiêu chí');
    expect(rows[3]!.textContent).toContain('chưa chấm');
    expect(q(host, '[data-testid="crm-ranking"]')!.textContent).toContain('1 khách còn thiếu điểm dễ phục vụ');
  });

  it('traits show code counts as x/n, bot traits are labelled, a small group A is called a hypothesis', async () => {
    const { host } = await open();
    const traits = qa(host, '[data-testid="crm-trait"]').map((t) => t.textContent);
    expect(traits[0]).toContain('Có thẻ “đại lý”');
    expect(traits[0]).toContain('1/1');
    expect(traits[0]).toContain('0/2');
    expect(traits[1]).toContain('bot đề xuất, máy đếm lại');
    expect(q(host, '[data-testid="crm-hypothesis"]')!.textContent).toMatch(/Giả thuyết: nhóm A mới có 1 khách/);
    expect(qa(host, '[data-testid="crm-lookalike"]').map((l) => l.textContent)).toEqual(['Chị Langiống 1/1']);
  });

  it('weights: the sum must be 100 before saving; a refusal from the server is shown', async () => {
    const api = fakeApi({ top: vi.fn(async () => TOP_FULL), setWeights: vi.fn(async () => { throw new Error('Tổng trọng số phải bằng 100 (đang là 90).'); }) });
    const { host } = await open(api);
    await fire(q(host, '[data-testid="crm-edit-weights"]')!, 'click');
    const save = q<HTMLButtonElement>(host, '[data-testid="crm-weight-save"]')!;
    expect(save.disabled).toBe(false);
    await type(q<HTMLInputElement>(host, '[data-testid="crm-weight-revenue"]')!, '30');
    expect(q(host, '[data-testid="crm-weight-sum"]')!.textContent).toBe('Tổng: 90 (phải bằng 100)');
    expect(save.disabled).toBe(true);
    await type(q<HTMLInputElement>(host, '[data-testid="crm-weight-ease"]')!, '25');
    expect(save.disabled).toBe(false);
    await fire(save, 'click');
    await settle();
    expect(api.setWeights).toHaveBeenCalledWith({ revenue: 30, onTime: 20, referral: 25, ease: 25 });
    expect(q(host, '[data-testid="crm-weights"] [role="alert"]')!.textContent).toContain('phải bằng 100');
  });

  it('writes the portrait note, and asks the chosen bot only when the owner presses that button', async () => {
    const { host, api } = await open();
    await fire(q(host, '[data-testid="crm-portrait-write"]')!, 'click');
    await settle();
    expect(api.refreshPortrait).toHaveBeenLastCalledWith(null);
    await fire(q(host, '[data-testid="crm-portrait-bot"]')!, 'click');
    await settle();
    expect(api.refreshPortrait).toHaveBeenLastCalledWith('bot-tro-ly');
  });

  it('reloads when crm says customers changed', async () => {
    const { api } = await open();
    expect(api.top).toHaveBeenCalledTimes(1);
    emit({ type: 'custom', name: 'crm:customers.changed', payload: {} });
    emit({ type: 'custom', name: 'other:thing', payload: {} });
    await settle();
    expect(api.top).toHaveBeenCalledTimes(2);
  });
});
