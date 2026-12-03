import { Hono } from 'hono';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import { parseDateInput } from './dates.js';
import { SCRAPERS, detectPlatform, scrape, scrapeVideo, scraperPlatforms, scraperStatuses } from './index.js';
import { ScraperError, type ScrapedPost } from './types.js';

const date = z.string().max(40).refine((v) => parseDateInput(v) !== null, 'Ngày không đọc được (dùng YYYY-MM-DD hoặc "7 days").');
const runSchema = z.object({
  /** Bỏ trống thì tự nhận từ từng link. */
  platform: z.string().refine((p) => p in SCRAPERS, 'Nền tảng chưa hỗ trợ.').optional(),
  startUrls: z.array(z.string().min(1).max(500)).min(1).max(20),
  resultsLimit: z.number().int().min(1).max(500).optional(),
  onlyPostsNewerThan: date.optional(),
  onlyPostsOlderThan: date.optional(),
  includeReels: z.boolean().optional(),
});

const STATUS: Record<ScraperError['code'], 400 | 500 | 503 | 504> = { BAD_URL: 400, NOT_INSTALLED: 503, BLOCKED: 503, TIMEOUT: 504, FAILED: 500 };

/** Mount tại /api/scrapers. */
export function scrapersRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  r.get('/status', (c) => c.json({ statuses: scraperStatuses(), platforms: scraperPlatforms() }));
  r.post('/run', async (c) => {
    const body = runSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: body.error.issues[0]?.message ?? 'Yêu cầu không hợp lệ.' }, 400);
    const b = body.data;
    const now = Date.now();
    const items: ScrapedPost[] = [];
    const errors: { url: string; error: string }[] = [];
    let firstCode: ScraperError['code'] | null = null;
    for (const url of b.startUrls) {
      try {
        const platform = b.platform ?? detectPlatform(url);
        if (!platform) throw new ScraperError(`Không nhận ra nền tảng của link "${url.slice(0, 80)}". Thêm trường platform.`, 'BAD_URL');
        items.push(...(await scrape(platform, {
          url, resultsLimit: b.resultsLimit, includeReels: b.includeReels,
          newerThan: b.onlyPostsNewerThan ? parseDateInput(b.onlyPostsNewerThan, now) : null,
          olderThan: b.onlyPostsOlderThan ? parseDateInput(b.onlyPostsOlderThan, now) : null,
        })));
      } catch (e) {
        if (e instanceof ScraperError) firstCode ??= e.code;
        else ctx.log(`scrapers: ${(e as Error).message}`);
        errors.push({ url, error: e instanceof ScraperError ? e.message : 'Lỗi không rõ khi cào.' });
      }
    }
    // mọi link đều lỗi: trả mã lỗi theo lỗi đầu tiên; còn lại trả 200 kèm danh sách lỗi
    if (!items.length && errors.length) return c.json({ error: errors[0]!.error, items, errors }, STATUS[firstCode ?? 'FAILED']);
    return c.json({ items, errors });
  });
  r.post('/video', async (c) => {
    const body = z.object({ url: z.string().min(1).max(500) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'Thiếu link video.' }, 400);
    try {
      return c.json({ item: await scrapeVideo(body.data.url) });
    } catch (e) {
      if (e instanceof ScraperError) return c.json({ error: e.message }, STATUS[e.code]);
      ctx.log(`scrapers: ${(e as Error).message}`);
      return c.json({ error: 'Lỗi không rõ khi đọc video.' }, 500);
    }
  });
  return r;
}
