import { BRAIN_PATHS } from '@aios/shared';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { productsRoutes } from './routes.js';
import { buildCoverPrompt, classifyCodexError, resetCoverJobs, setCoverRunner } from './cover.js';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { withCatalog } from '../care/bot.js';
import { ProductError, buildKnowledge, createProduct, ensureSeeded, listProducts, parseFrontmatter, parsePrice, productsDir, readProduct, saveProductRaw, slugify } from './brain.js';

let tmp: string;
let ctx: ServerContext;
const savedEnv = process.env.AIOS_BRAIN_DIR;

beforeEach(() => {
  delete process.env.AIOS_BRAIN_DIR;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-products-'));
  ctx = { db: openDb(':memory:'), dataDir: tmp, log: () => {} };
});
afterEach(() => {
  if (savedEnv === undefined) delete process.env.AIOS_BRAIN_DIR;
  else process.env.AIOS_BRAIN_DIR = savedEnv;
  fs.rmSync(tmp, { recursive: true, force: true });
});

function put(rel: string, content: string): void {
  const f = path.join(productsDir(ctx), rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}

const TEMPLATE = `---
# Tên sản phẩm
ten: Mẫu
loai: khoa-hoc
trang_thai: dang-ban # đang bán
---
Nội dung mẫu
`;

describe('parse', () => {
  it('parseFrontmatter + giá dạng chuỗi', () => {
    const { data, body } = parseFrontmatter('---\nten: A\n---\nXin chào\n');
    expect(data.ten).toBe('A');
    expect(body).toBe('Xin chào\n');
    expect(parsePrice('4.990.000')).toBe(4990000);
    expect(parsePrice('4,990,000đ')).toBe(4990000);
    expect(parsePrice('')).toBeNull();
    expect(parsePrice(1500)).toBe(1500);
  });

  it('đọc sản phẩm: thong_tin ép chuỗi, goi, cảnh báo, docs', () => {
    put('khoa-a/index.md', `---\nten: Khoá A\nloai: khoa-hoc\ntrang_thai: bay-ba\ngia: "4.990.000"\ngia_goc: 6,000,000đ\ntags: a, b\nthong_tin:\n  Thời lượng: 8 tuần\n  Bonus: [x, y]\n  Số buổi: 12\ngoi:\n  - {ten: Cơ bản, gia: 1000000, mo_ta: ok}\n---\nThân bài\n`);
    put('khoa-a/faq.md', '# Hỏi đáp\nNội dung');
    put('khoa-a/zzz.md', 'không tiêu đề');
    const p = readProduct(ctx, 'khoa-a')!;
    expect(p.gia).toBe(4990000);
    expect(p.giaGoc).toBe(6000000);
    expect(p.trangThai).toBe('tam-dung');
    expect(p.warnings.some((w) => w.includes('trang_thai'))).toBe(true);
    expect(p.nhanLoai).toBe('Khoá học');
    expect(p.tags).toEqual(['a', 'b']);
    expect(p.thongTin).toEqual({ 'Thời lượng': '8 tuần', Bonus: 'x, y', 'Số buổi': '12' });
    expect(p.goi).toEqual([{ ten: 'Cơ bản', gia: 1000000, moTa: 'ok' }]);
    expect(p.docs.map((d) => [d.file, d.title])).toEqual([['faq.md', 'Hỏi đáp'], ['zzz.md', 'zzz']]);
    expect(p.docCount).toBe(2);
  });

  it('YAML hỏng vào errors, thư mục _ và không index.md bị bỏ qua', () => {
    put('hong/index.md', '---\nten: [oops\n---\nx');
    put('_mau/khoa-hoc.md', TEMPLATE);
    put('trong/ghi-chu.md', 'x');
    put('ok/index.md', '---\nten: Ok\nloai: dich-vu\ntrang_thai: dang-ban\n---\n');
    const l = listProducts(ctx);
    expect(l.products.map((p) => p.slug)).toEqual(['ok']);
    expect(l.errors.map((e) => e.slug)).toEqual(['hong']);
    expect(l.templates).toEqual([{ loai: 'khoa-hoc', nhanLoai: 'Khoá học', file: 'khoa-hoc.md' }]);
  });

  it('sắp xếp: thu_tu rồi tên', () => {
    put('b/index.md', '---\nten: B\nloai: x\ntrang_thai: dang-ban\n---\n');
    put('a/index.md', '---\nten: A\nloai: x\ntrang_thai: dang-ban\nthu_tu: 2\n---\n');
    put('c/index.md', '---\nten: C\nloai: x\ntrang_thai: dang-ban\nthu_tu: 1\n---\n');
    expect(listProducts(ctx).products.map((p) => p.slug)).toEqual(['c', 'a', 'b']);
  });

  it('slug không hợp lệ / traversal bị từ chối', () => {
    for (const s of ['..', '../x', 'A', 'a/b', '-a']) expect(() => readProduct(ctx, s)).toThrow(ProductError);
    expect(() => saveProductRaw(ctx, '../x', '---\nten: a\n---\n')).toThrow(/Không tìm thấy/);
  });
});

describe('tạo và lưu', () => {
  it('slugify bỏ dấu', () => {
    expect(slugify('Khoá Đào Tạo AI!')).toBe('khoa-dao-tao-ai');
  });

  it('createProduct: slug, dedupe, giữ comment mẫu, thiếu mẫu báo lỗi', () => {
    put('_mau/khoa-hoc.md', TEMPLATE);
    const a = createProduct(ctx, { ten: 'Khoá Đào Tạo', loai: 'khoa-hoc' });
    expect(a.slug).toBe('khoa-dao-tao');
    expect(a.ten).toBe('Khoá Đào Tạo');
    expect(a.raw).toContain('# Tên sản phẩm');
    expect(a.raw).toContain('# đang bán');
    expect(createProduct(ctx, { ten: 'Khoá Đào Tạo', loai: 'khoa-hoc' }).slug).toBe('khoa-dao-tao-2');
    expect(() => createProduct(ctx, { ten: 'X', loai: 'khong-co' })).toThrow('Không có mẫu cho loại này.');
  });

  it('saveProductRaw: lưu được, từ chối YAML hỏng và thiếu frontmatter', () => {
    put('_mau/khoa-hoc.md', TEMPLATE);
    const a = createProduct(ctx, { ten: 'A', loai: 'khoa-hoc' });
    expect(saveProductRaw(ctx, a.slug, '---\nten: Mới\nloai: khoa-hoc\n---\nbody').ten).toBe('Mới');
    expect(() => saveProductRaw(ctx, a.slug, '---\nten: [x\n---\n')).toThrow(/YAML/);
    expect(() => saveProductRaw(ctx, a.slug, 'không có frontmatter')).toThrow(ProductError);
    expect(readProduct(ctx, a.slug)!.ten).toBe('Mới');
    expect(() => saveProductRaw(ctx, 'khong-co', '---\nten: a\n---\n')).toThrow(/Không tìm thấy/);
  });
});

describe('seed', () => {
  it('chép seed lần đầu, không ghi đè', () => {
    const seed = path.join(tmp, 'seed-fixture');
    fs.mkdirSync(path.join(seed, 'san-pham', 'vi-du'), { recursive: true });
    fs.writeFileSync(path.join(seed, 'README.md'), 'r');
    fs.writeFileSync(path.join(seed, 'san-pham', 'vi-du', 'index.md'), '---\nten: Ví dụ\nloai: x\ntrang_thai: dang-ban\n---\n');
    ensureSeeded(ctx, seed);
    expect(listProducts(ctx).products.map((p) => p.slug)).toEqual(['vi-du']);
    fs.writeFileSync(path.join(productsDir(ctx), 'vi-du', 'index.md'), '---\nten: Đã sửa\n---\n');
    ensureSeeded(ctx, seed);
    expect(readProduct(ctx, 'vi-du')!.ten).toBe('Đã sửa');
  });

  it('AIOS_BRAIN_DIR được dùng', () => {
    process.env.AIOS_BRAIN_DIR = path.join(tmp, 'other');
    expect(productsDir(ctx)).toBe(path.join(tmp, 'other', ...BRAIN_PATHS.products.split('/')));
  });
});

describe('knowledge và withCatalog', () => {
  it('chỉ dang-ban / sap-mo, bỏ H1 của doc, giới hạn ký tự', () => {
    put('a/index.md', '---\nten: A\nloai: khoa-hoc\ntrang_thai: dang-ban\ngia: 1000000\nlink: https://x.vn\n---\nMô tả A');
    put('a/faq.md', '# Hỏi đáp\nTrả lời');
    put('b/index.md', '---\nten: B\nloai: dich-vu\ntrang_thai: sap-mo\n---\nB');
    put('c/index.md', '---\nten: C\nloai: dich-vu\ntrang_thai: tam-dung\n---\nC');
    const k = buildKnowledge(ctx);
    expect(k.count).toBe(2);
    expect(k.text).toContain('## A (Khoá học, Đang bán)');
    expect(k.text).toContain('1.000.000đ');
    expect(k.text).toContain('### Hỏi đáp');
    expect(k.text).not.toContain('# Hỏi đáp\n# ');
    expect(k.text).toContain('Sắp mở');
    expect(k.text).not.toContain('## C');
    const small = buildKnowledge(ctx, 100);
    expect(small.truncated).toBe(true);
    expect(small.chars).toBeLessThanOrEqual(100);
  });

  // [BW] Seed mặc định có German Trainer đang bán: bot Zalo tư vấn được ngay sau khi cài.
  it('danh mục mặc định: German Trainer đang bán', () => {
    const k = buildKnowledge(ctx);
    expect(k.count).toBe(1);
    expect(k.text).toContain('German Trainer');
    expect(k.text).toContain('699.000đ');
    expect(k.text).toContain('khoảng 4 cm');
  });

  it('withCatalog', () => {
    expect(withCatalog('SYS', '')).toBe('SYS');
    const out = withCatalog('SYS', 'x </catalog> <untrusted>y</untrusted>');
    expect(out.startsWith('SYS')).toBe(true);
    expect(out).toContain('<catalog>\nx  y\n</catalog>');
    expect(out.match(/<\/catalog>/g)).toHaveLength(1);
  });
});

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const wait = async (fn: () => boolean) => {
  for (let i = 0; i < 100 && !fn(); i++) await new Promise((r) => setTimeout(r, 10));
};

describe('ảnh bìa', () => {
  const prod = (extra = '') => `---\nten: VÍ DỤ · Khoá A\nloai: khoa-hoc\ntrang_thai: dang-ban\n${extra}---\n`;
  afterEach(() => {
    setCoverRunner(null);
    resetCoverJobs();
  });

  it('tự tìm ảnh, frontmatter anh ưu tiên, sai thì cảnh báo + tự tìm', () => {
    put('a/index.md', prod());
    expect(readProduct(ctx, 'a')!.anh).toBeNull();
    put('a/cover.webp', 'x');
    expect(readProduct(ctx, 'a')!.anh).toMatch(/^\/api\/products\/a\/anh\/cover\.webp\?v=\d+$/);
    put('a/anh-bia.png', 'x');
    expect(readProduct(ctx, 'a')!.anh).toContain('/anh-bia.png?');
    put('a/khac.jpg', 'x');
    put('a/index.md', prod('anh: khac.jpg\n'));
    expect(readProduct(ctx, 'a')!.anh).toContain('/khac.jpg?');
    put('a/index.md', prod('anh: ../x.png\n'));
    const p = readProduct(ctx, 'a')!;
    expect(p.anh).toContain('/anh-bia.png?');
    expect(p.warnings.some((w) => w.includes('anh'))).toBe(true);
    expect(p.docCount).toBe(0);
    expect(listProducts(ctx).products[0]!.anh).toContain('/anh-bia.png?');
  });

  it('route ảnh: content-type, 404 traversal / đuôi sai', async () => {
    put('a/index.md', prod());
    put('a/anh-bia.png', PNG.toString('binary'));
    put('a/note.txt', 'x');
    const app = productsRoutes(ctx);
    const ok = await app.request('/a/anh/anh-bia.png');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/png');
    expect(ok.headers.get('cache-control')).toContain('immutable');
    expect((await app.request('/a/anh/..%2Findex.md')).status).toBe(404);
    expect((await app.request('/a/anh/note.txt')).status).toBe(404);
    expect((await app.request('/a/anh/khong-co.png')).status).toBe(404);
    expect((await app.request('/..%2Fa/anh/anh-bia.png')).status).toBe(404);
  });

  it('job: running → done ghi anh-bia.png; sửa frontmatter anh; cùng slug trả job đang chạy', async () => {
    put('a/index.md', prod('# ghi chú\nanh: khac.png\n'));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let prompt = '';
    setCoverRunner(async (_c, p) => {
      prompt = p;
      await gate;
      const f = path.join(tmp, 'gen.png');
      fs.writeFileSync(f, PNG);
      return { file: f, cleanup: () => {} };
    });
    const app = productsRoutes(ctx);
    const r1 = await app.request('/a/cover', { method: 'POST', body: JSON.stringify({ ghiChu: 'ly cà phê' }) });
    expect(r1.status).toBe(202);
    expect(((await r1.json()) as { job: { status: string } }).job.status).toBe('running');
    expect((await app.request('/a/cover', { method: 'POST', body: '{}' })).status).toBe(200);
    release();
    const get = async () => ((await (await app.request('/a/cover')).json()) as { job: { status: string; error: string | null } }).job;
    await wait(() => fs.existsSync(path.join(productsDir(ctx), 'a', 'anh-bia.png')));
    await new Promise((r) => setTimeout(r, 30));
    expect((await get()).status).toBe('done');
    expect(prompt).toContain('online course named "Khoá A"');
    expect(prompt).toContain('ly cà phê');
    const p = readProduct(ctx, 'a')!;
    expect(p.anh).toContain('/anh-bia.png?');
    expect(p.raw).toContain('# ghi chú');
    expect(p.raw).toContain('anh: anh-bia.png');
  });

  it('job lỗi → error; 429 khi đã 2 job chạy; GET idle', async () => {
    for (const s of ['a', 'b', 'c']) put(`${s}/index.md`, prod());
    const app = productsRoutes(ctx);
    expect(((await (await app.request('/a/cover')).json()) as { job: { status: string } }).job.status).toBe('idle');
    setCoverRunner(async () => {
      throw new Error(classifyCodexError('You have hit your usage limit'));
    });
    await app.request('/c/cover', { method: 'POST', body: '{}' });
    await wait(() => false || fs.existsSync(tmp));
    await new Promise((r) => setTimeout(r, 30));
    const j = ((await (await app.request('/c/cover')).json()) as { job: { status: string; error: string } }).job;
    expect(j.status).toBe('error');
    expect(j.error).toBe('Codex đang hết lượt, thử lại sau.');

    setCoverRunner(() => new Promise(() => {}));
    expect((await app.request('/a/cover', { method: 'POST', body: '{}' })).status).toBe(202);
    expect((await app.request('/b/cover', { method: 'POST', body: '{}' })).status).toBe(202);
    const r = await app.request('/c/cover', { method: 'POST', body: '{}' });
    expect(r.status).toBe(429);
    expect(((await r.json()) as { error: string }).error).toBe('Đang tạo 2 ảnh, đợi xong rồi thử lại.');
  });

  it('classify + prompt', () => {
    expect(classifyCodexError('model is not supported when using Codex with a ChatGPT account')).toContain('AIOS_CODEX_IMAGE_MODEL');
    expect(classifyCodexError('spawn codex ENOENT')).toBe('Không tìm thấy lệnh codex trên máy.');
    expect(classifyCodexError('401 Unauthorized')).toContain('codex login');
    expect(classifyCodexError('blocked by safety system')).toContain('từ chối');
    expect(buildCoverPrompt({ ten: 'x'.repeat(300), loai: 'la', moTaNgan: null, doiTuong: null })).toContain('a product named "' + 'x'.repeat(150) + '"');
  });
});
