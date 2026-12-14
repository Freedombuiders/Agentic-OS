// Ảnh minh hoạ sản phẩm/dịch vụ: cùng bộ test trên SQLite cũ và Postgres (PGlite), qua HTTP như web gọi.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SpaCatalogImage, SpaProduct, SpaProductListResult, SpaService } from '@aios/shared';
import { SPA_BACKENDS, type SpaTestBackend } from '../testkit.js';
import { sniffImage } from './media.js';
import { spaCatalogRoutes } from './routes.js';

// PNG 1×1 và 3×2 (chỉ cần đầu file đúng; server không giải mã ảnh).
const png = (w: number, h: number) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 50, 0, 80, 3, 1, 0x22, 0]);

describe('sniffImage', () => {
  it('nhận PNG/JPEG kèm kích thước, từ chối file không phải ảnh', () => {
    expect(sniffImage(png(3, 2))).toMatchObject({ ext: 'png', width: 3, height: 2 });
    expect(sniffImage(jpg)).toMatchObject({ ext: 'jpg', width: 80, height: 50 });
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
  });
});

describe.each(SPA_BACKENDS)('ảnh sản phẩm/dịch vụ — %s', (_name, make) => {
  let b: SpaTestBackend;
  let dir: string;
  let a: Hono;
  beforeEach(async () => {
    b = await make();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spa-media-'));
    const ctx = { ...b.ctx, dataDir: dir };
    a = b.app((x) => x.route('/', spaCatalogRoutes(ctx, b.stores)), [
      'product.list', 'product.create', 'product.edit', 'service.list', 'service.create', 'service.edit',
    ]);
  });
  afterEach(async () => {
    await b.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const json = (method: string, p: string, body: unknown) =>
    a.request(p, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const upload = (p: string, files: { name: string; bytes: Uint8Array }[]) => {
    const fd = new FormData();
    for (const f of files) fd.append('files', new File([Buffer.from(f.bytes)], f.name));
    return a.request(p, { method: 'POST', body: fd });
  };
  const files = () => (fs.existsSync(path.join(dir, 'spa-media')) ? fs.readdirSync(path.join(dir, 'spa-media')) : []);

  it('tải nhiều ảnh, ảnh đầu là bìa, đổi thứ tự, xoá; danh sách sản phẩm kèm ảnh bìa', async () => {
    const p = (await (await json('POST', '/products', { name: 'Serum', kind: 'ban', price: 1, base_unit: 'chai' })).json()) as SpaProduct;
    const r = await upload(`/products/${p.id}/images`, [{ name: 'a.png', bytes: png(3, 2) }, { name: 'b.jpg', bytes: jpg }]);
    expect(r.status).toBe(201);
    const imgs = ((await r.json()) as { items: SpaCatalogImage[] }).items;
    expect(imgs.map((i) => [i.mime, i.width, i.height, i.sort])).toEqual([['image/png', 3, 2, 0], ['image/jpeg', 80, 50, 1]]);
    expect(files()).toHaveLength(2);

    const list = (await (await a.request('/products')).json()) as SpaProductListResult;
    expect(list.items[0]).toMatchObject({ cover_url: imgs[0]!.url, image_count: 2 });
    const one = (await (await a.request(`/products/${p.id}`)).json()) as SpaProduct;
    expect(one.image_count).toBe(2);

    // File ảnh đọc được qua /media, đúng loại.
    const m = await a.request(imgs[1]!.url.replace('/api/spa', ''));
    expect(m.status).toBe(200);
    expect(m.headers.get('content-type')).toBe('image/jpeg');

    const ord = await json('PUT', `/products/${p.id}/images/order`, { ids: [imgs[1]!.id, imgs[0]!.id] });
    expect(((await ord.json()) as { items: SpaCatalogImage[] }).items.map((i) => i.id)).toEqual([imgs[1]!.id, imgs[0]!.id]);
    expect(((await (await a.request('/products')).json()) as SpaProductListResult).items[0]!.cover_url).toBe(imgs[1]!.url);
    expect((await json('PUT', `/products/${p.id}/images/order`, { ids: [imgs[1]!.id] })).status).toBe(409);

    const del = await a.request(`/products/${p.id}/images/${imgs[1]!.id}`, { method: 'DELETE' });
    expect(((await del.json()) as { items: SpaCatalogImage[] }).items.map((i) => i.id)).toEqual([imgs[0]!.id]);
    expect(files()).toHaveLength(1);
  });

  it('dịch vụ cũng có ảnh; file không phải ảnh hoặc mục không tồn tại thì không để lại file', async () => {
    const s = (await (await json('POST', '/services', { name: 'Gội', price: 1, duration_min: 30 })).json()) as SpaService;
    expect((await upload(`/services/${s.id}/images`, [{ name: 'x.png', bytes: png(1, 1) }])).status).toBe(201);
    expect(((await (await a.request('/services')).json()) as { items: SpaService[] }).items[0]!.image_count).toBe(1);

    const bad = await upload(`/services/${s.id}/images`, [{ name: 'ok.png', bytes: png(1, 1) }, { name: 'x.txt', bytes: new TextEncoder().encode('hello world!!') }]);
    expect(bad.status).toBe(400);
    expect((await upload('/services/khong-co/images', [{ name: 'x.png', bytes: png(1, 1) }])).status).toBe(404);
    expect(files()).toHaveLength(1);
  });

  it('quá 12 ảnh một mục thì chặn', async () => {
    const p = (await (await json('POST', '/products', { name: 'P', kind: 'ban', price: 1, base_unit: 'chai' })).json()) as SpaProduct;
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `${i}.png`, bytes: png(1, 1) }));
    expect((await upload(`/products/${p.id}/images`, many)).status).toBe(201);
    expect((await upload(`/products/${p.id}/images`, [{ name: 'x.png', bytes: png(1, 1) }])).status).toBe(400);
    expect(files()).toHaveLength(12);
  });

  it('không có quyền sửa thì không tải được; không có quyền xem thì không đọc được file', async () => {
    const ro = b.app((x) => x.route('/', spaCatalogRoutes({ ...b.ctx, dataDir: dir }, b.stores)), ['product.list']);
    expect((await ro.request('/products/x/images', { method: 'POST', body: new FormData() })).status).toBe(403);
    const none = b.app((x) => x.route('/', spaCatalogRoutes({ ...b.ctx, dataDir: dir }, b.stores)), ['cash.list']);
    expect((await none.request('/media/00000000-0000-0000-0000-000000000000.png')).status).toBe(403);
  });
});
