import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toasts } from '@/lib/toasts';
import { DETAIL_LAN, fakeApi, NOW, ROWS } from '../lib/fixtures.test-util';
import { dateToMs, msToDate, parseVnd } from '../lib/money';
import { fire, mount, q, qa, settle } from '../lib/mount.test-util';
import { emit } from '../lib/sse-mock.test-util';
import type { CustomerDetailDto } from '../lib/types';
import { CrmCustomer } from './CrmCustomer';
import { CrmStages } from './CrmStages';

vi.mock('@/lib/sse', () => import('../lib/sse-mock.test-util'));

const D = 86_400_000;
const now = () => NOW;
let cleanup: (() => void) | null = null;
beforeEach(() => { toasts.value = []; });
afterEach(() => { cleanup?.(); cleanup = null; });

const WITH_ORDERS: CustomerDetailDto = {
  ...DETAIL_LAN,
  hang: 'A',
  donHang: [
    { id: 'o2', amount: 14_352_000, orderedAtMs: NOW - 10 * D, dueAtMs: NOW - 3 * D, paidAtMs: null, note: '60 hộp', revision: 2, late: true },
    { id: 'o1', amount: 2_000_000, orderedAtMs: NOW - 40 * D, dueAtMs: null, paidAtMs: NOW - 39 * D, note: null, revision: 1, late: false },
  ],
  diem: { ease: 8, revenue: 10, onTime: 6, referral: 0, total: 6.4, rank: 'A', missing: [] },
};
const open = async (detail: CustomerDetailDto = DETAIL_LAN, over = {}) => {
  const api = fakeApi({ customer: vi.fn(async () => detail), ...over });
  const m = await mount(<CrmCustomer api={api} id="lan" now={now} />);
  cleanup = m.unmount;
  return { ...m, api };
};
const set = async (el: HTMLInputElement | HTMLSelectElement, v: string, ev = 'input') => { el.value = v; await fire(el, ev); };

describe('money and dates in the order form', () => {
  it('reads whole đồng only, and keeps the calendar day in Vietnam time', () => {
    expect(parseVnd('14.352.000')).toBe(14_352_000);
    expect(parseVnd(' 1 500 000đ ')).toBe(1_500_000);
    for (const bad of ['1,5', '1.5tr', '-3', '', 'abc']) expect(parseVnd(bad)).toBeNull();
    expect(msToDate(dateToMs('2026-11-30'))).toBe('2026-11-30');
    expect(dateToMs('30/11/2026')).toBeNull();
  });
});

