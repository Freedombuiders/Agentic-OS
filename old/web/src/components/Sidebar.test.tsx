import { render } from 'preact';
import { act } from 'preact/test-utils';
import { Router } from 'wouter-preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bundledModules, moduleInfos } from '@/module-host/host';
import type { NavGroup } from '@/module-host/contracts';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Sidebar } from './Sidebar';

const store = new Map<string, string>();
const memoryStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key), clear: () => store.clear() };
const FAKE: Record<string, { group: NavGroup; label: string }> = {
  t_care: { group: 'care', label: 'Hộp thư thử' },
  t_sales: { group: 'sales', label: 'Bán hàng thử' },
  t_studio: { group: 'studio', label: 'Studio thử' },
  t_mkt: { group: 'marketing', label: 'Đăng bài thử' },
  t_brain: { group: 'brain', label: 'Tệp thử' },
  t_fin: { group: 'finance', label: 'Sổ thử' },
};
function setEnabled(ids: string[]) {
  moduleInfos.value = Object.keys(FAKE).map((id) => ({
    manifest: { id, name: id, description: '', version: '0.1.0', category: FAKE[id]!.group, tables: [] },
    state: { id, enabled: ids.includes(id), version: '0.1.0', installedAt: null, settings: {} },
    requirements: [], ready: true, hasServer: true, hasWeb: true, agentTemplates: [],
  })) as never;
}
function MobileTrigger() {
  const { setOpenMobile } = useSidebar();
  return <Button aria-label="Mở menu thử" onClick={() => setOpenMobile(true)}>Menu</Button>;
}
const mounted: HTMLElement[] = [];
async function mount(path = '/', mobile = false, collapsed = false) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: mobile ? 390 : 1440 });
  history.replaceState(null, '', path);
  const element = document.createElement('div');
  document.body.appendChild(element);
  mounted.push(element);
  await act(() => render(<Router><SidebarProvider defaultOpen={!collapsed}><MobileTrigger /><Sidebar /></SidebarProvider></Router>, element));
  if (mobile) await act(() => element.querySelector<HTMLButtonElement>('[aria-label="Mở menu thử"]')!.click());
  return document.body;
}
const captions = (element: HTMLElement) => [...element.querySelectorAll('.shell-nav-caption')].map((caption) => caption.textContent);
const labels = (element: HTMLElement) => [...element.querySelectorAll('[data-slot="sidebar-menu-button"]')].map((item) => item.textContent);
const toggle = (element: HTMLElement, id: string) => element.querySelector<HTMLButtonElement>(`[aria-controls="snav-group-${id}"]`)!;

