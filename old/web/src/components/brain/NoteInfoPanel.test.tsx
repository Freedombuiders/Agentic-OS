// Files screen, right column, against the mock API: bots, write permission, backlinks, and undo from the history.
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiPut } from '@/lib/api';
import { NoteInfoPanel } from './NoteInfoPanel';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean) {
  for (let i = 0; i < 40 && !ok(); i++) await act(() => wait(50));
  expect(ok()).toBe(true);
}
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === label) as HTMLButtonElement | undefined;

describe('NoteInfoPanel', () => {
  let el: HTMLDivElement;
  beforeEach(() => {
    sessionStorage.setItem('aios.mock', '1');
    el = document.createElement('div');
    document.body.appendChild(el);
  });
  afterEach(() => {
    render(null, el);
    el.remove();
    vi.restoreAllMocks();
  });

  it('shows which bots read the note, who may write it, and the notes linking here', async () => {
    const nav = vi.fn();
    await act(() => render(<NoteInfoPanel folder="ban-hang" path="bang-gia.md" onNavigate={nav} onReverted={() => {}} />, el));
    await until(() => /Bot nào đang dùng/.test(el.textContent ?? ''));
    expect(el.textContent).toMatch(/Sales A[\s\S]*Được đọc · hôm nay đọc 7 lần/);
    expect(el.textContent).toMatch(/Chỉ bạn[\s\S]*Bot không được sửa ghi chú này/);
    const back = [...el.querySelectorAll('.ni-link')].map((b) => b.textContent);
    expect(back).toEqual(['hoi-dap.md']);
    await act(async () => (el.querySelector('.ni-link') as HTMLButtonElement).click());
    expect(nav).toHaveBeenCalledWith('hoi-dap.md');
    // the creation of the note cannot be undone
    expect(button('Hoàn tác')).toBeUndefined();
  });

  it('undoing a change from the history puts the content back', async () => {
    const before = (await apiGet<{ content: string }>('/brain/file?folder=ban-hang&path=hoi-dap.md')).content;
    await apiPut('/brain/file', { folder: 'ban-hang', path: 'hoi-dap.md', content: '# Hỏi đáp\n\nĐã sửa.\n' });
    const reverted = vi.fn();
    await act(() => render(<NoteInfoPanel folder="ban-hang" path="hoi-dap.md" onNavigate={() => {}} onReverted={reverted} />, el));
    await until(() => !!button('Hoàn tác'));
    expect(el.textContent).toMatch(/Khách hỏi mà ghi chú này chưa có/);
    await act(async () => button('Hoàn tác')!.click());
    await until(() => /Hoàn tác thay đổi này\?/.test(document.body.textContent ?? ''));
    const confirm = [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Hoàn tác').pop()!;
    await act(async () => confirm.click());
    await until(() => reverted.mock.calls.length === 1);
    expect((await apiGet<{ content: string }>('/brain/file?folder=ban-hang&path=hoi-dap.md')).content).toBe(before);
  });
});
