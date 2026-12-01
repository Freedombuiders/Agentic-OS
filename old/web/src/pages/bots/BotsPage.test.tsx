// Đội AI · Bot screen (/bots): embedded GenBot workspace only (no separate Cấu hình bot or Thêm bot GenBot UI).
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  frame: vi.fn(),
  openApp: vi.fn(),
}));
const pushToast = vi.hoisted(() => vi.fn());

vi.mock('@/lib/genbot', async (orig) => ({ ...(await orig<typeof import('@/lib/genbot')>()), genbotApi: api }));
vi.mock('@/lib/toasts', () => ({ pushToast }));

import BotsPage from './BotsPage';

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });

async function mount(url = '/bots') {
  history.replaceState(null, '', url);
  const el = document.createElement('div');
  document.body.appendChild(el);
  await act(() => render(<BotsPage />, el));
  await flush();
  return el;
}

const buttons = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim().includes(text));
const button = (root: ParentNode, text: string) => {
  const b = buttons(root, text)[0];
  if (!b) throw new Error(`no button "${text}"`);
  return b as HTMLButtonElement;
};
const click = async (b: HTMLElement) => { await act(() => { b.click(); }); await flush(); };

describe('Đội AI · Bot screen (embedded GenBot)', () => {
  beforeEach(() => {
    api.frame.mockReset();
    api.openApp.mockReset();
    api.frame.mockResolvedValue({ url: 'http://127.0.0.1:8798', directUrl: 'http://127.0.0.1:8799', running: true, external: false });
    api.openApp.mockResolvedValue({ ok: true });
    pushToast.mockClear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('embeds GenBot directly with no Cấu hình bot tab or Thêm bot GenBot button', async () => {
    const el = await mount('/bots');
    const iframe = el.querySelector('iframe[title="GenBot"]') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    expect(iframe.getAttribute('src')).toBe('http://127.0.0.1:8798');
    expect(buttons(el, 'Cấu hình bot')).toHaveLength(0);
    expect(buttons(el, 'Thêm bot GenBot')).toHaveLength(0);
    expect(el.querySelector('[role="status"]')?.getAttribute('data-state')).toBe('waiting');
    await act(() => { iframe.dispatchEvent(new Event('load')); });
    expect(el.querySelector('[role="status"]')?.getAttribute('data-state')).toBe('ready');
  });

  it('ignores ?tab=manage and stays on the embedded GenBot screen', async () => {
    const el = await mount('/bots?tab=manage');
    expect(el.querySelector('iframe[title="GenBot"]')).not.toBeNull();
    expect(buttons(el, 'Cấu hình bot')).toHaveLength(0);
    expect(buttons(el, 'Thêm bot GenBot')).toHaveLength(0);
  });

  it('shows offline actions when GenBot is not running and allows launching or force-loading the iframe', async () => {
    api.frame.mockResolvedValue({ url: 'http://127.0.0.1:8798', directUrl: 'http://127.0.0.1:8799', running: false, external: false, message: 'Chưa thấy GenBot đang chạy.' });
    const el = await mount('/bots');
    expect(el.querySelector('[data-testid="genbot-offline"]')!.textContent).toContain('Chưa thấy GenBot');
    expect(el.querySelector('iframe')).toBeNull();
    expect(buttons(el, 'Cấu hình bot')).toHaveLength(0);
    await click(button(el, 'Mở app GenBot'));
    expect(api.openApp).toHaveBeenCalledTimes(1);
    await click(button(el, 'Vẫn tải khung'));
    expect(el.querySelector('iframe[title="GenBot"]')?.getAttribute('src')).toBe('http://127.0.0.1:8798');
  });
});
