import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { reindex } from './index.js';
import { addBot, makeKit, type Kit } from './testkit.js';
import { getBrainState } from './state.js';

let kit: Kit;
let app: { request: (url: string, init?: RequestInit) => Response | Promise<Response> };
beforeEach(async () => {
  kit = makeKit();
  // Không có socket trong test: đánh dấu yêu cầu là từ máy này (loopback, Host loopback) để qua cổng đăng nhập.
  const real = await createApp({ ctx: kit.ctx, auth: { peerAddress: () => '127.0.0.1' } });
  app = { request: (url, init) => real.request(url, { ...init, headers: { host: '127.0.0.1:4480', ...(init?.headers as Record<string, string> | undefined) } }) };
  kit.write('a.md', '# A\n\nđại lý [[b]]');
  kit.write('b.md', '# B\n\nxin chào');
  await reindex(kit.ctx);
});
afterEach(async () => await kit.cleanup());

const j = (method: string, url: string, body?: unknown) =>
  app.request(`/api/brain${url}`, { method, ...(body !== undefined ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });

describe('/api/brain', () => {
  it('file: đọc, lưu, 409 khi lệch, 400 khi thiếu expectHash, 404 khi không có', async () => {
    const f = (await (await j('GET', '/file?folder=chinh&path=a.md')).json()) as { hash: string; content: string };
    expect(f.content).toContain('đại lý');
    expect((await j('PUT', '/file', { folder: 'chinh', path: 'a.md', content: 'x' })).status).toBe(400);
    const ok = await j('PUT', '/file', { folder: 'chinh', path: 'a.md', content: '# A\n\nmới', expectHash: f.hash });
    expect(ok.status).toBe(200);
    const stale = await j('PUT', '/file', { folder: 'chinh', path: 'a.md', content: 'y', expectHash: f.hash });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: expect.stringContaining('sửa ở nơi khác') });
    expect((await j('GET', '/file?folder=chinh&path=none.md')).status).toBe(404);
    expect((await j('GET', '/file?folder=chinh&path=../x.md')).status).toBe(400);
    expect((await j('PUT', '/file', { folder: 'chinh', path: 'm.md', content: 'tao moi' })).status).toBe(200);
    expect((await j('PUT', '/file', { folder: 'chinh', path: 'm.md' })).status).toBe(400);
  });

  it('tree, search, graph, reindex', async () => {
    expect(((await (await j('GET', '/tree?folder=chinh')).json()) as { items: unknown[] }).items).toHaveLength(2);
    const s = (await (await j('GET', '/search?q=dai%20ly&folders=chinh&limit=3')).json()) as { items: { path: string }[] };
    expect(s.items[0]!.path).toBe('a.md');
    expect((await j('GET', '/search')).status).toBe(400);
    const g = (await (await j('GET', '/graph?folder=chinh')).json()) as { edges: unknown[]; truncated: boolean };
    expect(g.edges).toEqual([{ from: 'a.md', to: 'b.md' }]);
    expect((await j('GET', '/graph?folder=khong')).status).toBe(404);
    kit.write('c.md', '# C');
    expect(await (await j('POST', '/reindex', { folderId: 'chinh' })).json()).toEqual({ indexed: 1, removed: 0 });
    expect(await (await j('POST', '/reindex')).json()).toEqual({ indexed: 0, removed: 0 });
  });

  it('folders: CRUD, trùng 409, dirs', async () => {
    const list = (await (await j('GET', '/folders')).json()) as { items: { id: string; exists: boolean; docs: number; isVault: boolean; isGitRepo: boolean }[] };
    expect(list.items[0]).toMatchObject({ id: 'chinh', exists: true, docs: 2, isVault: false, isGitRepo: false });
    const other = path.join(path.dirname(kit.dir), 'v');
    fs.mkdirSync(other);
    const created = await j('POST', '/folders', { name: 'V', path: other });
    expect(created.status).toBe(201);
    expect(((await created.json()) as { id: string }).id).toBe('v');
    expect((await j('POST', '/folders', { name: 'V2', path: other })).status).toBe(409);
    expect((await j('POST', '/folders', { name: '', path: other })).status).toBe(400);
    expect((await j('PUT', '/folders/v', { name: 'Đổi tên' })).status).toBe(200);
    expect((await j('PUT', '/folders/none', { name: 'x' })).status).toBe(404);
    expect(await (await j('DELETE', '/folders/v')).json()).toEqual({ ok: true });
    expect(fs.existsSync(other)).toBe(true);
    expect((await j('GET', `/dirs?path=${encodeURIComponent('/')}`)).status).toBe(403);
  });

  it('access + note-info + usage', async () => {
    addBot(kit.ctx, 'b1', 'Bot Một');
    const acc = (await (await j('GET', '/access')).json()) as { items: { botId: string; isDefault: boolean }[] };
    expect(acc.items).toEqual([expect.objectContaining({ botId: 'b1', botName: 'Bot Một', isDefault: true })]);
    const put = await j('PUT', '/access/b1', { read: ['chinh'], write: ['chinh'] });
    expect(await put.json()).toMatchObject({ isDefault: false, read: ['chinh'], write: ['chinh'] });
    getBrainState(kit.ctx).usage.recordHits('b1', [{ folderId: 'chinh', path: 'a.md' }]);
    await getBrainState(kit.ctx).usage.reportMiss('chinh', 'a.md', 'b1', 'câu hỏi thiếu');
    const info = (await (await j('GET', '/note-info?folder=chinh&path=a.md')).json()) as { backlinks: string[]; history: unknown[]; bots: unknown[]; questions: unknown[] };
    expect(info.backlinks).toEqual([]);
    expect(info.history).toEqual([]);
    expect(info.bots).toEqual([{ id: 'b1', name: 'Bot Một', paused: false, read: true, write: true, hitsToday: 1, missesToday: 1 }]);
    expect(info.questions).toEqual([expect.objectContaining({ question: 'câu hỏi thiếu', count: 1 })]);
    expect(((await (await j('GET', '/note-info?folder=chinh&path=b.md')).json()) as { backlinks: string[] }).backlinks).toEqual(['a.md']);
    const usage = (await (await j('GET', '/usage?folder=chinh')).json()) as { day: string; items: { path: string; hits: number; misses: number }[] };
    expect(usage.items).toEqual([expect.objectContaining({ path: 'a.md', hits: 1, misses: 1, bots: [{ botId: 'b1', hits: 1, misses: 1 }] })]);
    expect((await j('GET', '/usage?day=hom-nay')).status).toBe(400);
    expect((await j('PUT', '/access/b1', { read: ['khong-co'], write: [] })).status).toBe(404);
  });

  it('revert báo 400 khi không phải repo git; SSE gửi sự kiện changed', async () => {
    expect((await j('POST', '/revert', { folder: 'chinh', path: 'a.md', hash: 'abcdef1' })).status).toBe(400);
    expect((await j('POST', '/revert', { folder: 'chinh', path: 'a.md', hash: 'zz' })).status).toBe(400);
    const res = await j('GET', '/events');
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    await reader.read(); // ": ok"
    const f = (await (await j('GET', '/file?folder=chinh&path=b.md')).json()) as { hash: string };
    await j('PUT', '/file', { folder: 'chinh', path: 'b.md', content: '# B\n\nđổi', expectHash: f.hash });
    const chunk = new TextDecoder().decode((await reader.read()).value);
    expect(chunk).toContain('event: changed');
    expect(chunk).toContain('"by":"owner"');
    await reader.cancel();
  });

  it('asset: tương đối, gốc, theo tên; chặn ../, đoạn ẩn, sai đuôi', async () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex');
    const put = (rel: string, data: Buffer | string = png) => {
      const abs = path.join(kit.dir, ...rel.split('/'));
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, data);
    };
    put('notes/n.md', '# n');
    put('notes/near.png');
    put('root.png');
    put('_ASSETS/Attachments/Deep Pic.png');
    put('x/dup.png');
    put('notes/dup.png');
    put('.obsidian/secret.png');
    put('vector.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    put('doc.txt', 'x');
    const get = (q: string) => app.request(`/api/brain/asset?folder=chinh&${q}`);
    const e = encodeURIComponent;
    const near = await get(`from=notes/n.md&src=near.png`);
    expect(near.status).toBe(200);
    expect(near.headers.get('content-type')).toBe('image/png');
    expect(near.headers.get('cache-control')).toBe('private, max-age=300');
    expect(Buffer.from(await near.arrayBuffer())).toEqual(png);
    expect((await get(`from=notes/n.md&src=${e('../root.png')}`)).status).toBe(200);
    expect((await get(`from=notes/n.md&src=root.png`)).status).toBe(200);
    expect((await get(`from=notes/n.md&src=${e('deep pic.png|300')}`)).status).toBe(200);
    const dup = await get(`from=notes/n.md&src=dup.png`);
    expect(dup.status).toBe(200);
    const svg = await get(`src=vector.svg`);
    expect(svg.headers.get('content-security-policy')).toContain('sandbox');
    expect(svg.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await get(`from=notes/n.md&src=${e('../../etc/passwd')}`)).status).toBe(400);
    expect((await get(`from=notes/n.md&src=${e('../../../../etc/hosts.png')}`)).status).toBe(404);
    expect((await get(`src=${e('.obsidian/secret.png')}`)).status).toBe(404);
    expect((await get(`path=${e('.obsidian/secret.png')}`)).status).toBe(400);
    expect((await get(`path=${e('../x.png')}`)).status).toBe(400);
    expect((await get(`src=doc.txt`)).status).toBe(400);
    expect((await get(`path=doc.txt`)).status).toBe(400);
    expect((await get(`src=none.png`)).status).toBe(404);
    expect(await (await get(`src=none.png`)).json()).toEqual({ error: expect.stringContaining('Không tìm thấy') });
    expect((await get(`path=root.png`)).status).toBe(200);
  });
});
