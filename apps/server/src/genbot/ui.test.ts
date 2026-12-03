import { describe, expect, it } from 'vitest';
import { ensureEmbedOrigin, pageOrigin } from './ui.js';

describe('pageOrigin', () => {
  it('lấy origin loopback có cổng từ Origin hoặc Referer', () => {
    expect(pageOrigin(undefined, 'http://localhost:5273/genbot?bot=1')).toBe('http://localhost:5273');
    expect(pageOrigin('http://127.0.0.1:4480', 'http://localhost:5273/x')).toBe('http://127.0.0.1:4480');
  });
  it('bỏ qua địa chỉ ngoài máy, https hay thiếu cổng', () => {
    expect(pageOrigin('https://evil.example', 'http://evil.example:5273/')).toBeNull();
    expect(pageOrigin(undefined, 'http://localhost/')).toBeNull();
    expect(pageOrigin(undefined, undefined)).toBeNull();
  });
});

function fakeGenbot(initial: { origins: string[]; fixed?: boolean; canChange?: boolean }) {
  const state = { enabled: true, origins: [...initial.origins], fixed: initial.fixed ?? false, canChange: initial.canChange ?? true };
  const puts: unknown[] = [];
  const f = (async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { origins: string[] };
      puts.push(body);
      state.origins = body.origins;
      return new Response(JSON.stringify(state), { status: 200 });
    }
    return new Response(JSON.stringify(state), { status: 200 });
  }) as typeof fetch;
  return { f, state, puts };
}

describe('ensureEmbedOrigin', () => {
  it('thêm origin còn thiếu, giữ các origin cũ', async () => {
    const g = fakeGenbot({ origins: ['http://127.0.0.1:5273'] });
    expect(await ensureEmbedOrigin('http://127.0.0.1:8799', 'http://localhost:5273', g.f)).toBe('ok');
    expect(g.state.origins).toEqual(['http://127.0.0.1:5273', 'http://localhost:5273']);
  });
  it('không gọi PUT khi đã có', async () => {
    const g = fakeGenbot({ origins: ['http://localhost:5273'] });
    expect(await ensureEmbedOrigin('http://127.0.0.1:8799', 'http://localhost:5273', g.f)).toBe('ok');
    expect(g.puts).toHaveLength(0);
  });
  it('báo fixed khi danh sách bị khoá lúc khởi động', async () => {
    const g = fakeGenbot({ origins: [], fixed: true });
    expect(await ensureEmbedOrigin('http://127.0.0.1:8799', 'http://localhost:5273', g.f)).toBe('fixed');
    expect(g.puts).toHaveLength(0);
  });
  it('báo error khi GenBot không chạy', async () => {
    const f = (async () => { throw new Error('down'); }) as typeof fetch;
    expect(await ensureEmbedOrigin('http://127.0.0.1:8799', 'http://localhost:5273', f)).toBe('error');
  });
});

describe('sameHostAs', () => {
  it('đổi tên máy GenBot theo trang AIOS, giữ cổng', async () => {
    const { sameHostAs } = await import('./ui.js');
    expect(sameHostAs('http://127.0.0.1:8799', 'http://localhost:5273')).toBe('http://localhost:8799');
    expect(sameHostAs('http://127.0.0.1:8799', 'http://127.0.0.1:5273')).toBe('http://127.0.0.1:8799');
    expect(sameHostAs('http://127.0.0.1:8799', null)).toBe('http://127.0.0.1:8799');
  });
});
