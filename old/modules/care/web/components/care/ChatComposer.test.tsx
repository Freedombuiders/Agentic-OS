import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CareAccountDto } from '@modules/care/web/lib/care/dto';
import { conv } from '@modules/care/web/lib/care/fixtures.test-util';
import { checkLocalFile } from '@modules/care/web/lib/care/upload';
import { ChatComposer } from './ChatComposer';

const host = document.createElement('div');
document.body.append(host);
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const settle = async () => {
  for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

const account = (attachments: boolean): CareAccountDto =>
  ({
    id: 'a1', channel: 'zalo', connectorKind: 'zalo-zca', nativeAccountId: 'n', label: 'Shop', desiredState: 'active', healthStatus: 'healthy',
    syncEnabled: true, sendEnabled: true, aiEnabled: true, writeOwner: 'core', ownerEpoch: 1,
    delivery: { replyVia: 'core', attachments, sendQuota: null },
  }) as unknown as CareAccountDto;

let calls: Array<{ url: string; init: RequestInit }> = [];
beforeEach(() => {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/outbox/media')) {
      const file = (init.body as FormData).get('file') as File;
      if (file.name.endsWith('.gif')) return new Response(JSON.stringify({ code: 'UNSUPPORTED_CAPABILITY', message: 'x', details: { reason: 'FILE_TYPE' } }), { status: 422 });
      return new Response(JSON.stringify({ mediaId: 'om_abc123def456', name: file.name, kind: 'image', mime: 'image/png', size: file.size, sha256: 'f'.repeat(64) }), { status: 201 });
    }
    if (url.includes('/replies')) {
      return new Response(JSON.stringify({ intentId: 'i1', duplicate: false, intent: { id: 'i1', status: 'pending', conversationId: 'c-att', accountId: 'a1' } }), { status: 202 });
    }
    return new Response('{}', { status: 200 });
  }));
});
afterEach(() => {
  act(() => render(null, host));
  vi.unstubAllGlobals();
});

function show(attachments: boolean, id = 'c-att') {
  act(() =>
    render(
      <ChatComposer conversation={conv({ id })} messages={[]} replyEnabled={true} account={account(attachments)} canned={[]} tab="reply" onTab={() => undefined} onAccepted={() => undefined} />,
      host,
    ),
  );
}

function pick(files: File[]) {
  const input = q('care-attach-input') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  act(() => { input.dispatchEvent(new Event('change', { bubbles: true })); });
}

describe('attaching files in the chat composer', () => {
  it('shows the paperclip only when the account can send files', () => {
    show(false, 'c-none');
    expect(q('care-attach-button')).toBeNull();
    show(true, 'c-yes');
    expect(q('care-attach-button')?.getAttribute('aria-label')).toBe('Đính kèm ảnh hoặc tệp');
  });

  it('uploads the picked photo, shows it as a chip, and sends it with an empty text', async () => {
    show(true, 'c-send');
    pick([new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'anh.png', { type: 'image/png' })]);
    await settle();
    expect(calls[0].url).toBe('/api/m/care/outbox/media');
    expect((calls[0].init.body as FormData).get('conversationId')).toBe('c-send');
    expect(q('care-attach-chip')?.textContent).toContain('anh.png');
    expect((q('care-send') as HTMLButtonElement).disabled).toBe(false);

    act(() => { (q('care-send') as HTMLButtonElement).click(); });
    await settle();
    const replyCall = calls.find((c) => c.url.includes('/conversations/c-send/replies'))!;
    expect(JSON.parse(String(replyCall.init.body))).toMatchObject({ text: '', attachments: [{ mediaId: 'om_abc123def456' }] });
  });

  it('says why a file was refused, in Vietnamese', async () => {
    show(true, 'c-bad');
    pick([new File([new Uint8Array([1])], 'x.gif', { type: '' })]);
    await settle();
    expect(q('care-attach-error')?.textContent).toBe('Không tải được x.gif: chỉ gửi được ảnh JPG, PNG, WebP hoặc tệp PDF');
    expect(q('care-attach-chip')).toBeNull();
  });

  it('checks type and size locally before uploading', () => {
    expect(checkLocalFile({ type: 'image/gif', size: 10 })).toBe('FILE_TYPE');
    expect(checkLocalFile({ type: 'image/png', size: 11 * 1024 * 1024 })).toBe('FILE_TOO_LARGE');
    expect(checkLocalFile({ type: 'application/pdf', size: 11 * 1024 * 1024 })).toBeNull();
    expect(checkLocalFile({ type: '', size: 0 })).toBe('FILE_EMPTY');
    expect(checkLocalFile({ type: '', size: 100 })).toBeNull(); // unknown browser type: the server decides
  });
});
