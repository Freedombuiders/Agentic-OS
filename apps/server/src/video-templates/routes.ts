// /api/video-templates: Kho Template Video (video gốc + phân tích rea-video + mẫu đã clone).
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import type { ServerContext } from '../context.js';
import {
  VideoTemplateError,
  addTemplateSample,
  analyzeVideoTemplate,
  createVideoTemplate,
  deleteVideoTemplate,
  getVideoTemplate,
  listVideoTemplates,
  resolveTemplateMediaFile,
  updateVideoTemplate,
} from './service.js';

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.md': 'text/markdown; charset=utf-8',
};

function mimeOf(filePath: string): string {
  return MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

function streamMediaResponse(filePath: string, rangeHeader: string | undefined): Response {
  const stat = fs.statSync(filePath);
  const contentType = mimeOf(filePath);
  if (rangeHeader) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
    if (m) {
      const start = Math.min(Number(m[1]), stat.size - 1);
      const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
      const chunkSize = Math.max(0, end - start + 1);
      const stream = fs.createReadStream(filePath, { start, end });
      return new Response(Readable.toWeb(stream) as ReadableStream, {
        status: 206,
        headers: {
          'content-type': contentType,
          'content-range': `bytes ${start}-${end}/${stat.size}`,
          'accept-ranges': 'bytes',
          'content-length': String(chunkSize),
          'cache-control': 'private, max-age=60',
        },
      });
    }
  }
  const stream = fs.createReadStream(filePath);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: {
      'content-type': contentType,
      'accept-ranges': 'bytes',
      'content-length': String(stat.size),
      'cache-control': 'private, max-age=60',
    },
  });
}

/** Mount tại /api/video-templates. */
export function videoTemplatesRoutes(ctx: ServerContext): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof VideoTemplateError) return c.json({ error: e.message }, e.status);
    ctx.log(`video-templates: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  r.get('/', async (c) => {
    const templates = await listVideoTemplates(ctx, {
      q: c.req.query('q') || undefined,
      category: c.req.query('category') || undefined,
      status: c.req.query('status') || undefined,
      tag: c.req.query('tag') || undefined,
      lang: c.req.query('lang') || undefined,
    });
    return c.json({ templates });
  });

  r.post('/', async (c) => {
    const template = await createVideoTemplate(ctx, await c.req.json().catch(() => null));
    return c.json({ template }, 201);
  });

  r.get('/:id', async (c) => c.json({ template: await getVideoTemplate(ctx, c.req.param('id')) }));

  r.patch('/:id', async (c) => {
    const template = await updateVideoTemplate(ctx, c.req.param('id'), await c.req.json().catch(() => null));
    return c.json({ template });
  });

  r.delete('/:id', async (c) => {
    await deleteVideoTemplate(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });

  r.post('/:id/analyze', async (c) => {
    const template = await analyzeVideoTemplate(ctx, c.req.param('id'));
    return c.json({ template });
  });

  r.post('/:id/samples', async (c) => {
    const template = await addTemplateSample(ctx, c.req.param('id'), await c.req.json().catch(() => null));
    return c.json({ template });
  });

  r.get('/:id/media/source', async (c) => {
    const tpl = await getVideoTemplate(ctx, c.req.param('id'));
    const f = resolveTemplateMediaFile(tpl, 'source');
    if (!f) return c.json({ error: 'Chưa có video gốc.' }, 404);
    return streamMediaResponse(f, c.req.header('range'));
  });

  r.get('/:id/media/contact-sheet', async (c) => {
    const tpl = await getVideoTemplate(ctx, c.req.param('id'));
    const f = resolveTemplateMediaFile(tpl, 'contact-sheet');
    if (!f) return c.json({ error: 'Chưa có ảnh contact sheet.' }, 404);
    return streamMediaResponse(f, c.req.header('range'));
  });

  r.get('/:id/media/shot/:name', async (c) => {
    const tpl = await getVideoTemplate(ctx, c.req.param('id'));
    const f = resolveTemplateMediaFile(tpl, 'shot', c.req.param('name'));
    if (!f) return c.json({ error: 'Không thấy ảnh shot.' }, 404);
    return streamMediaResponse(f, c.req.header('range'));
  });

  r.get('/:id/media/sample/:sampleId/:fileType', async (c) => {
    const tpl = await getVideoTemplate(ctx, c.req.param('id'));
    const f = resolveTemplateMediaFile(tpl, 'sample', `${c.req.param('sampleId')}/${c.req.param('fileType')}`);
    if (!f) return c.json({ error: 'Không thấy file mẫu.' }, 404);
    return streamMediaResponse(f, c.req.header('range'));
  });

  return r;
}
