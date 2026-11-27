import { render } from 'preact';
import { act } from 'preact/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
});
import { PhoneSettings } from './PhoneSettings';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean) {
  for (let i = 0; i < 60 && !ok(); i++) await act(async () => { await wait(50); });
  expect(ok()).toBe(true);
}
const button = (root: HTMLElement, text: RegExp) => [...root.querySelectorAll('button')].find((b) => text.test(b.textContent ?? '') || text.test(b.getAttribute('aria-label') ?? '')) as HTMLButtonElement | undefined;

describe('Cài đặt › Điện thoại', () => {
  beforeEach(() => { sessionStorage.setItem('aios.mock', '1'); document.body.innerHTML = ''; });

  it('is off by default; switching on goes through the explanation screen, and off closes it again', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    await act(async () => { render(<PhoneSettings />, root); await wait(50); });
    const state = () => root.querySelector('[data-testid="phone-state"]')?.textContent ?? '';
    await until(() => /^Đang tắt/.test(state()));
    const toggle = root.querySelector('[role="switch"]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    await act(async () => { toggle.click(); });
    // nothing is switched on yet: the explanation is shown first
    expect(document.body.textContent).toMatch(/Bật kết nối điện thoại\?/);
    expect(document.body.textContent).toMatch(/127\.0\.0\.1:4382/);
    expect(document.body.textContent).toMatch(/cloudflared/);
    expect(document.body.textContent).toMatch(/không thấy dữ liệu nào/);
    expect(state()).toMatch(/^Đang tắt/);

    await act(async () => { button(document.body, /Tôi hiểu, bật lên/)!.click(); });
    await until(() => /^Đang bật/.test(state()));
    expect(root.textContent).toMatch(/quiet-river-1234\.trycloudflare\.com/);

    await act(async () => { (root.querySelector('[role="switch"]') as HTMLButtonElement).click(); });
    await until(() => /^Đang tắt/.test(state()));
  });

  it('lists paired phones and revokes one after a confirmation', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    await act(async () => { render(<PhoneSettings />, root); await wait(50); });
    await until(() => /iPhone của Lan/.test(root.textContent ?? ''));
    expect(root.textContent).toMatch(/Xem/);
    await act(async () => { button(root, /Thu hồi iPhone của Lan/)!.click(); });
    expect(document.body.textContent).toMatch(/Thu hồi iPhone của Lan\?/);
    await act(async () => { button(document.querySelector('[role="dialog"]') as HTMLElement, /^Thu hồi$/)!.click(); });
    await until(() => /Đã thu hồi/.test(root.textContent ?? ''));
  });
});
