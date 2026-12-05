// Phòng Bluewind: CRUD sản phẩm/ảnh/video, seed idempotent, chặn traversal, route cơ bản.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { BwError } from './errors.js';
import { bluewindRoutes } from './routes.js';
import { seedBluewind } from './seed.js';
import {
  addPhoto, bwDir, createProduct, createVideo, deleteProduct, deleteVideo, getProduct, getVideo, listProducts, listVideos, photoFile,
  photosDir, removePhoto, updateProduct, updateVideo, videoDir, videoFileForServe,
} from './service.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fe0dc7d9b60000000049454e44ae426082', 'hex');
let tmp: string;
let ctx: ServerContext;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-bw-')));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const shoe = {
  name: 'Giày Đế Bằng Thử',
  colors: [{ id: 'be', name: 'Be' }, { id: 'hong', name: 'Hồng' }],
  priceVnd: 500000,
};

const code = (fn: () => unknown): number | null => {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof BwError ? e.status : -1;
  }
};

describe('sản phẩm', () => {
  it('tạo (slug suy từ tên, bỏ dấu), sửa, xoá', () => {
    const p = createProduct(ctx, shoe);
    expect(p.id).toMatch(/^bwp_[0-9a-f]{12}$/);
    expect(p.slug).toBe('giay-de-bang-thu');
    expect(p.status).toBe('draft');
    expect(p.colors.map((c) => c.id)).toEqual(['be', 'hong']);
    expect(getProduct(ctx, p.slug).id).toBe(p.id);

    const u = updateProduct(ctx, p.id, { priceVnd: 550000, summaryVi: 'Mô tả' });
    expect(u.priceVnd).toBe(550000);
    expect(u.name).toBe(shoe.name); // trường không gửi giữ nguyên
    expect(u.colors).toHaveLength(2);
    expect(u.sizeRange).toBe('');

    expect(listProducts(ctx)).toHaveLength(1);
    deleteProduct(ctx, p.id);
    expect(listProducts(ctx)).toHaveLength(0);
    expect(code(() => getProduct(ctx, p.id))).toBe(404);
  });

  it('slug trùng 409, đầu vào sai 400 tiếng Việt, màu trùng 400', () => {
    createProduct(ctx, shoe);
    expect(code(() => createProduct(ctx, shoe))).toBe(409);
    expect(code(() => createProduct(ctx, { name: '' }))).toBe(400);
    expect(code(() => createProduct(ctx, null))).toBe(400);
    expect(code(() => createProduct(ctx, { name: 'X', slug: 'Bad Slug' }))).toBe(400);
    expect(code(() => createProduct(ctx, { name: 'Dup colors', colors: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] }))).toBe(400);
    try {
      createProduct(ctx, { name: '' });
    } catch (e) {
      expect((e as Error).message).toMatch(/Đặt tên sản phẩm/);
    }
    const other = createProduct(ctx, { name: 'Khác' });
    expect(code(() => updateProduct(ctx, other.id, { slug: 'giay-de-bang-thu' }))).toBe(409);
  });

  it('ảnh: thêm, điền photoPaths, phục vụ, chặn traversal, xoá', () => {
    const p = createProduct(ctx, shoe);
    const withPhoto = addPhoto(ctx, p.id, 'be', { role: 'hero', label: 'Hero', mime: 'image/png', bytes: PNG });
    const photo = withPhoto.colors[0]!.photos[0]!;
    expect(photo.file).toMatch(/^be-hero-[0-9a-f]{6}\.png$/);
    expect(photo.role).toBe('hero');
    expect(withPhoto.photoPaths[photo.file]).toBe(path.join(photosDir(ctx, p.id), photo.file));
    expect(fs.existsSync(withPhoto.photoPaths[photo.file]!)).toBe(true);
    expect(photoFile(ctx, p.id, photo.file).mime).toBe('image/png');

    expect(code(() => photoFile(ctx, p.id, '../../etc/passwd'))).toBe(400);
    expect(code(() => photoFile(ctx, p.id, 'khong-co.png'))).toBe(404);
    expect(code(() => addPhoto(ctx, p.id, 'khong-co', { bytes: PNG }))).toBe(404);
    expect(code(() => addPhoto(ctx, p.id, 'be', { bytes: Buffer.from('not an image') }))).toBe(400);
    expect(code(() => addPhoto(ctx, p.id, 'be', { role: 'bậy', bytes: PNG }))).toBe(400);
    expect(code(() => removePhoto(ctx, p.id, 'be', '../x.png'))).toBe(400);

    const after = removePhoto(ctx, p.id, 'be', photo.file);
    expect(after.colors[0]!.photos).toHaveLength(0);
    expect(after.photoPaths[photo.file]).toBeUndefined();
    expect(fs.existsSync(path.join(photosDir(ctx, p.id), photo.file))).toBe(false);
  });

  it('xoá sản phẩm còn video dùng thì 409; xoá xong thì dọn thư mục ảnh', () => {
    const p = createProduct(ctx, shoe);
    addPhoto(ctx, p.id, 'be', { bytes: PNG });
    const v = createVideo(ctx, { title: 'V', productId: p.id, colorId: 'be', conceptId: 'K1', voiceMode: 'direct' });
    expect(code(() => deleteProduct(ctx, p.id))).toBe(409);
    deleteVideo(ctx, v.id);
    deleteProduct(ctx, p.id);
    expect(fs.existsSync(photosDir(ctx, p.id))).toBe(false);
  });
});

