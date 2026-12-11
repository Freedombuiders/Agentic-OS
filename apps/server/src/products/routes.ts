// /api/products: sản phẩm & dịch vụ trong second brain (xem brain.ts).
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { createProductRequestSchema, generateCoverRequestSchema, saveProductRequestSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { getCoverJob, startCoverJob } from './cover.js';
import { COVER_FILE_RE, ProductError, buildKnowledge, createProduct, ensureSeeded, listProducts, productPath, productsDir, readProduct, saveProductRaw, setProductKey } from './brain.js';
import { safeCatalog } from '../channels/profiles.js';

export function productsRoutes(ctx: ServerContext): Hono {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof ProductError) return c.json({ error: err.message }, err.status);
    ctx.log(`[products] lỗi: ${err instanceof Error ? err.message : 'không rõ'}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  app.get('/', (c) => c.json(listProducts(ctx)));

  app.get('/knowledge', (c) => {
    ensureSeeded(ctx);
    return c.json(buildKnowledge(ctx));
  });

  app.post('/', async (c) => {
    const parsed = createProductRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw new ProductError(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.', 400);
    return c.json({ product: createProduct(ctx, parsed.data) }, 201);
  });

  app.post('/open', async (c) => {
    if (process.platform !== 'darwin' && process.platform !== 'win32') return c.json({ ok: false, error: 'Chỉ mở thư mục tự động được trên macOS và Windows.' }, 400);
    const body = (await c.req.json().catch(() => ({}))) as { slug?: unknown };
    ensureSeeded(ctx);
    const target = typeof body.slug === 'string' && body.slug ? productPath(ctx, body.slug) : productsDir(ctx);
    const ok = await new Promise<boolean>((done) => process.platform === 'win32'
      // explorer.exe trả mã 1 kể cả khi đã mở được: coi mở được là không lỗi spawn
      ? execFile('explorer.exe', [target], { timeout: 10_000 }, (err) => done(!err || typeof err.code === 'number'))
      : execFile('open', [target], { timeout: 10_000 }, (err) => done(!err)));
    return ok ? c.json({ ok: true }) : c.json({ ok: false, error: 'Không mở được thư mục.' }, 500);
  });

  const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

  app.get('/:slug/anh/:file', (c) => {
    const dir = productPath(ctx, c.req.param('slug'));
    const file = c.req.param('file');
    if (!COVER_FILE_RE.test(file)) throw new ProductError('Không tìm thấy ảnh.', 404);
    const full = path.resolve(dir, file);
    if (!full.startsWith(dir + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) throw new ProductError('Không tìm thấy ảnh.', 404);
    const ext = path.extname(file).slice(1).toLowerCase();
    return new Response(new Uint8Array(fs.readFileSync(full)), {
      headers: { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable' },
    });
  });

  app.post('/:slug/cover', async (c) => {
    ensureSeeded(ctx);
    const slug = c.req.param('slug');
    productPath(ctx, slug);
    const parsed = generateCoverRequestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) throw new ProductError(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.', 400);
    if (!readProduct(ctx, slug)) throw new ProductError('Không tìm thấy sản phẩm.', 404);
    const r = startCoverJob(ctx, slug, parsed.data.ghiChu);
    if (!r) return c.json({ error: 'Đang tạo 2 ảnh, đợi xong rồi thử lại.' }, 429);
    return c.json({ job: r.job }, r.started ? 202 : 200);
  });

  app.get('/:slug/cover', (c) => {
    productPath(ctx, c.req.param('slug'));
    return c.json({ job: getCoverJob(c.req.param('slug')) });
  });

  app.get('/:slug', (c) => {
    ensureSeeded(ctx);
    const product = readProduct(ctx, c.req.param('slug'));
    if (!product) throw new ProductError('Không tìm thấy sản phẩm.', 404);
    return c.json({ product });
  });

  /** Gắn sản phẩm vào một brand (ghi khoá `brand` trong frontmatter). brandId null = bỏ gắn. */
  app.put('/:slug/brand', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { brandId?: unknown } | null;
    const id = typeof body?.brandId === 'string' && body.brandId ? body.brandId : null;
    if (id && !(await safeCatalog(ctx)).catalog.brands.some((b) => b.id === id)) throw new ProductError('Không có thương hiệu này.', 404);
    return c.json({ product: setProductKey(ctx, c.req.param('slug'), 'brand', id) });
  });

  app.put('/:slug', async (c) => {
    const parsed = saveProductRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw new ProductError('Nội dung không hợp lệ.', 400);
    return c.json({ product: saveProductRaw(ctx, c.req.param('slug'), parsed.data.raw) });
  });

  return app;
}
