// "@ tham chiếu": tách @, mã @, tìm và giải @ qua bảng nguồn (nhân vật, bối cảnh), API và khối SOUL.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseMentions, refHandle } from '@aios/shared';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCast } from '../cast/service.js';
import { createLocation } from '../cast/locations.js';
import { resolveRefs, searchRefs } from './registry.js';
import { refsRoutes } from './routes.js';
import { REF_TOOLS } from './tools.js';
import { applyRefsBlock, ensureRefsSoul, REFS_BEGIN, refsBlockIsCurrent } from './soul.js';

let tmp: string;
let ctx: ServerContext;

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-refs-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
  await createCast(ctx, { name: 'Bella A', role: 'KOL thời trang' });
  await createCast(ctx, { name: 'Bella B', role: 'KOL thời trang' });
  await createCast(ctx, { name: 'Thiều Vân Anh', role: 'Dr Maya' });
  await createLocation(ctx, { name: 'Cốp xe SUV, bãi đỗ tuyết', description: 'snowy parking lot' });
  await createLocation(ctx, { name: 'Bella A', description: 'phòng của Bella' });
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('mã @ và tách @', () => {
  it('mã không dấu', () => {
    expect(refHandle('Thiều Vân Anh')).toBe('thieu-van-anh');
    expect(refHandle('Cốp xe SUV, bãi đỗ tuyết')).toBe('cop-xe-suv-bai-do-tuyet');
    expect(refHandle('Đà Lạt')).toBe('da-lat');
  });
  it('các dạng @, bỏ email và trùng', () => {
    const m = parseMentions('Clone https://x.com/@abc với @bella-a, @[Thiều Vân Anh] ở @boi-canh/cop-xe-suv và @[nhân vật: Bella B]; mail a@b.com; lại @Bella-A.');
    expect(m.map((x) => [x.kind ?? null, x.key])).toEqual([
      [null, 'bella-a'], [null, 'Thiều Vân Anh'], ['boi-canh', 'cop-xe-suv'], ['nhan-vat', 'Bella B'],
    ]);
  });
});

describe('giải @', () => {
  it('khớp tên, mã, tiền tố duy nhất và loại', async () => {
    const r = await resolveRefs(ctx, 'làm video với @[Thiều Vân Anh] và @nhan-vat/bella-a ở @cop-xe');
    expect(r.resolved.map((x) => [x.kind, x.name])).toEqual([['nhan-vat', 'Thiều Vân Anh'], ['nhan-vat', 'Bella A'], ['boi-canh', 'Cốp xe SUV, bãi đỗ tuyết']]);
    expect(r.unresolved).toEqual([]);
    expect(r.resolved[0]!.howTo).toMatch(/cast_refs/);
    expect((r.resolved[0]!.data as { name: string }).name).toBe('Thiều Vân Anh');
    expect(r.rule).toMatch(/THẮNG/);
  });
  it('trùng tên giữa hai loại thì hỏi lại; mention có tiền tố loại', async () => {
    const r = await resolveRefs(ctx, '@bella-a');
    expect(r.resolved).toEqual([]);
    expect(r.unresolved[0]!.candidates.map((c) => c.mention).sort()).toEqual(['@boi-canh/bella-a', '@nhan-vat/bella-a']);
  });
  it('tiền tố mơ hồ, không thấy, loại lạ', async () => {
    const r = await resolveRefs(ctx, '@bella @khong-co @giong-doc/ao-len');
    expect(r.unresolved.map((u) => u.said)).toEqual(['@bella', '@khong-co', '@giong-doc/ao-len']);
    expect(r.unresolved[0]!.candidates.length).toBe(3);
    expect(r.unresolved[2]!.reason).toMatch(/Không có loại/);
  });
  it('tìm và lọc loại', async () => {
    expect((await searchRefs(ctx, 'van anh')).map((i) => i.mention)).toEqual(['@thieu-van-anh']);
    expect((await searchRefs(ctx, '', ['boi-canh'])).length).toBe(2);
    expect((await searchRefs(ctx, '', ['location'])).length).toBe(2);
  });
});

describe('sản phẩm', () => {
  it('liệt kê kho sản phẩm và trả ảnh thật', async () => {
    const items = await searchRefs(ctx, '', ['san-pham']);
    expect(items.length).toBeGreaterThan(0);
    const first = items[0]!;
    const r = await resolveRefs(ctx, `@san-pham/${first.handle}`);
    expect(r.resolved[0]!.kind).toBe('san-pham');
    const data = r.resolved[0]!.data as { slug: string; images: string[] };
    expect(data.slug).toBe(first.id);
    expect(Array.isArray(data.images)).toBe(true);
    for (const f of data.images) expect(path.isAbsolute(f)).toBe(true);
    expect(r.resolved[0]!.howTo).toMatch(/ẢNH THẬT/);
  });
});

describe('API, công cụ, SOUL', () => {
  it('routes', async () => {
    const app = refsRoutes(ctx);
    const list = (await (await app.request('/?q=cop')).json()) as { items: Array<{ mention: string; kind: string }> };
    expect(list.items).toEqual([expect.objectContaining({ mention: '@cop-xe-suv-bai-do-tuyet', kind: 'boi-canh' })]);
    const res = await app.request('/resolve', { method: 'POST', body: JSON.stringify({ text: '@thieu-van-anh' }) });
    expect(((await res.json()) as { resolved: unknown[] }).resolved.length).toBe(1);
    expect((await app.request('/resolve', { method: 'POST', body: '{}' })).status).toBe(400);
  });
  it('công cụ MCP', async () => {
    const t = REF_TOOLS.find((x) => x.name === 'ref_resolve')!;
    const r = (await t.run(ctx, { text: 'dùng @bella-b' } as never)) as { resolved: Array<{ name: string }> };
    expect(r.resolved[0]!.name).toBe('Bella B');
  });
  it('khối SOUL thay đúng chỗ, giữ phần chủ viết', async () => {
    const once = applyRefsBlock('Phần chủ viết.');
    expect(once.startsWith('Phần chủ viết.')).toBe(true);
    expect(refsBlockIsCurrent(once)).toBe(true);
    expect(applyRefsBlock(once)).toBe(once);
    const old = `A\n${REFS_BEGIN}\nOLDTEXT\n<!-- aios:end refs -->\nB`;
    const next = applyRefsBlock(old);
    expect(next.startsWith('A\n')).toBe(true);
    expect(next.endsWith('\nB')).toBe(true);
    expect(next).not.toContain("OLDTEXT");

    const calls: string[] = [];
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (!init?.method) return new Response(JSON.stringify({ soul: 'S' }), { status: 200 });
      return new Response('{"error":"forbidden"}', { status: 403 });
    }) as typeof fetch;
    await expect(ensureRefsSoul('b1', { fetch: fakeFetch, ui: 'http://g' })).rejects.toThrow(/403/);
    expect(calls).toEqual(['GET http://g/api/bots/b1/soul', 'PATCH http://g/api/bots/b1']);
  });
});