describe('seed', () => {
  it('chạy 2 lần: lần 2 bỏ qua; không có thư mục seed thì không có ảnh và không lỗi', () => {
    const a = seedBluewind(ctx);
    expect(a.created.sort()).toEqual(['compavo', 'german-trainer']);
    expect(a.skipped).toEqual([]);
    const b = seedBluewind(ctx);
    expect(b.created).toEqual([]);
    expect(b.skipped.sort()).toEqual(['compavo', 'german-trainer']);
    expect(listProducts(ctx)).toHaveLength(2);

    const gt = getProduct(ctx, 'german-trainer');
    expect(gt.status).toBe('draft');
    expect(gt.priceVnd).toBe(699000);
    expect(gt.lockTemplateEn).toContain('{{COLORWAY}}');
    expect(gt.colors.map((c) => c.id)).toEqual(['be', 'hong']);
    expect(gt.colors.flatMap((c) => c.photos)).toHaveLength(0);
    expect(gt.conflicts).toHaveLength(4);
    expect(gt.conflicts.every((c) => !c.resolved)).toBe(true);
    const cp = getProduct(ctx, 'compavo');
    expect(cp.colors).toHaveLength(8);
    expect(cp.colors.map((c) => c.id)).toContain('xanh-xuong-ca');
    expect(cp.lockTemplateEn).toBe('');
  });

  it('có thư mục seed: chép ảnh vào đúng màu và vai trò', () => {
    const dir = path.join(bwDir(ctx), 'seed', 'photos');
    fs.mkdirSync(dir, { recursive: true });
    for (let i = 1; i <= 9; i++) fs.writeFileSync(path.join(dir, `image${i}.jpg`), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(`img${i}`)]));
    seedBluewind(ctx);
    const gt = getProduct(ctx, 'german-trainer');
    const be = gt.colors.find((c) => c.id === 'be')!;
    const hong = gt.colors.find((c) => c.id === 'hong')!;
    expect(be.photos.map((p) => p.role)).toEqual(['hero', 'profile', 'top', 'heel', 'sole', 'macro']);
    expect(hong.photos.map((p) => p.role)).toEqual(['collage', 'collage', 'lifestyle']);
    expect(Object.keys(gt.photoPaths)).toHaveLength(9);
    expect(getProduct(ctx, 'compavo').colors.flatMap((c) => c.photos)).toHaveLength(0);
    seedBluewind(ctx);
    expect(Object.keys(getProduct(ctx, 'german-trainer').photoPaths)).toHaveLength(9); // không nhân đôi
  });
});

