// Đồ thị against the mock API: the three highlight modes change which dots are lit (read through the table that
// mirrors the canvas for screen readers).
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { Router } from 'wouter-preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GraphPage from './GraphPage';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function until(el: HTMLElement, ok: () => boolean) {
  for (let i = 0; i < 40 && !ok(); i++) await act(() => wait(50));
  expect(ok()).toBe(true);
}

const litRows = (el: HTMLElement) =>
  [...el.querySelectorAll('tbody tr[data-lit="true"] th')].map((th) => th.textContent).sort();

describe('GraphPage', () => {
  let el: HTMLDivElement;
  beforeEach(() => {
    sessionStorage.setItem('aios.mock', '1');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    history.replaceState(null, '', '/brain/graph');
    el = document.createElement('div');
    document.body.appendChild(el);
  });
  afterEach(() => {
    render(null, el);
    el.remove();
    vi.restoreAllMocks();
  });

  it('switching the mode changes the set of lit dots', async () => {
    await act(() => render(<Router><GraphPage /></Router>, el));
    await until(el, () => /\d+ ghi chú · \d+ liên kết/.test(el.textContent ?? ''));
    expect(el.textContent).toMatch(/5 ghi chú · 3 liên kết · Tri thức chung/);

    const summary = el.querySelector('details.bg-table summary') as HTMLElement;
    await act(async () => {
      (summary.parentElement as HTMLDetailsElement).open = true;
      summary.parentElement!.dispatchEvent(new Event('toggle'));
    });
    await until(el, () => el.querySelectorAll('tbody tr').length === 5);
    expect(litRows(el)).toHaveLength(5);

    const mode = (label: string) => [...el.querySelectorAll('.bg-modes button')].find((b) => b.textContent === label) as HTMLButtonElement;
    await act(async () => mode('AI dùng hôm nay').click());
    expect(mode('AI dùng hôm nay').getAttribute('aria-pressed')).toBe('true');
    await until(el, () => litRows(el).length === 2);
    expect(litRows(el)).toEqual(['doi-thu', 'giong-van']);
    expect(el.querySelector('[data-testid="lit-count"]')!.textContent).toMatch(/2 ghi chú được bot đọc hôm nay/);

    await act(async () => mode('Còn thiếu').click());
    await until(el, () => litRows(el).length === 1);
    expect(litRows(el)).toEqual(['doi-thu']);

    await act(async () => mode('Tất cả').click());
    await until(el, () => litRows(el).length === 5);
  });

  it('the search narrows the lit dots; the folder list shows each top folder', async () => {
    await act(() => render(<Router><GraphPage /></Router>, el));
    await until(el, () => !!el.querySelector('.bg-dirs'));
    expect([...el.querySelectorAll('.bg-dir-name')].map((n) => n.textContent)).toEqual(['Ghi chú gốc', 'Thuong-hieu/', 'Nghien-cuu/', 'Y-tuong/', 'Chưa liên kết']);
    const input = el.querySelector('input[type="search"]') as HTMLInputElement;
    await act(async () => {
      input.value = 'giọng';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await until(el, () => /1 ghi chú khớp/.test(el.textContent ?? ''));
    expect(el.querySelector('[data-testid="lit-count"]')!.textContent).toMatch(/1 chấm sáng/);
  });
});