describe('Hồ sơ: orders, rank, conflict', () => {
  it('records an order typed by the owner; a bad amount is refused before any call', async () => {
    const { host, api } = await open();
    expect(q(host, '[data-testid="crm-orders-empty"]')).not.toBeNull();
    await fire(q(host, '[data-testid="crm-order-new"]')!, 'click');
    await set(q<HTMLInputElement>(host, '[data-testid="crm-order-amount"]')!, '1,5tr');
    await fire(q(host, '[data-testid="crm-order-form"]')!, 'submit');
    expect(q(host, '[data-testid="crm-order-form"] [role="alert"]')!.textContent).toContain('Số tiền là số nguyên');
    expect(api.addOrder).not.toHaveBeenCalled();

    await set(q<HTMLInputElement>(host, '[data-testid="crm-order-amount"]')!, '14.352.000');
    await set(q<HTMLInputElement>(host, '[data-testid="crm-order-due"]')!, '2026-11-30');
    await fire(q(host, '[data-testid="crm-order-form"]')!, 'submit');
    await settle();
    expect(api.addOrder).toHaveBeenCalledWith('lan', { amount: 14_352_000, orderedAtMs: dateToMs(msToDate(NOW)), dueAtMs: dateToMs('2026-11-30'), paidAtMs: null, note: null });
    expect(api.customer).toHaveBeenCalledTimes(2); // reloaded: the rank may have changed
  });

  it('lists orders with late payment marked, edits and deletes with the order\'s revision', async () => {
    const { host, api } = await open(WITH_ORDERS);
    const orders = qa(host, '[data-testid="crm-order"]');
    expect(orders[0]!.textContent).toContain('14.352.000đ');
    expect(orders[0]!.textContent).toContain('trễ hạn');
    expect(orders[1]!.textContent).not.toContain('trễ hạn');
    expect(q(host, '[data-testid="crm-orders"]')!.textContent).toContain('Tổng 2 đơn · 16.352.000đ');
    expect(q(host, '[data-testid="crm-props"]')!.textContent).toContain('16.352.000đ');
    expect(q(host, '[data-testid="crm-rank"]')!.textContent).toContain('Hạng A · 6,4/10');

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await fire(qa(orders[0]!, 'button').find((b) => b.textContent === 'Xoá')!, 'click');
    await settle();
    expect(api.deleteOrder).toHaveBeenCalledWith('o2', 2);
    confirm.mockRestore();

    await fire(qa(q(host, '[data-testid="crm-orders"]')!, 'button').find((b) => b.textContent === 'Sửa')!, 'click');
    await set(q<HTMLInputElement>(host, '[data-testid="crm-order-amount"]')!, '15.000.000');
    await fire(q(host, '[data-testid="crm-order-form"]')!, 'submit');
    await settle();
    expect(api.updateOrder).toHaveBeenCalledWith('o2', 2, expect.objectContaining({ amount: 15_000_000, paidAtMs: null, note: '60 hộp' }));
  });

  it('the owner rates "dễ phục vụ"; a buyer without the rating is told what is missing', async () => {
    const missing = { ...WITH_ORDERS, hang: null, diem: { ...WITH_ORDERS.diem, ease: null, total: null, rank: null, missing: ['ease'] } };
    const { host, api } = await open(missing);
    expect(q(host, '[data-testid="crm-rank"]')!.textContent).toContain('Thiếu 1 tiêu chí');
    await set(q<HTMLSelectElement>(host, '[data-testid="crm-ease"]')!, '7', 'change');
    await settle();
    expect(api.setEase).toHaveBeenCalledWith('lan', 7);
  });

  it('a customer who has not bought shows how many of group A\'s traits they share', async () => {
    const { host } = await open({ ...DETAIL_LAN, giongNhomA: { matched: 2, of: 3 } });
    expect(q(host, '[data-testid="crm-lookalike-score"]')!.textContent).toContain('2/3');
  });

  it('a giai_doan conflict is shown with both values and the owner picks a side', async () => {
    const conflicted = { ...DETAIL_LAN, xungDot: true, xungDotGiaiDoan: [{ id: 7, field: 'giai_doan', noteValue: 'mat', appValue: 'da-chot', baseValue: 'dat-coc', notePath: 'khach-hang/lan.md', atMs: NOW }] };
    const { host, api } = await open(conflicted);
    const banner = q(host, '[data-testid="crm-conflict"]')!;
    expect(banner.textContent).toContain('App: Đã chốt');
    expect(banner.textContent).toContain('Ghi chú: Mất');
    expect(banner.textContent).toContain('lúc đó là Đặt cọc');
    await fire(q(host, '[data-testid="crm-conflict-note"]')!, 'click');
    await settle();
    expect(api.resolveConflict).toHaveBeenCalledWith(7, 'note');
  });

  it('reloads when crm says customers changed (a stage edited in Obsidian)', async () => {
    const { api } = await open();
    emit({ type: 'custom', name: 'crm:customers.changed', payload: {} });
    await settle();
    expect(api.customer).toHaveBeenCalledTimes(2);
  });
});

describe('Giai đoạn: note edits and conflicts', () => {
  it('a board reload follows crm\'s event, so a giai_doan changed in Obsidian moves the card', async () => {
    let rows = ROWS.map((r) => ({ ...r }));
    const api = fakeApi({ customers: vi.fn(async () => rows) });
    const m = await mount(<CrmStages api={api} now={now} />);
    cleanup = m.unmount;
    expect(q(m.host, '[data-testid="crm-col-won"]')!.textContent).not.toContain('Chị Lan');
    rows = rows.map((r) => (r.id === 'lan' ? { ...r, giaiDoan: 'won', giaiDoanGhiChu: 'da-chot' } : r));
    emit({ type: 'custom', name: 'crm:customers.changed', payload: { imported: ['lan'] } });
    await settle();
    expect(q(m.host, '[data-testid="crm-col-won"]')!.textContent).toContain('Chị Lan');
  });

  it('lists open conflicts with a badge on the card, and settles one', async () => {
    const api = fakeApi({
      customers: vi.fn(async () => ROWS.map((r) => (r.id === 'lan' ? { ...r, xungDot: true } : r))),
      conflicts: vi.fn(async () => [{ id: 3, field: 'giai_doan', noteValue: 'mat', appValue: 'dang-tu-van', baseValue: 'moi', notePath: 'khach-hang/lan.md', atMs: NOW, customerId: 'lan', ten: 'Chị Lan' }]),
    });
    const m = await mount(<CrmStages api={api} now={now} />);
    cleanup = m.unmount;
    const row = q(m.host, '[data-testid="crm-conflict-row"]')!;
    expect(row.textContent).toContain('App: Đang tư vấn');
    expect(row.textContent).toContain('Ghi chú: Mất');
    expect(qa(m.host, '[data-testid="crm-card-conflict"]')).toHaveLength(1);
    await fire(qa(row, 'button').find((b) => b.textContent === 'Giữ của app')!, 'click');
    await settle();
    expect(api.resolveConflict).toHaveBeenCalledWith(3, 'app');
    expect(api.conflicts).toHaveBeenCalledTimes(2);
  });
});