describe('video', () => {
  const mk = () => {
    const p = createProduct(ctx, shoe);
    return { p, v: createVideo(ctx, { title: 'Wear-test', productId: p.id, colorId: 'be', conceptId: 'K1', voiceMode: 'direct', brief: 'CTA nhắn shop' }) };
  };

  it('tạo, sửa, liệt kê, xoá', () => {
    const { p, v } = mk();
    expect(v.id).toMatch(/^bwv_[0-9a-f]{12}$/);
    expect(v.status).toBe('brief');
    expect(v.scenes).toEqual([]);
    expect(v.qc).toBeNull();
    for (const d of ['clips', 'keyframes', 'qc']) expect(fs.existsSync(path.join(videoDir(ctx, v.id), d))).toBe(true);

    const u = updateVideo(ctx, v.id, {
      status: 'script',
      scenes: [{ n: 2, durationSec: 10, line: 'b', action: '', note: '' }, { n: 1, durationSec: 10, line: 'a', action: '', note: '' }],
      taskId: 'task_1',
      lint: { ok: true, issues: [], checkedAt: 'x' },
    });
    expect(u.status).toBe('script');
    expect(u.scenes.map((s) => s.n)).toEqual([1, 2]);
    expect(u.title).toBe('Wear-test'); // không gửi thì giữ
    expect(u.taskId).toBe('task_1');
    expect(u.lint?.ok).toBe(true);
    expect(updateVideo(ctx, v.id, { qc: null, taskId: null }).taskId).toBeNull();
    expect(code(() => updateVideo(ctx, v.id, { scenes: [{ n: 1, durationSec: 10, line: '', action: '', note: '' }, { n: 1, durationSec: 10, line: '', action: '', note: '' }] }))).toBe(400);
    expect(code(() => updateVideo(ctx, v.id, { status: 'bậy' as never }))).toBe(400);

    const v2 = createVideo(ctx, { title: 'Hai', productId: p.id, colorId: 'hong', conceptId: 'K4', voiceMode: 'narration' });
    expect(listVideos(ctx, { productId: p.id }).map((x) => x.id)).toEqual([v2.id, v.id]);
    expect(listVideos(ctx, { productId: 'bwp_000000000000' })).toEqual([]);
    expect(listVideos(ctx)).toHaveLength(2);

    deleteVideo(ctx, v.id);
    expect(fs.existsSync(videoDir(ctx, v.id))).toBe(false);
    expect(code(() => getVideo(ctx, v.id))).toBe(404);
  });

  it('kiểm product, màu, concept khi tạo', () => {
    const p = createProduct(ctx, shoe);
    const base = { title: 'V', productId: p.id, colorId: 'be', conceptId: 'K1', voiceMode: 'direct' };
    expect(code(() => createVideo(ctx, { ...base, productId: 'bwp_000000000000' }))).toBe(404);
    expect(code(() => createVideo(ctx, { ...base, colorId: 'xanh' }))).toBe(400);
    expect(code(() => createVideo(ctx, { ...base, conceptId: 'có dấu cách!' }))).toBe(400);
    expect(code(() => createVideo(ctx, { ...base, voiceMode: 'la' }))).toBe(400);
    expect(createVideo(ctx, { ...base, conceptId: 'TuDat1' }).conceptId).toBe('TuDat1');
  });

  it('videoFileForServe: cho phép trong thư mục video và flow/out, chặn phần còn lại', () => {
    const { v } = mk();
    const clip = path.join(videoDir(ctx, v.id), 'clips', 'c1.mp4');
    fs.writeFileSync(clip, 'x');
    expect(videoFileForServe(ctx, v.id, clip)).toBe(clip);

    const out = path.join(tmp, 'flow', 'out');
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'a.mp4'), 'x');
    expect(videoFileForServe(ctx, v.id, path.join(out, 'a.mp4'))).toBe(path.join(out, 'a.mp4'));

    expect(code(() => videoFileForServe(ctx, v.id, path.join(videoDir(ctx, v.id), 'clips', '..', '..', '..', '..', 'etc', 'passwd')))).toBe(404);
    expect(code(() => videoFileForServe(ctx, v.id, '/etc/passwd'))).toBe(404);
    expect(code(() => videoFileForServe(ctx, v.id, 'relative.mp4'))).toBe(400);
    expect(code(() => videoFileForServe(ctx, v.id, path.join(videoDir(ctx, v.id), 'clips', 'khong-co.mp4')))).toBe(404);
    expect(code(() => videoFileForServe(ctx, v.id, videoDir(ctx, v.id)))).toBe(404);
    expect(code(() => videoFileForServe(ctx, 'bwv_000000000000', clip))).toBe(404);

    // symlink thoát ra ngoài
    const secret = path.join(tmp, 'secret.txt');
    fs.writeFileSync(secret, 's');
    const link = path.join(videoDir(ctx, v.id), 'clips', 'link.mp4');
    fs.symlinkSync(secret, link);
    expect(code(() => videoFileForServe(ctx, v.id, link))).toBe(404);
  });
});