describe('Sidebar', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage);
    store.clear();
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
    for (const [id, item] of Object.entries(FAKE)) bundledModules[id] = { id, nav: [{ group: item.group, label: item.label, path: `/m/${id}` }] };
    setEnabled([]);
  });
  afterEach(async () => {
    for (const element of mounted.splice(0)) await act(() => render(null, element));
    document.body.innerHTML = '';
    for (const id of Object.keys(FAKE)) delete bundledModules[id];
    moduleInfos.value = [];
    vi.unstubAllGlobals();
  });

  it('prioritizes daily work and GenBot, keeping secondary pages collapsed and searchable', async () => {
    const element = await mount();
    expect(captions(element)).toEqual(['TRI THỨC', 'KHÔNG GIAN LÀM VIỆC']);
    expect(labels(element)).toEqual(['Hôm nay', 'Trò chuyện', 'Công việc', 'Lịch định kỳ', 'Second Brain', 'Đội AI · Bot', 'Kết nối', 'Cài đặt', 'Nâng cao']);
    expect(element.querySelector('a[href="/bots"]')).not.toBeNull();
    expect(element.querySelector('a[href="/voice"]')).toBeNull();
    for (const removed of ['/agents', '/skills', '/teams', '/modules']) expect(element.querySelector(`a[href="${removed}"]`)).toBeNull();
    await act(() => toggle(element, 'advanced').click());
    expect(element.querySelector('a[href="/voice"]')?.textContent).toContain('Sắp có');
    expect(element.querySelector('a[href="/audit"]')).not.toBeNull();
  });

  it('keeps care pages contextual while sales and marketing stay discoverable', async () => {
    setEnabled(['t_care', 't_sales', 't_studio', 't_mkt', 't_fin']);
    const element = await mount();
    expect(captions(element)).toEqual(['TRI THỨC', 'MARKETING', 'SALE', 'KHÔNG GIAN LÀM VIỆC']);
    expect(element.textContent).toContain('Chăm sóc khách hàng');
    expect(element.textContent).not.toContain('Hộp thư thử');
    expect(element.textContent).toContain('Bán hàng thử');
    expect(element.textContent).toContain('Studio thử');
    expect(element.textContent).toContain('Đăng bài thử');
    expect(element.textContent).not.toContain('Sổ thử');
    await act(() => toggle(element, 'care').click());
    expect(element.querySelector('#snav-group-care')!.textContent).toContain('Hộp thư thử');
    expect(element.querySelector('#snav-group-care')!.textContent).not.toContain('Bán hàng thử');
    await act(() => toggle(element, 'care').click());
    expect(element.querySelector('#snav-group-care')).toBeNull();
    expect(element.textContent).toContain('Bán hàng thử');
    await act(() => toggle(element, 'more').click());
    expect(element.textContent).toContain('Sổ thử');
  });

  it('automatically opens the active care area and persists a manual collapse', async () => {
    setEnabled(['t_care']);
    const element = await mount('/m/t_care');
    expect(element.querySelector('[aria-current="page"]')?.textContent).toContain('Hộp thư thử');
    expect(toggle(element, 'care').getAttribute('aria-expanded')).toBe('true');
    await act(() => toggle(element, 'care').click());
    expect(toggle(element, 'care').getAttribute('aria-expanded')).toBe('false');
    expect(JSON.parse(store.get('aios.nav.open')!).care).toBe(false);
  });

  it('adds and drops enabled module entries live without a reload', async () => {
    const element = await mount();
    expect(element.textContent).not.toContain('Chăm sóc khách hàng');
    await act(() => setEnabled(['t_care']));
    expect(element.textContent).toContain('Chăm sóc khách hàng');
    await act(() => toggle(element, 'care').click());
    expect(element.textContent).toContain('Hộp thư thử');
    await act(() => setEnabled([]));
    expect(element.textContent).not.toContain('Hộp thư thử');
    expect(captions(element)).not.toContain('SALE');
  });

  it('reveals secondary routes and gives nested Brain paths exactly one owner', async () => {
    const element = await mount('/brain/graph');
    const current = [...element.querySelectorAll('[aria-current="page"]')];
    expect(current).toHaveLength(1);
    expect(current[0]!.textContent).toContain('Đồ thị');
    expect(toggle(element, 'knowledge').getAttribute('aria-expanded')).toBe('true');
  });

  it('expands the icon rail before opening a navigation group', async () => {
    const element = await mount('/', false, true);
    expect(element.querySelector('[data-collapsible="icon"]')).not.toBeNull();
    await act(() => toggle(element, 'advanced').click());
    expect(element.querySelector('[data-collapsible="icon"]')).toBeNull();
    expect(element.querySelector('a[href="/memory"]')).not.toBeNull();
  });

  it('opens an accessible mobile Sheet and closes it when following a route', async () => {
    const element = await mount('/', true);
    expect(element.querySelector('[role="dialog"]')).not.toBeNull();
    expect(element.querySelector('nav[aria-label="Điều hướng chính"]')).not.toBeNull();
    await act(() => element.querySelector<HTMLAnchorElement>('a[href="/tasks"]')!.click());
    expect(location.pathname).toBe('/tasks');
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });

  it('keeps badges polled while care is collapsed and moves the count to the child when opened', async () => {
    bundledModules.t_care!.nav![0]!.badge = vi.fn(async () => 7);
    setEnabled(['t_care']);
    const element = await mount();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(toggle(element, 'care').parentElement!.querySelector('[data-slot="sidebar-menu-badge"]')?.textContent).toBe('7');
    await act(() => toggle(element, 'care').click());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(element.querySelector('#snav-group-care [data-slot="sidebar-menu-badge"]')?.textContent).toBe('7');
  });
});
