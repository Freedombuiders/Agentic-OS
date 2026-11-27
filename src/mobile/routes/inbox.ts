// T25: the Zalo inbox on the phone. Every route is a thin layer over care's own owner routes, reached in process
// through care's `ownerApi` (modules/care/server/api/owner-api.ts): the same validation, read gate, dispatch gate,
// exact-revision approval, idempotent reply and handoff/pause rules as the dashboard. Nothing here touches care's
// tables or the core /api/* routes. The phone acts as the owner, recorded as "điện thoại <label>" (care's approvedBy
// and the core audit log).
//
//   GET  /mobile/inbox?filter=all|unread|unanswered&cursor=   read
//   GET  /mobile/inbox/:id                                     read
//   GET  /mobile/inbox/:id/messages?before=|after=             read     40 at a time, oldest first
//   GET  /mobile/inbox/:id/draft                               read     the bot draft waiting, if any
//   POST /mobile/drafts/:id/approve { expectedRevision, text? } approve  text = "Sửa rồi gửi" (edit, then approve that revision)
//   POST /mobile/drafts/:id/discard                            approve
//   POST /mobile/inbox/:id/send { clientRequestId, text }      reply    text only in this version
//   PUT  /mobile/inbox/:id/mode { mode: auto|draft|off }       approve
import type { Context } from 'hono';
import { z } from 'zod';
import type {
  MobileBotLabel, MobileBotMode, MobileConversation, MobileConversationResponse, MobileDraft, MobileDraftActionResponse,
  MobileDraftResponse, MobileInboxResponse, MobileMessage, MobileMessagesResponse, MobileSendResponse,
} from '../../../packages/api-types/src/index.js';
import { mobileError, type MobileEnv } from '../auth.js';
import type { DeviceRow } from '../devices.js';
import type { MobileRouteContext, createMobileRouter } from './index.js';

/** What src/mobile needs from care (structurally the care module's `provides().ownerApi`). */
export interface CareOwnerPort {
  request(actor: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown): Promise<{ status: number; body: unknown }>;
  messageCursor(sentAtMs: number, messageId: string): string;
}

export const MESSAGES_PAGE = 40;
const INBOX_PAGE = 30;
const MAX_TEXT = 4000;

/** Who acted, as recorded by care (approvedBy) and the core audit log. */
export const phoneActor = (d: DeviceRow): string => `điện thoại ${d.label}`;

const enc = encodeURIComponent;
const CURSOR = /^[A-Za-z0-9_-]{1,512}$/;
const ID = z.string().min(1).max(256);

type Care = { body: any; status: number };

/** care's error envelope → the gateway's, in Vietnamese. 403 stays reserved for "this phone lacks the scope". */
function careError(c: Context<MobileEnv>, res: Care) {
  const code: string = typeof res.body?.code === 'string' ? res.body.code : '';
  if (res.status === 404) return mobileError(c, 404, 'not_found', 'Không tìm thấy cuộc chat hoặc nháp này (có thể đã được xử lý).');
  if (code === 'STALE_REVISION') {
    return mobileError(c, 409, 'stale_revision', 'Nháp đã được sửa hoặc thay bằng bản mới hơn. Tải lại để xem bản mới rồi duyệt lại.', {
      currentRevision: typeof res.body?.currentRevision === 'number' ? res.body.currentRevision : null,
    });
  }
  if (code === 'DUPLICATE_REQUEST_PAYLOAD_MISMATCH') return mobileError(c, 409, 'duplicate_request', 'Mã yêu cầu này đã dùng cho một tin khác.');
  if (code === 'SEND_DISABLED' || code === 'ACCOUNT_FROZEN' || code === 'FENCING_REJECTED' || code === 'UNRESOLVED_UNCERTAINTY') {
    return mobileError(c, 409, 'send_blocked', 'Máy đang không cho gửi tin ở tài khoản này. Xem trên máy tính.', { reason: code });
  }
  if (res.status === 409) return mobileError(c, 409, 'conflict', 'Trạng thái trên máy đã đổi (nháp đã được gửi hoặc bỏ). Tải lại rồi thử lại.');
  if (res.status === 429) return mobileError(c, 429, 'rate_limited', 'Gửi quá nhanh. Thử lại sau ít phút.');
  if (res.status === 400 || res.status === 422) return mobileError(c, 400, 'bad_request', 'Yêu cầu không hợp lệ.');
  return mobileError(c, 503, 'care_unavailable', 'Hộp thư trên máy chưa sẵn sàng. Thử lại sau.');
}

