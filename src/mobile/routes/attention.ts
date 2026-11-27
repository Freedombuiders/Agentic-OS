// GET /mobile/attention (read): the "Cần bạn" list, the same items the web home shows. Read only: resolving, approving
// and replying come with T25, each behind its own scope.
import type { MobileAttentionItem, MobileAttentionResponse } from '../../../packages/api-types/src/index.js';
import type { AttentionItem } from '../../core/types.js';
import type { MobileRouteContext, createMobileRouter } from './index.js';

const MAX_ITEMS = 200;

export const attentionJson = (a: AttentionItem): MobileAttentionItem => ({
  key: a.key,
  kind: a.kind,
  title: a.title,
  detail: a.detail ?? null,
  severity: a.severity,
  taskId: a.taskId ?? null,
  moduleId: a.moduleId ?? null,
  createdAt: a.createdAt,
});

export function attentionRoutes(r: ReturnType<typeof createMobileRouter>, ctx: MobileRouteContext): void {
  r.get('/mobile/attention', 'read', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ items: ctx.attention.list().slice(0, MAX_ITEMS).map(attentionJson) } satisfies MobileAttentionResponse);
  });
}
