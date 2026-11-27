/**
 * The computer's inbox routes (T25), faked with the same rules the real one keeps: approve only the revision shown
 * (409 stale_revision otherwise), one message per clientRequestId, drafts gone once approved or discarded.
 * Plug into fakeMachine({ handle: inbox.handle }).
 */
import type { MobileConversation, MobileDraft, MobileMessage } from '../../../packages/api-types/src/index';
import type { FakeHandler } from './fake-machine';

export const conversation = (over: Partial<MobileConversation> = {}): MobileConversation => ({
  id: 'c1', title: 'Chị Lan', channel: 'zalo', isGroup: false, preview: 'Áo len còn size M không?', previewFromCustomer: true,
  lastActivityAt: '2026-11-27T09:00:00.000Z', unread: true, waiting: true, label: 'review', pendingDrafts: 1, paused: false, revision: 3, ...over,
});

export const message = (over: Partial<MobileMessage> = {}): MobileMessage => ({
  id: 'm1', direction: 'in', senderRole: 'customer', senderName: null, text: 'Áo len còn size M không?', hasAttachments: false, deleted: false,
  sentAt: '2026-11-27T09:00:00.000Z', ...over,
});

export const draft = (over: Partial<MobileDraft> = {}): MobileDraft => ({
  id: 'd1', conversationId: 'c1', text: 'Dạ còn size M ạ', revision: 1, status: 'draft', reason: null, createdAt: '2026-11-27T09:00:05.000Z', ...over,
});

export function fakeInbox(init: { conversations?: MobileConversation[]; messages?: MobileMessage[]; draft?: MobileDraft | null; mode?: 'auto' | 'draft' | 'off' } = {}) {
  const state = {
    conversations: init.conversations ?? [conversation()],
    messages: init.messages ?? [message()],
    draft: init.draft === undefined ? draft() : init.draft,
    mode: init.mode ?? 'draft' as 'auto' | 'draft' | 'off',
    approved: [] as Array<{ id: string; revision: number; text: string }>,
    discarded: [] as string[],
    sent: new Map<string, string>(),
    failSend: 0,
    resolved: [] as string[],
    pushTokens: [] as unknown[],
    pushRefs: new Map<string, unknown>(),
  };
  const cursor = (m: MobileMessage) => `cur-${m.id}`;
  const err = (status: number, code: string, extra: Record<string, unknown> = {}) => ({ status, body: { error: { code, message: code, ...extra } } });

  const handle: FakeHandler = (method, url, body) => {
    const p = url.pathname;
    let m: RegExpExecArray | null;
    if (method === 'GET' && p === '/mobile/inbox') {
      const f = url.searchParams.get('filter') ?? 'all';
      const items = state.conversations.filter((c) => f === 'all' || (f === 'unread' ? c.unread : c.waiting));
      return { status: 200, body: { items, nextCursor: null } };
    }
    if ((m = /^\/mobile\/inbox\/([^/]+)$/.exec(p)) && method === 'GET') {
      const c = state.conversations.find((x) => x.id === decodeURIComponent(m![1]!));
      return c ? { status: 200, body: { conversation: c, mode: state.mode } } : err(404, 'not_found');
    }
    if ((m = /^\/mobile\/inbox\/([^/]+)\/messages$/.exec(p))) {
      const after = url.searchParams.get('after');
      const sorted = [...state.messages].sort((a, b) => (a.sentAt < b.sentAt ? -1 : 1));
      const from = after ? sorted.findIndex((x) => cursor(x) === after) + 1 : 0;
      const items = sorted.slice(from);
      const newest = sorted[sorted.length - 1];
      return { status: 200, body: { items, olderCursor: null, newerCursor: newest ? cursor(newest) : after } };
    }
    if ((m = /^\/mobile\/inbox\/([^/]+)\/draft$/.exec(p))) return { status: 200, body: { draft: state.draft } };
    if ((m = /^\/mobile\/drafts\/([^/]+)\/approve$/.exec(p)) && method === 'POST') {
      const d = state.draft;
      if (!d || d.id !== decodeURIComponent(m[1]!)) return err(404, 'not_found');
      if (body.expectedRevision !== d.revision) return err(409, 'stale_revision', { currentRevision: d.revision });
      const text = typeof body.text === 'string' ? body.text : d.text;
      const revision = typeof body.text === 'string' ? d.revision + 1 : d.revision;
      state.approved.push({ id: d.id, revision, text });
      state.draft = null;
      return { status: 200, body: { id: d.id, status: 'pending', revision } };
    }
    if ((m = /^\/mobile\/drafts\/([^/]+)\/discard$/.exec(p)) && method === 'POST') {
      const d = state.draft;
      if (!d) return err(404, 'not_found');
      state.discarded.push(d.id);
      state.draft = null;
      return { status: 200, body: { id: d.id, status: 'discarded', revision: d.revision } };
    }
    if ((m = /^\/mobile\/inbox\/([^/]+)\/send$/.exec(p)) && method === 'POST') {
      if (state.failSend > 0) { state.failSend -= 1; return err(500, 'internal'); }
      const dup = state.sent.has(body.clientRequestId);
      state.sent.set(body.clientRequestId, body.text);
      return { status: 202, body: { intentId: `i-${body.clientRequestId}`, status: 'pending', duplicate: dup } };
    }
    if ((m = /^\/mobile\/inbox\/([^/]+)\/mode$/.exec(p)) && method === 'PUT') {
      state.mode = body.mode;
      return { status: 200, body: { conversation: state.conversations[0], mode: state.mode } };
    }
    if ((m = /^\/mobile\/attention\/([^/]+)\/resolve$/.exec(p)) && method === 'POST') {
      state.resolved.push(decodeURIComponent(m[1]!));
      return { status: 200, body: { ok: true } };
    }
    if (p === '/mobile/push-token' && method === 'PUT') {
      state.pushTokens.push(body);
      return { status: 200, body: { ok: true } };
    }
    if ((m = /^\/mobile\/push\/([^/]+)$/.exec(p))) {
      const target = state.pushRefs.get(decodeURIComponent(m[1]!));
      return target ? { status: 200, body: { target, count: 1 } } : err(404, 'not_found');
    }
    return undefined;
  };
  return { state, handle };
}