describe('routes', () => {
  const json = { 'content-type': 'application/json' };

  it('GET /guide', async () => {
    const res = await bluewindRoutes(ctx).request('/guide');
    expect(res.status).toBe(200);
    const g = (await res.json()) as { section: string; pillars: unknown[]; concepts: unknown[]; rules: unknown[]; voiceModes: unknown[] };
    expect(g.section).toBe('bluewind');
    expect(g.pillars).toHaveLength(5);
    expect(g.concepts).toHaveLength(10);
    expect(g.rules.length).toBeGreaterThan(5);
    expect(g.voiceModes).toHaveLength(2);
  });

  it('CRUD sản phẩm, ảnh, video qua HTTP', async () => {
    const app = bluewindRoutes(ctx);
    const made = await app.request('/products', { method: 'POST', headers: json, body: JSON.stringify(shoe) });
    expect(made.status).toBe(201);
    const { product } = (await made.json()) as { product: { id: string; slug: string } };

    expect((await app.request('/products', { method: 'POST', headers: json, body: JSON.stringify(shoe) })).status).toBe(409);
    expect((await app.request('/products', { method: 'POST', headers: json, body: 'khong phai json' })).status).toBe(400);
    expect((await app.request(`/products/${product.slug}`)).status).toBe(200);
    expect((await app.request('/products/bwp_nope')).status).toBe(404);

    const patched = await app.request(`/products/${product.slug}`, { method: 'PATCH', headers: json, body: JSON.stringify({ sizeRange: '35–40' }) });
    expect(((await patched.json()) as { product: { sizeRange: string; name: string } }).product.sizeRange).toBe('35–40');

    const up = await app.request(`/products/${product.id}/photos/be?role=hero&label=${encodeURIComponent('Ảnh hero')}`, {
      method: 'PUT', headers: { 'content-type': 'image/png' }, body: PNG,
    });
    expect(up.status).toBe(200);
    const withPhoto = ((await up.json()) as { product: { colors: { photos: { file: string; label: string; role: string }[] }[] } }).product;
    const ph = withPhoto.colors[0]!.photos[0]!;
    expect(ph.role).toBe('hero');
    expect(ph.label).toBe('Ảnh hero');
    const img = await app.request(`/products/${product.id}/photo/${ph.file}`);
    expect(img.headers.get('content-type')).toBe('image/png');
    expect((await app.request(`/products/${product.id}/photo/..%2F..%2Fsecret`)).status).toBe(400);
    expect((await app.request(`/products/${product.id}/photos/be`, { method: 'PUT', body: Buffer.from('xxx') })).status).toBe(400);
    expect((await app.request(`/products/${product.id}/photos/be/${ph.file}`, { method: 'DELETE' })).status).toBe(200);

    const vm = await app.request('/videos', {
      method: 'POST', headers: json, body: JSON.stringify({ title: 'V1', productId: product.id, colorId: 'be', conceptId: 'K1', voiceMode: 'direct' }),
    });
    expect(vm.status).toBe(201);
    const { video } = (await vm.json()) as { video: { id: string } };
    expect(((await (await app.request(`/videos?productId=${product.id}`)).json()) as { videos: unknown[] }).videos).toHaveLength(1);
    const vp = await app.request(`/videos/${video.id}`, { method: 'PATCH', headers: json, body: JSON.stringify({ status: 'script', note: 'ghi chú' }) });
    expect(((await vp.json()) as { video: { status: string; note: string } }).video).toMatchObject({ status: 'script', note: 'ghi chú' });
    expect((await app.request(`/videos/${video.id}`, { method: 'PATCH', headers: json, body: JSON.stringify({ status: 'bậy' }) })).status).toBe(400);

    expect((await app.request(`/products/${product.id}`, { method: 'DELETE' })).status).toBe(409);
    expect((await app.request(`/videos/${video.id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await app.request(`/products/${product.id}`, { method: 'DELETE' })).status).toBe(200);
  });

  it('phát file video có Range, chặn đường dẫn ngoài', async () => {
    const app = bluewindRoutes(ctx);
    const p = createProduct(ctx, shoe);
    const v = createVideo(ctx, { title: 'V', productId: p.id, colorId: 'be', conceptId: 'K1', voiceMode: 'direct' });
    const f = path.join(videoDir(ctx, v.id), 'final.mp4');
    fs.writeFileSync(f, '0123456789');
    const q = (p2: string) => `/videos/${v.id}/file?path=${encodeURIComponent(p2)}`;
    const full = await app.request(q(f));
    expect(full.status).toBe(200);
    expect(full.headers.get('content-type')).toBe('video/mp4');
    expect(await full.text()).toBe('0123456789');
    const part = await app.request(q(f), { headers: { range: 'bytes=2-5' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 2-5/10');
    expect(await part.text()).toBe('2345');
    expect((await app.request(q('/etc/passwd'))).status).toBe(404);
    expect((await app.request(`/videos/${v.id}/file`)).status).toBe(400);
  });

  it('lock, prompt, lint (dùng seed German Trainer)', async () => {
    const app = bluewindRoutes(ctx);
    await app.request('/seed', { method: 'POST' });
    const gt = getProduct(ctx, 'german-trainer');
    const lock = (await (await app.request(`/products/german-trainer/lock/be`)).json()) as { text: string };
    expect(lock.text).toContain('BEIGE colorway');
    expect(lock.text).not.toContain('{{COLORWAY}}');
    expect((await app.request('/products/german-trainer/lock/xanh')).status).toBe(400);
    expect((await app.request('/products/compavo/lock/trang-den')).status).toBe(400); // chưa có khối khoá

    const v = createVideo(ctx, { title: 'V', productId: gt.id, colorId: 'be', conceptId: 'K1', voiceMode: 'direct' });
    expect((await app.request(`/videos/${v.id}/prompt/1`, { method: 'POST' })).status).toBe(404); // chưa có kịch bản
    updateVideo(ctx, v.id, { scenes: [{ n: 1, durationSec: 10, line: 'Mình đi cả ngày vẫn ổn.', action: 'Medium shot, she walks.', note: '' }] });
    const pr = await app.request(`/videos/${v.id}/prompt/1`, { method: 'POST' });
    expect(pr.status).toBe(200);
    const { prompt } = (await pr.json()) as { prompt: { prompt: string; notes: string[] } };
    expect(prompt.prompt).toContain('Bluewind German Trainer');

    const bad = (await (await app.request('/lint', { method: 'POST', headers: json, body: JSON.stringify({ text: 'Đây là giày độn đế êm nhất' }) })).json()) as { ok: boolean; issues: unknown[] };
    expect(bad.ok).toBe(false);
    expect(bad.issues.length).toBeGreaterThan(0);
    const good = (await (await app.request('/lint', { method: 'POST', headers: json, body: JSON.stringify({ text: 'Mình đi cả ngày chân vẫn ổn.' }) })).json()) as { ok: boolean };
    expect(good.ok).toBe(true);
    updateVideo(ctx, v.id, { scenes: [{ n: 1, durationSec: 10, line: 'Giày fit mọi bàn chân luôn.', action: '', note: '' }] });
    const lv = (await (await app.request('/lint', { method: 'POST', headers: json, body: JSON.stringify({ videoId: v.id }) })).json()) as { ok: boolean };
    expect(lv.ok).toBe(false);
    expect(getVideo(ctx, v.id).lint?.ok).toBe(false); // ghi vào video
    expect((await app.request('/lint', { method: 'POST', headers: json, body: '{}' })).status).toBe(400);
  });

  it('POST /seed idempotent', async () => {
    const app = bluewindRoutes(ctx);
    const a = (await (await app.request('/seed', { method: 'POST' })).json()) as { created: string[]; skipped: string[] };
    expect(a.created).toHaveLength(2);
    const b = (await (await app.request('/seed', { method: 'POST' })).json()) as { created: string[]; skipped: string[] };
    expect(b.created).toHaveLength(0);
    expect(b.skipped).toHaveLength(2);
  });
});
