import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetGate, sendToBot } from './client.js';

const base = { baseUrl: 'http://127.0.0.1:8800', botId: 'b1', key: 'sekret', message: 'xin chào' };
const json = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe('sendToBot', () => {
  beforeEach(resetGate);

  it('gửi đúng URL, Bearer, redirect manual và trả reply', async () => {
    const f = json(200, { reply: 'chào bạn', thread: 't1' });
    const r = await sendToBot({ ...base, fetch: f as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, reply: 'chào bạn', thread: 't1' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8800/hooks/api/bots/b1/messages');
    expect(init.redirect).toBe('manual');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer sekret');
  });

  it('cắt tin ở 20.000 ký tự', async () => {
    const f = json(200, { reply: 'ok' });
    await sendToBot({ ...base, message: 'a'.repeat(25_000), fetch: f as unknown as typeof fetch });
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string).message).toHaveLength(20_000);
  });

  it('http:// ra ngoài máy bị từ chối, không gọi fetch', async () => {
    const f = json(200, {});
    const r = await sendToBot({ ...base, baseUrl: 'http://example.com', fetch: f as unknown as typeof fetch });
    expect(r.ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('map 401, 403 và lỗi kết nối sang tiếng Việt', async () => {
    const r401 = await sendToBot({ ...base, fetch: json(401, {}) as unknown as typeof fetch });
    expect(r401).toMatchObject({ ok: false, status: 401 });
    expect((r401 as { error: string }).error).toContain('Khoá Bot API sai');
    const r403 = await sendToBot({ ...base, fetch: json(403, {}) as unknown as typeof fetch });
    expect((r403 as { error: string }).error).toContain('Bot API đang tắt');
    const down = await sendToBot({ ...base, fetch: vi.fn(async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch });
    expect((down as { error: string }).error).toContain('Không kết nối được GenBot');
  });

  it('không theo chuyển hướng', async () => {
    const r = await sendToBot({ ...base, fetch: vi.fn(async () => new Response(null, { status: 302 })) as unknown as typeof fetch });
    expect(r).toMatchObject({ ok: false, status: 302 });
  });

  it('chặn lượt thứ 11 trong một phút', async () => {
    const f = json(200, { reply: 'ok' });
    for (let i = 0; i < 10; i++) expect((await sendToBot({ ...base, fetch: f as unknown as typeof fetch, now: () => 1000 })).ok).toBe(true);
    const r = await sendToBot({ ...base, fetch: f as unknown as typeof fetch, now: () => 2000 });
    expect(r).toMatchObject({ ok: false, status: 429 });
    expect(f).toHaveBeenCalledTimes(10);
  });
});
