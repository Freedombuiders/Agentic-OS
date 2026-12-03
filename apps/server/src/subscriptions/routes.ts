// Gói dịch vụ chủ đang trả tiền + chế độ dự phòng trả theo lượt. Lưu JSON trong bảng settings.
import { Hono } from 'hono';
import { z } from 'zod';
import type { ServerContext } from '../context.js';

const K_LIST = 'subscriptions.list';
const K_FALLBACK = 'subscriptions.fallback';

const subSchema = z.object({
  id: z.string().min(1).max(64),
  service: z.string().trim().min(1).max(80),
  plan: z.string().trim().max(80).default(''),
  monthlyUsd: z.number().min(0).max(1_000_000),
  renewsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).default(''),
  usedBy: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
});
const fallbackSchema = z.object({ allow: z.boolean(), monthlyCapUsd: z.number().min(0).max(1_000_000), askBeforeOver: z.boolean() });
const defaultFallback = { allow: false, monthlyCapUsd: 20, askBeforeOver: true };

/** Mount tại /api/subscriptions. */
export function subscriptionsRoutes(ctx: ServerContext): Hono {
  const r = new Hono();
  const get = (k: string): string | undefined => (ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as { value: string } | undefined)?.value;
  const put = (k: string, v: unknown) =>
    ctx.db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v));
  const read = <T>(k: string, fallback: T): T => {
    try { const v = get(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
  };

  r.get('/', (c) => c.json({
    subscriptions: read<unknown[]>(K_LIST, []),
    fallback: { ...defaultFallback, ...read<object>(K_FALLBACK, {}) },
  }));

  r.put('/', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = z.object({ subscriptions: z.array(subSchema).max(200).optional(), fallback: fallbackSchema.optional() }).safeParse(body);
    if (!parsed.success) return c.json({ error: 'Invalid subscriptions data.' }, 400);
    if (parsed.data.subscriptions) put(K_LIST, parsed.data.subscriptions);
    if (parsed.data.fallback) put(K_FALLBACK, parsed.data.fallback);
    return c.json({
      subscriptions: read<unknown[]>(K_LIST, []),
      fallback: { ...defaultFallback, ...read<object>(K_FALLBACK, {}) },
    });
  });

  return r;
}
