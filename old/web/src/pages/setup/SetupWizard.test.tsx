import { render } from 'preact';
import { act } from 'preact/test-utils';
import { Router } from 'wouter-preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
});
import { startSse } from '@/lib/sse';
import SetupWizard from './SetupWizard';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (re: RegExp, root: ParentNode = document.body) => {
  for (let i = 0; i < 30 && !re.test(root.textContent ?? ''); i++) await act(() => wait(100));
  expect(root.textContent).toMatch(re);
};
const click = (el: Element | null | undefined) => act(() => { (el as HTMLElement).click(); });
const byText = (root: ParentNode, sel: string, re: RegExp) => [...root.querySelectorAll(sel)].find((n) => re.test(n.textContent ?? '')) as HTMLElement | undefined;
const type = (el: Element, value: string) => act(() => {
  (el as HTMLInputElement).value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
});

describe('first-run wizard with the mock api', () => {
  beforeEach(() => {
    sessionStorage.setItem('aios.mock', '1');
    startSse();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('step 1 needs all five answers, then makes the company brain', async () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    await act(() => render(<Router><SetupWizard /></Router>, el));
    await until(/Công ty bán gì/);
    const create = byText(el, 'button', /Tạo brain công ty/) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    const fields = [...el.querySelectorAll('input.field, textarea.field')];
    expect(fields).toHaveLength(6);
    await type(fields[0]!, 'Gốm Đỏ');
    for (const f of fields.slice(1)) await type(f, 'trả lời');
    expect(create.disabled).toBe(false);
    await click(create);
    // moves on to step 2; step 1 shows what it made when opened again
    await until(/Kiểm tra bằng doctor/);
    await click(byText(el, 'nav button', /Brain cho công ty đầu tiên/));
    await until(/Đã có brain Gốm Đỏ/);
  });

  it('Zalo is installed only after the owner ticks the AGPL and nick-ban notice', async () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    await act(() => render(<Router><SetupWizard /></Router>, el));
    await until(/Zalo và quét QR/);
    await click(byText(el, 'nav button', /Zalo và quét QR/));
    await until(/AGPL-3\.0-only[\s\S]*không chính thức/);
    const install = byText(el, 'button', /Đồng ý và cài Zalo/) as HTMLButtonElement;
    expect(install.disabled).toBe(true);
    await click(el.querySelector('input[type="checkbox"]'));
    expect(install.disabled).toBe(false);
  });

  it('every step can be skipped', async () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    await act(() => render(<Router><SetupWizard /></Router>, el));
    await until(/Nối Composio/);
    await click(byText(el, 'nav button', /Nối Composio/));
    await until(/Project API key/);
    await click(byText(el, 'button', /Bỏ qua bước này/));
    await until(/Đã bỏ qua\. Làm lại lúc nào cũng được/);
  });
});
