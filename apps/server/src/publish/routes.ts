// /api/brands: kênh + đường đăng của brand, kho tài sản, nhật ký đăng, đăng từ giao diện. docs/BRAND-PUBLISHING.md
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import { BRAND_ASSET_KINDS, brandPublishSchema, type BrandAssetKind } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { brandAssets, expandHome, mediaOf } from './assets.js';
import { allRoutes, brandPublish, brandTargets, listRequests, needBrand, PublishError, refreshRequest } from './service.js';

const TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
};

/** Tệp nằm trong một thư mục tài sản brand đã khai báo (đã giải symlink cả hai phía). */
export function inBrandFolder(folders: string[], file: string): boolean {
  let real: string;
  try { real = fs.realpathSync(file); } catch { return false; }
  return folders.some((f) => {
    let root: string;
    try { root = fs.realpathSync(expandHome(f)); } catch { return false; }
    const rel = path.relative(root, real);
    return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  });
}

export function publishRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.onError((e, c) => {
    if (e instanceof PublishError) return c.json({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
    if ((e as { name?: string }).name === 'ZodError') return c.json({ error: (e as { issues?: Array<{ message: string }> }).issues?.[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    ctx.log(`brands: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/routes', async (c) => c.json({ routes: await allRoutes(ctx) }));

  r.get('/:id/targets', async (c) => c.json(await brandTargets(ctx, c.req.param('id'))));

  r.get('/:id/assets', async (c) => {
    const kindRaw = c.req.query('kind');
    const kind = (BRAND_ASSET_KINDS as readonly string[]).includes(kindRaw ?? '') ? kindRaw as BrandAssetKind : undefined;
    return c.json(brandAssets(ctx, await needBrand(ctx, c.req.param('id')), { kind, q: c.req.query('q'), limit: Math.min(1000, Number(c.req.query('limit')) || 300) }));
  });

  /** Xem trước một tệp trong thư mục tài sản đã khai báo của brand (không đọc được tệp ngoài các thư mục đó). */
  r.get('/:id/asset-file', async (c) => {
    const brand = await needBrand(ctx, c.req.param('id'));
    const file = c.req.query('path') ?? '';
    const type = TYPES[path.extname(file).toLowerCase()];
    if (!file || !path.isAbsolute(file) || !type || !mediaOf(file)) throw new PublishError('Tệp không hợp lệ.');
    if (!inBrandFolder(brand.library.folders.map((f) => f.path), file)) throw new PublishError('Tệp không nằm trong thư mục tài sản của brand.', 403);
    const st = fs.statSync(file);
    return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, {
      headers: { 'content-type': type, 'content-length': String(st.size), 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=300', 'content-security-policy': "default-src 'none'" },
    });
  });

  r.get('/:id/publish-log', async (c) => c.json({ requests: await listRequests(ctx, { brandId: c.req.param('id'), channelId: c.req.query('channelId'), limit: Number(c.req.query('limit')) || 50 }) }));

  r.post('/:id/publish', async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const input = brandPublishSchema.parse({ ...(body ?? {}), brandId: c.req.param('id') });
    return c.json(await brandPublish(ctx, input, 'owner'));
  });

  r.post('/requests/:rid/refresh', async (c) => c.json({ request: await refreshRequest(ctx, c.req.param('rid')) }));

  return r;
}
