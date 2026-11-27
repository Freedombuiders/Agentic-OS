// GET /mobile/attention (read): the "Cần bạn" list, the same items the web home shows, each with where tapping it leads
// on the phone. POST /mobile/attention/:key/resolve (approve): the owner dismisses an item ("Để sau" / done), the same
// as on the web home. Approving a draft goes through /mobile/drafts/* (inbox.ts), never through here.
import type { MobileAttentionItem, MobileAttentionResponse, MobileTarget } from '../../../packages/api-types/src/index.js';
import type { AttentionItem } from '../../core/types.js';
import { mobileError } from '../auth.js';
import { phoneActor } from './inbox.js';
import type { MobileRouteContext, createMobileRouter } from './index.js';

const MAX_ITEMS = 200;
const CARE_INBOX_LINK = /^\/m\/care\/inbox\/([^/?#]+)$/;

/** Where an item leads on the phone: a care conversation (draft, handoff, "bạn xem giúp") or just the list. */
export function targetOf(a: Pick<AttentionItem, 'link'> | undefined): MobileTarget {
  const m = a?.link ? CARE_INBOX_LINK.exec(a.link) : null;
  if (!m) return { type: 'attention' };
  try {
    return { type: 'conversation', conversationId: decodeURIComponent(m[1]!) };
  } catch {
    return { type: 'attention' };
  }
}

export const attentionJson = (a: AttentionItem): MobileAttentionItem => ({
  key: a.key,
  kind: a.kind,
  title: a.title,
  detail: a.detail ?? null,
  severity: a.severity,
  taskId: a.taskId ?? null,
  moduleId: a.moduleId ?? null,
  createdAt: a.createdAt,
  target: targetOf(a),
});

export function attentionRoutes(r: ReturnType<typeof createMobileRouter>, ctx: MobileRouteContext): void {
  r.get('/mobile/attention', 'read', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ items: ctx.attention.list().slice(0, MAX_ITEMS).map(attentionJson) } satisfies MobileAttentionResponse);
  });

  r.post('/mobile/attention/:key/resolve', 'approve', (c) => {
    const key = c.req.param('key');
    if (!ctx.attention.resolve) return mobileError(c, 503, 'unavailable', 'Máy chưa hỗ trợ việc này.');
    if (!key || key.length > 300 || !ctx.attention.list().some((a) => a.key === key)) return mobileError(c, 404, 'not_found', 'Việc này không còn trong danh sách.');
    ctx.attention.resolve(key);
    ctx.audit?.({ actor: phoneActor(c.var.device), action: 'mobile.attention_resolved', target: key, detail: { deviceId: c.var.device.id } });
    return c.json({ ok: true });
  });
}