const MODES: readonly MobileBotMode[] = ['auto', 'draft', 'off'];
const LABELS: readonly MobileBotLabel[] = ['review', 'active', 'yielded', 'handoff', 'none'];

/**
 * What the bot does in this conversation, in the per-conversation switch's words (off / draft / auto), from care's bot
 * panel: the switch as stored (`aiMode`, null = not set here) over the effective rule (observe / draft / auto).
 */
export function effectiveMode(panel: any): MobileBotMode {
  const stored = panel?.aiMode;
  const rule = panel?.effective?.mode;
  if (stored === 'off' || !rule || rule === 'observe') return 'off';
  if (stored === 'draft') return 'draft';
  return MODES.includes(rule) ? rule : 'off';
}

export function conversationJson(d: any): MobileConversation {
  const wf = d?.workflow ?? {};
  const label: MobileBotLabel = LABELS.includes(wf.bot?.label) ? wf.bot.label : 'none';
  const preview = d?.lastMessagePreview ?? null;
  return {
    id: String(d.id),
    title: String(d.title ?? ''),
    channel: String(d.channel ?? ''),
    isGroup: d.kind === 'group' || d.kind === 'topic',
    preview: preview ? String(preview.text ?? '') : null,
    previewFromCustomer: preview?.senderRole === 'customer',
    lastActivityAt: new Date(Number(d.lastActivityMs ?? 0)).toISOString(),
    unread: Boolean(d.localUnread),
    waiting: d.waitingSinceMs !== null && d.waitingSinceMs !== undefined,
    label,
    pendingDrafts: Number(wf.pendingDrafts ?? 0),
    paused: Boolean(d.isPaused),
    revision: Number(d.revision ?? 0),
  };
}

function messageJson(m: any): MobileMessage {
  const att = m?.metadata?.attachments;
  return {
    id: String(m.id),
    direction: m.direction === 'out' ? 'out' : 'in',
    senderRole: m.senderRole,
    senderName: m.senderName ?? null,
    text: String(m.text ?? ''),
    hasAttachments: Array.isArray(att) && att.length > 0,
    deleted: Boolean(m.deleted),
    sentAt: new Date(Number(m.sentAtMs)).toISOString(),
  };
}

function draftJson(d: any): MobileDraft {
  return {
    id: String(d.id),
    conversationId: String(d.conversationId),
    text: String(d.text ?? ''),
    revision: Number(d.payloadRevision),
    status: d.status === 'needs_review' ? 'needs_review' : 'draft',
    reason: typeof d.reviewReason === 'string' && d.reviewReason ? d.reviewReason : null,
    createdAt: new Date(Number(d.createdAtMs)).toISOString(),
  };
}

const draftAction = (d: any): MobileDraftActionResponse => ({ id: String(d.id), status: String(d.status), revision: Number(d.payloadRevision) });

const approveInput = z.object({ expectedRevision: z.number().int().min(1), text: z.string().max(MAX_TEXT).optional() }).strict();
const sendInput = z.object({ clientRequestId: z.string().min(8).max(100).regex(/^[A-Za-z0-9_.:-]+$/), text: z.string().max(MAX_TEXT) }).strict();
const modeInput = z.object({ mode: z.enum(['auto', 'draft', 'off']) }).strict();

async function readBody<T>(c: Context<MobileEnv>, schema: z.ZodType<T>): Promise<T | null> {
  const raw = await c.req.json().catch(() => undefined);
  const parsed = schema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : null;
}

export function inboxRoutes(r: ReturnType<typeof createMobileRouter>, ctx: MobileRouteContext): void {
  const care = (c: Context<MobileEnv>): CareOwnerPort | Response => {
    const port = ctx.care?.();
    return port ?? mobileError(c, 503, 'care_unavailable', 'Module Chăm khách chưa bật trên máy.');
  };
  const audit = (d: DeviceRow, action: string, target: string, detail: Record<string, unknown> = {}) =>
    ctx.audit?.({ actor: phoneActor(d), action, target, detail: { deviceId: d.id, ...detail } });
  const id = (c: Context<MobileEnv>): string | null => {
    const v = ID.safeParse(c.req.param('id'));
    return v.success ? v.data : null;
  };

  r.get('/mobile/inbox', 'read', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const filter = c.req.query('filter') ?? 'all';
    const cursor = c.req.query('cursor');
    if (!['all', 'unread', 'unanswered'].includes(filter) || (cursor && !CURSOR.test(cursor))) return mobileError(c, 400, 'bad_request', 'Bộ lọc không hợp lệ.');
    const q = new URLSearchParams({ limit: String(INBOX_PAGE) });
    if (filter === 'unread') q.set('unread', 'true');
    if (filter === 'unanswered') q.set('waiting', 'true');
    if (cursor) q.set('cursor', cursor);
    const res = await port.request(phoneActor(c.var.device), 'GET', `/conversations?${q}`);
    if (res.status !== 200) return careError(c, res);
    const body = res.body as { items?: unknown[]; nextCursor?: string | null };
    return c.json({ items: (body.items ?? []).map(conversationJson), nextCursor: body.nextCursor ?? null } satisfies MobileInboxResponse);
  });

  /** The conversation row plus its bot mode (care's bot panel; a group or a channel without AI reads as off). */
  const detail = async (c: Context<MobileEnv>, port: CareOwnerPort, conv: string, row?: unknown) => {
    const actor = phoneActor(c.var.device);
    const res = row === undefined ? await port.request(actor, 'GET', `/conversations/${enc(conv)}`) : { status: 200, body: row };
    if (res.status !== 200) return careError(c, res);
    const panel = await port.request(actor, 'GET', `/conversations/${enc(conv)}/bot`);
    const mode = panel.status === 200 ? effectiveMode(panel.body) : 'off';
    return c.json({ conversation: conversationJson(res.body), mode } satisfies MobileConversationResponse);
  };

  r.get('/mobile/inbox/:id', 'read', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const conv = id(c);
    if (!conv) return mobileError(c, 400, 'bad_request', 'Mã cuộc chat không hợp lệ.');
    return detail(c, port, conv);
  });

  r.get('/mobile/inbox/:id/messages', 'read', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const conv = id(c);
    const before = c.req.query('before');
    const after = c.req.query('after');
    if (!conv || (before && after) || (before && !CURSOR.test(before)) || (after && !CURSOR.test(after))) {
      return mobileError(c, 400, 'bad_request', 'Tham số không hợp lệ.');
    }
    const q = new URLSearchParams({ limit: String(MESSAGES_PAGE) });
    if (before) q.set('before', before);
    if (after) q.set('after', after);
    const res = await port.request(phoneActor(c.var.device), 'GET', `/conversations/${enc(conv)}/messages?${q}`);
    if (res.status !== 200) return careError(c, res);
    const page = res.body as { items?: any[]; olderCursor?: string | null };
    const newestFirst = page.items ?? [];
    const newest = newestFirst[0];
    const items = [...newestFirst].reverse().map(messageJson);
    return c.json({
      items,
      // an `after` page says nothing about older messages: the phone keeps the cursor it had
      olderCursor: after ? null : (page.olderCursor ?? null),
      // poll from the newest message the phone now has; with nothing new, keep polling from where it was
      newerCursor: newest ? port.messageCursor(Number(newest.sentAtMs), String(newest.id)) : (after ?? null),
    } satisfies MobileMessagesResponse);
  });

  r.get('/mobile/inbox/:id/draft', 'read', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const conv = id(c);
    if (!conv) return mobileError(c, 400, 'bad_request', 'Mã cuộc chat không hợp lệ.');
    const res = await port.request(phoneActor(c.var.device), 'GET', `/conversations/${enc(conv)}/drafts`);
    if (res.status !== 200) return careError(c, res);
    const first = (res.body as { items?: any[] }).items?.[0];
    return c.json({ draft: first ? draftJson(first) : null } satisfies MobileDraftResponse);
  });

  r.post('/mobile/drafts/:id/approve', 'approve', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const draft = id(c);
    const body = await readBody(c, approveInput);
    if (!draft || !body) return mobileError(c, 400, 'bad_request', 'Cần số bản nháp đang xem (expectedRevision).');
    const actor = phoneActor(c.var.device);
    const before = await port.request(actor, 'GET', `/drafts/${enc(draft)}`);
    if (before.status !== 200) return careError(c, before);
    let revision = body.expectedRevision;
    let edited = false;
    if (body.text !== undefined) {
      if (!body.text.trim()) return mobileError(c, 400, 'bad_request', 'Tin nhắn trống.');
      // "Sửa rồi gửi": the edit becomes the next revision (stale base → 409), then exactly that revision is approved
      const patched = await port.request(actor, 'PATCH', `/drafts/${enc(draft)}`, { expectedRevision: revision, text: body.text });
      if (patched.status !== 200) return careError(c, patched);
      edited = Number((patched.body as any).payloadRevision) !== revision;
      revision = Number((patched.body as any).payloadRevision);
    }
    const res = await port.request(actor, 'POST', `/drafts/${enc(draft)}/approve`, { expectedRevision: revision });
    if (res.status !== 200) return careError(c, res);
    // a repeated tap on an already approved revision is answered the same, but only the first one is an action
    if ((before.body as any)?.status === 'draft' || edited) audit(c.var.device, 'mobile.draft_approved', draft, { revision, edited });
    return c.json(draftAction(res.body));
  });

  r.post('/mobile/drafts/:id/discard', 'approve', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const draft = id(c);
    if (!draft) return mobileError(c, 400, 'bad_request', 'Mã nháp không hợp lệ.');
    const res = await port.request(phoneActor(c.var.device), 'POST', `/drafts/${enc(draft)}/discard`, {});
    if (res.status !== 200) return careError(c, res);
    audit(c.var.device, 'mobile.draft_discarded', draft);
    return c.json(draftAction(res.body));
  });

  r.post('/mobile/inbox/:id/send', 'reply', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const conv = id(c);
    const body = await readBody(c, sendInput);
    if (!conv || !body) return mobileError(c, 400, 'bad_request', 'Cần nội dung tin và mã yêu cầu (clientRequestId).');
    if (!body.text.trim()) return mobileError(c, 400, 'bad_request', 'Tin nhắn trống.');
    // the request id is scoped to this phone, so it can never collide with one made by the dashboard or another phone
    const clientRequestId = `m:${c.var.device.id}:${body.clientRequestId}`;
    const res = await port.request(phoneActor(c.var.device), 'POST', `/conversations/${enc(conv)}/replies`, { clientRequestId, text: body.text });
    if (res.status !== 202) return careError(c, res);
    const out = res.body as { intentId: string; duplicate: boolean; intent?: { status?: string } };
    if (!out.duplicate) audit(c.var.device, 'mobile.reply_sent', conv, { intentId: out.intentId });
    return c.json({ intentId: String(out.intentId), status: String(out.intent?.status ?? 'pending'), duplicate: Boolean(out.duplicate) } satisfies MobileSendResponse, 202);
  });

  r.put('/mobile/inbox/:id/mode', 'approve', async (c) => {
    const port = care(c);
    if (port instanceof Response) return port;
    const conv = id(c);
    const body = await readBody(c, modeInput);
    if (!conv || !body) return mobileError(c, 400, 'bad_request', 'Chế độ phải là auto, draft hoặc off.');
    const res = await port.request(phoneActor(c.var.device), 'PUT', `/conversations/${enc(conv)}/ai`, { mode: body.mode });
    if (res.status !== 200) return careError(c, res);
    audit(c.var.device, 'mobile.mode_changed', conv, { mode: body.mode });
    return detail(c, port, conv, res.body);
  });
}
